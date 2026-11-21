/**
 * Один проход синхронизации: подтянуть изменения с сервера → применить → отправить свою очередь.
 * База передаётся аргументом — в тестах это два «устройства» с разными базами и общий фейковый сервер.
 */

import type { StrideDB } from '../schema'
import { isValidRecord } from '../backup'
import { migrateStages } from '../migrations'
import { SYNCED_TABLES, isSyncedTable, outboxKey, type OutboxEntry, type SyncedTable } from '../changeTracking'
import { mergeAchievements, nextCursor, shouldApplyRemote } from './merge'
import { BATCH_LIMIT, remoteId, type RemotePut, type RemoteRecord, type Session, type SyncApi } from './api'

export interface SyncResult {
  /** Получено с сервера / применено локально. */
  pulled: number
  applied: number
  /** Отправлено / отклонено сервером как устаревшее. */
  pushed: number
  rejected: number
}

const PAGE = 200
const APPLY_BATCH = 200

type Rec = Record<string, unknown>

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

async function getMeta(db: StrideDB, key: string): Promise<string | null> {
  return (await db._sync.get(key))?.value ?? null
}

async function setMeta(db: StrideDB, key: string, value: string): Promise<void> {
  await db._sync.put({ key, value })
}

/** Удалить все служебные метки пользователя (выход из аккаунта). */
export async function forgetUser(db: StrideDB, userId: string): Promise<void> {
  await db._sync.bulkDelete([`cursor:${userId}`, `initial:${userId}`])
}

const OWNER = 'owner'

/** Чьи данные лежат на устройстве (id аккаунта); null — данные ещё не связывались с аккаунтом. */
export async function dataOwner(db: StrideDB): Promise<string | null> {
  return getMeta(db, OWNER)
}

export async function setDataOwner(db: StrideDB, userId: string): Promise<void> {
  await setMeta(db, OWNER, userId)
}

/** Есть ли на устройстве пользовательские данные (не считая пустого профиля). */
export async function hasLocalData(db: StrideDB): Promise<boolean> {
  const counts = await Promise.all([
    db.habits.count(),
    db.skills.count(),
    db.checkins.count(),
    db.reflections.count(),
    db.tasks.count(),
    db.goals.count(),
    db.coachMemory.count(),
  ])
  return counts.some((n) => n > 0)
}

/**
 * Стереть данные пользователя с устройства (выход «со стиранием», вход «заменить данными аккаунта»).
 * Транзакция «с сервера»: стирание не попадает в очередь и не удаляет ничего на сервере.
 * Каталог остаётся: он общий для всех.
 */
export async function wipeLocal(db: StrideDB): Promise<void> {
  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db._outbox, db._sync], async () => {
    await Promise.all([...SYNCED_TABLES.map((t) => db.table(t).clear()), db._outbox.clear(), db._sync.clear()])
  })
}

/** Применяет пачку записей с сервера в одной транзакции «с сервера» (без постановки в очередь). */
async function applyBatch(db: StrideDB, batch: readonly RemoteRecord[], initial: boolean, seen: Set<string>, now: number): Promise<number> {
  let applied = 0
  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db._outbox, db._sync], async () => {
    for (const r of batch) {
      if (!isSyncedTable(r.tbl)) continue
      const table = db.table(r.tbl)
      const key = outboxKey(r.tbl, r.rid)
      seen.add(key)
      const local: unknown = await table.get(r.rid)
      const dirty = await db._outbox.get(key)
      // У локально удалённой записи нет updatedAt в таблице; её время живёт в outbox tombstone.
      // Иначе отстающий сервер мог бы воскресить запись и очистить очередь удаления.
      const localUpdatedAt = isRec(local) && typeof local.updatedAt === 'number' ? local.updatedAt : (dirty?.at ?? null)
      const profileMerge = r.tbl === 'profile' && isRec(local) && isRec(r.data) ? mergeAchievements(local.achievements, r.data.achievements) : null
      if (!shouldApplyRemote({ localUpdatedAt, localDirty: dirty !== undefined, remoteUpdatedAt: r.clientUpdatedAt, initial })) {
        // Локальный профиль новее — он уйдёт на сервер, но с достижениями обеих версий.
        if (profileMerge && isRec(local)) await table.put({ ...local, achievements: profileMerge })
        continue
      }

      if (r.deleted) {
        if (local !== undefined) await table.delete(r.rid)
      } else {
        if (!isRec(r.data)) continue
        const data: Rec = r.tbl === 'skills' ? { ...r.data, stages: migrateStages(r.data.stages) } : { ...r.data }
        // Битые данные с сервера не кладём — экран упал бы на рендере.
        if (!isValidRecord(r.tbl, data)) continue
        if (r.tbl === 'checkins') {
          // Отметка этого дня уже есть под другим id (два устройства, старые случайные id): оставляем серверную,
          // локальную удаляем и отправляем это удаление, чтобы остальные устройства тоже сошлись.
          const clash = await db.checkins.where('[habitId+date]').equals([String(data.habitId), String(data.date)]).first()
          if (clash && clash.id !== r.rid) {
            await db.checkins.delete(clash.id)
            await db._outbox.put({ key: outboxKey('checkins', clash.id), table: 'checkins', id: clash.id, op: 'delete', at: now })
          }
        }
        await table.put({ ...data, ...(profileMerge ? { achievements: profileMerge } : {}), updatedAt: r.clientUpdatedAt })
      }
      if (dirty) await db._outbox.delete(key)
      applied++
    }
  })
  return applied
}

