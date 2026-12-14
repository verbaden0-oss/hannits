/**
 * Один проход синхронизации: подтянуть изменения с сервера → применить → отправить свою очередь.
 * База передаётся аргументом — в тестах это два «устройства» с разными базами и общий фейковый сервер.
 */

import type { StrideDB } from '../schema'
import { isValidRecord } from '../backup'
import { migrateStages } from '../migrations'
import { PRIVATE_TABLES, SYNCED_TABLES, isPrivateTable, isSyncedTable, outboxKey, rowStamp, stampField, type OutboxEntry, type SyncedTable } from '../changeTracking'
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
  await db._sync.bulkDelete([`cursor:${userId}`, `initial:${userId}`, `v5_synced:${userId}`, privateSyncedKey(userId)])
}

const OWNER = 'owner'

/** Личные таблицы этого аккаунта уже прошли первую синхронизацию (схема 8). */
function privateSyncedKey(userId: string): string {
  return `v8_synced:${userId}`
}

/** Чьи данные лежат на устройстве (id аккаунта); null — данные ещё не связывались с аккаунтом. */
export async function dataOwner(db: StrideDB): Promise<string | null> {
  return getMeta(db, OWNER)
}

export async function setDataOwner(db: StrideDB, userId: string): Promise<void> {
  await setMeta(db, OWNER, userId)
}

/** Есть ли на устройстве то, чего ещё нет на сервере: стирание уничтожило бы это навсегда. */
export async function hasUnsyncedData(db: StrideDB, userId?: string): Promise<boolean> {
  const tables = PRIVATE_TABLES.map((t) => db.table(t))
  return db.transaction('r', [db._outbox, db._sync, ...tables], async () => {
    if ((await db._outbox.count()) > 0) return true
    const owner = (await dataOwner(db)) ?? userId
    if (owner && (!userId || owner === userId) && (await getMeta(db, privateSyncedKey(owner))) !== null) return false
    return (await Promise.all(tables.map((t) => t.count()))).some((n) => n > 0)
  })
}