/** Первая синхронизация: всё локальное, чего нет на сервере, ставим в очередь. */
async function enqueueLocalOnly(db: StrideDB, seen: ReadonlySet<string>, now: number): Promise<void> {
  const entries: OutboxEntry[] = []
  for (const name of SYNCED_TABLES) {
    const table = db.table(name)
    const keyPath = table.schema.primKey.keyPath
    const rows: unknown[] = await table.toArray()
    for (const row of rows) {
      if (!isRec(row) || typeof keyPath !== 'string') continue
      const id = row[keyPath]
      if (typeof id !== 'string') continue
      const key = outboxKey(name, id)
      if (!seen.has(key)) entries.push({ key, table: name, id, op: 'put', at: typeof row.updatedAt === 'number' ? row.updatedAt : now })
    }
  }
  // Уже стоящие в очереди не перетираем (у них может быть более точная метка).
  await db.transaction('rw', db._outbox, async () => {
    const existing = new Set((await db._outbox.toCollection().primaryKeys()).map(String))
    await db._outbox.bulkPut(entries.filter((e) => !existing.has(e.key)))
  })
}

/** Запись очереди → то, что уходит на сервер (удалённая или пропавшая локально — «надгробие»). */
async function toRemote(db: StrideDB, session: Session, e: OutboxEntry): Promise<RemotePut> {
  const table = db.table(e.table as SyncedTable)
  const record: unknown = e.op === 'put' ? await table.get(e.id) : undefined
  const deleted = !isRec(record)
  return {
    id: await remoteId(session.userId, e.table, e.id),
    tbl: e.table,
    rid: e.id,
    data: deleted ? null : record,
    deleted,
    clientUpdatedAt: !deleted && typeof record.updatedAt === 'number' ? record.updatedAt : e.at,
  }
}

/** Убрать из очереди отправленное — только если запись не менялась, пока шла отправка. */
async function settle(db: StrideDB, entries: readonly OutboxEntry[]): Promise<void> {
  await db.transaction('rw', db._outbox, async () => {
    for (const e of entries) {
      const current = await db._outbox.get(e.key)
      if (current && current.at === e.at) await db._outbox.delete(e.key)
    }
  })
}

export async function syncOnce(db: StrideDB, api: SyncApi, session: Session, now: () => number = () => Date.now(), signal?: AbortSignal): Promise<SyncResult> {
  if (signal?.aborted) return { pulled: 0, applied: 0, pushed: 0, rejected: 0 }

  const cursorKey = `cursor:${session.userId}`
  const initialKey = `initial:${session.userId}`
  const v5Key = `v5_synced:${session.userId}`
  let cursor = (await getMeta(db, cursorKey)) ?? ''
  const initial = (await getMeta(db, initialKey)) === null
  const v5Pending = (await getMeta(db, v5Key)) === null

  // 1. Подтянуть всё новое с сервера.
  const remote: RemoteRecord[] = []
  for (let page = 1; ; page++) {
    if (signal?.aborted) return { pulled: 0, applied: 0, pushed: 0, rejected: 0 }
    const items = await api.pull(session, cursor, page, PAGE)
    remote.push(...items)
    if (items.length < PAGE) break
  }

  // 2. Применить пачками; курсор двигаем после каждой пачки.
  const seen = new Set<string>()
  let applied = 0
  for (let i = 0; i < remote.length; i += APPLY_BATCH) {
    if (signal?.aborted) return { pulled: remote.length, applied, pushed: 0, rejected: 0 }
    const batch = remote.slice(i, i + APPLY_BATCH)
    applied += await applyBatch(db, batch, initial, seen, now())
    cursor = nextCursor(cursor, batch.map((r) => r.updated))
    await setMeta(db, cursorKey, cursor)
  }

  if (signal?.aborted) return { pulled: remote.length, applied, pushed: 0, rejected: 0 }
  if (initial || v5Pending) {
    await enqueueLocalOnly(db, seen, now())
    if (initial) await setMeta(db, initialKey, String(now()))
    if (v5Pending) await setMeta(db, v5Key, String(now()))
  }

  // 3. Отправить очередь пачками (один запрос на пачку — не упираемся в лимит частоты сервера).
  const queue = await db._outbox.toArray()
  let pushed = 0
  let rejected = 0
  for (let i = 0; i < queue.length; i += BATCH_LIMIT) {
    if (signal?.aborted) return { pulled: remote.length, applied, pushed, rejected }
    const entries = queue.slice(i, i + BATCH_LIMIT)
    const records = await Promise.all(entries.map((e) => toRemote(db, session, e)))
    const results = await api.putMany(session, records)
    // Отклонённые сервером как устаревшие тоже убираем: более новая версия придёт следующей подкачкой.
    await settle(db, entries)
    for (const ok of results) {
      if (ok) pushed++
      else rejected++
    }
  }

  return { pulled: remote.length, applied, pushed, rejected }
}