/** Убрать с устройства личные записи «Опоры» и беседы, ничего не удаляя на сервере. */
export async function wipePrivate(db: StrideDB): Promise<void> {
  await db.transaction('rw', [...PRIVATE_TABLES.map((t) => db.table(t)), db._outbox, db._sync], async () => {
    await Promise.all(PRIVATE_TABLES.map((t) => db.table(t).clear()))
    await db._outbox.where('table').anyOf([...PRIVATE_TABLES]).delete()
  })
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
    ...PRIVATE_TABLES.map((t) => db.table(t).count()),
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
async function applyBatch(db: StrideDB, batch: readonly RemoteRecord[], initial: boolean, seen: Set<string> | null, now: number): Promise<number> {
  let applied = 0
  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db._outbox, db._sync], async () => {
    // Checkins can displace a different id. Read them and repeated keys in order.
    const ids = new Map<SyncedTable, string[]>()
    for (const row of batch) {
      if (!isSyncedTable(row.tbl) || row.tbl === 'checkins') continue
      const group = ids.get(row.tbl) ?? []
      group.push(row.rid)
      ids.set(row.tbl, group)
    }
    const localRows = new Map<string, unknown>()
    const dirtyRows = new Map<string, OutboxEntry | undefined>()
    await Promise.all([...ids].map(async ([name, keys]) => {
      const outboxKeys = keys.map(id => outboxKey(name, id))
      const [rows, changes] = await Promise.all([db.table(name).bulkGet(keys), db._outbox.bulkGet(outboxKeys)])
      outboxKeys.forEach((key, i) => {
        localRows.set(key, rows[i])
        dirtyRows.set(key, changes[i])
      })
    }))
    for (const r of batch) {
      if (!isSyncedTable(r.tbl)) continue
      const table = db.table(r.tbl)
      const key = outboxKey(r.tbl, r.rid)
      seen?.add(key)
      const cached = localRows.has(key)
      const local: unknown = cached ? localRows.get(key) : await table.get(r.rid)
      const dirty = cached ? dirtyRows.get(key) : await db._outbox.get(key)
      localRows.delete(key)
      // У локально удалённой записи нет метки в таблице; её время живёт в outbox tombstone.
      // Иначе отстающий сервер мог бы воскресить запись и очистить очередь удаления.
      const localUpdatedAt = rowStamp(r.tbl, local) ?? dirty?.at ?? null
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
        await table.put({ ...data, ...(profileMerge ? { achievements: profileMerge } : {}), [stampField(r.tbl)]: r.clientUpdatedAt })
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
    // Старые личные записи без метки не должны перебить версию с другого устройства.
    const fallback = isPrivateTable(name) ? 0 : now
    const rows: unknown[] = await table.toArray()
    for (const row of rows) {
      if (!isRec(row) || typeof keyPath !== 'string') continue
      const id = row[keyPath]
      if (typeof id !== 'string') continue
      const key = outboxKey(name, id)
      if (!seen.has(key)) entries.push({ key, table: name, id, op: 'put', at: rowStamp(name, row) ?? fallback })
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
    clientUpdatedAt: deleted ? e.at : (rowStamp(e.table, record) ?? e.at),
  }
}

/** Убрать из очереди отправленное — только если запись не менялась, пока шла отправка. */
async function settle(db: StrideDB, entries: readonly OutboxEntry[]): Promise<void> {
  await db.transaction('rw', db._outbox, async () => {
    const current = await db._outbox.bulkGet(entries.map(e => e.key))
    const settled = entries.filter((e, i) => current[i]?.at === e.at).map(e => e.key)
    if (settled.length) await db._outbox.bulkDelete(settled)
  })
}

export async function syncOnce(db: StrideDB, api: SyncApi, session: Session, now: () => number = () => Date.now(), signal?: AbortSignal, onApplied?: () => void): Promise<SyncResult> {
  if (signal?.aborted) return { pulled: 0, applied: 0, pushed: 0, rejected: 0 }

  const cursorKey = `cursor:${session.userId}`
  const initialKey = `initial:${session.userId}`
  const v5Key = `v5_synced:${session.userId}`
  const privateKey = privateSyncedKey(session.userId)
  let cursor = (await getMeta(db, cursorKey)) ?? ''
  const initial = (await getMeta(db, initialKey)) === null
  const v5Pending = (await getMeta(db, v5Key)) === null
  const privatePending = (await getMeta(db, privateKey)) === null
  // Данные этого же аккаунта после выхода «оставить на устройстве»: неотправленные правки не затираем.
  const returning = initial && (v5Pending || privatePending) && (await dataOwner(db)) === session.userId

  // 1. Подтянуть всё новое с сервера: страницы по ключу «updated + id» до зафиксированной границы.
  const seen = initial || v5Pending || privatePending ? new Set<string>() : null
  let pulled = 0
  let applied = 0
  let since = privatePending ? '' : cursor
  let afterId = ''
  try {
    const ceiling = await api.pullCeiling?.(session, signal)
    while (ceiling !== null && !signal?.aborted) {
      const items = await api.pull(session, since, afterId, PAGE, signal, ceiling)
      if (signal?.aborted) break
      for (const item of items) {
        const outOfOrder = item.updated < since || (item.updated === since && item.id <= afterId)
        if (!item.id || !item.updated || outOfOrder || (ceiling !== undefined && item.updated > ceiling)) {
          throw new Error('Invalid sync page order')
        }
        since = item.updated
        afterId = item.id
      }
      // Keep at most one page. Publish the cursor only after the full pull succeeds.
      pulled += items.length
      for (let i = 0; i < items.length; i += APPLY_BATCH) {
        if (signal?.aborted) break
        const batch = items.slice(i, i + APPLY_BATCH)
        const count = await applyBatch(db, batch, initial && !returning, seen, now())
        if (count && !applied) onApplied?.()
        applied += count
        cursor = nextCursor(cursor, batch.map(r => r.updated))
      }
      if (items.length < PAGE) break
    }
  } catch (e) {
    if (!signal?.aborted) throw e
  }
  if (signal?.aborted) return { pulled, applied, pushed: 0, rejected: 0 }
  if (pulled) await setMeta(db, cursorKey, cursor)
  if (seen) {
    await enqueueLocalOnly(db, seen, now())
    if (initial) await setMeta(db, initialKey, String(now()))
    if (v5Pending) await setMeta(db, v5Key, String(now()))
    if (privatePending) await setMeta(db, privateKey, String(now()))
  }

  // 3. Отправить очередь пачками (один запрос на пачку — не упираемся в лимит частоты сервера).
  const queue = await db._outbox.toArray()
  let pushed = 0
  let rejected = 0
  for (let i = 0; i < queue.length; i += BATCH_LIMIT) {
    if (signal?.aborted) return { pulled, applied, pushed, rejected }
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

  return { pulled, applied, pushed, rejected }
}
