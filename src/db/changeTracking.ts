/**
 * Учёт изменений для синхронизации — middleware Dexie (DBCore).
 *
 * Любая запись в синхронизируемые таблицы (из любого хранилища, импорта, миграции) в той же транзакции:
 *  1) получает метку `updatedAt` (мс; у бесед и разбора случая — `syncAt`) — по ней решаются конфликты «кто новее»;
 *  2) оставляет запись в очереди `_outbox` (`таблица|id` → put/delete), которую потом отправит синхронизация.
 * Хранилища об этом не знают и забыть отправку не могут.
 *
 * Изменения, пришедшие С сервера, применяются в транзакции, куда входит служебная таблица `_sync`:
 * такие транзакции помечаются и в очередь не попадают (иначе изменения ходили бы по кругу).
 */

import type { DBCore, DBCoreMutateRequest, DBCoreTable, DBCoreTransaction, Middleware } from 'dexie'

export const SYNCED_TABLES = [
  'habits',
  'checkins',
  'skills',
  'sessions',
  'cards',
  'reflections',
  'profile',
  'tasks',
  'goals',
  'coachMemory',
  'recoveryPlan',
  'lapseReviews',
  'thoughtRecords',
  'urgesLog',
  'caseFormulation',
  'therapySessions',
] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

/** Личные таблицы «Опоры» и бесед: синхронизируются, но при входе в чужой аккаунт переносятся только по согласию. */
export const PRIVATE_TABLES = ['recoveryPlan', 'lapseReviews', 'thoughtRecords', 'urgesLog', 'caseFormulation', 'therapySessions'] as const
export type PrivateTable = (typeof PRIVATE_TABLES)[number]

/** В этих таблицах `updatedAt` — строка ISO самой записи, поэтому метка синхронизации живёт отдельно в `syncAt`. */
const OWN_UPDATED_AT: readonly string[] = ['caseFormulation', 'therapySessions']

/** Поле, где таблица хранит метку изменения (мс). */
export function stampField(table: string): 'syncAt' | 'updatedAt' {
  return OWN_UPDATED_AT.includes(table) ? 'syncAt' : 'updatedAt'
}

/** Метка изменения записи (мс) или null, если её ещё не было. */
export function rowStamp(table: string, row: unknown): number | null {
  if (typeof row !== 'object' || row === null) return null
  const stamp = (row as Record<string, unknown>)[stampField(table)]
  return typeof stamp === 'number' ? stamp : null
}

export function isPrivateTable(name: string): name is PrivateTable {
  return (PRIVATE_TABLES as readonly string[]).includes(name)
}

export function isSyncedTable(name: string): name is SyncedTable {
  return (SYNCED_TABLES as readonly string[]).includes(name)
}

/** Запись очереди отправки. */
export interface OutboxEntry {
  /** `таблица|id` — одна запись на объект: последнее изменение перекрывает предыдущее. */
  key: string
  table: SyncedTable
  id: string
  op: 'put' | 'delete'
  /** Когда изменено (мс). Удаляем из очереди, только если с момента отправки не менялось. */
  at: number
}

/** Служебная запись `_sync`: курсор сервера, сессия и прочее состояние синхронизации. */
export interface SyncMeta {
  key: string
  value: string
}

export const OUTBOX = '_outbox'
export const SYNC_META = '_sync'

export function outboxKey(table: string, id: string): string {
  return `${table}|${id}`
}

/** Транзакции, применяющие изменения с сервера (в их области есть `_sync`). */
const remoteTransactions = new WeakSet<object>()

type ChangeListener = () => void
const listeners = new Set<ChangeListener>()

/** Подписка на локальные изменения (для отложенной синхронизации). Возвращает отписку. */
export function onLocalChange(listener: ChangeListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(): void {
  for (const l of listeners) l()
}

/** Часы для меток — подменяются в тестах. */
let clock: () => number = () => Date.now()
export function setChangeClock(next: () => number): void {
  clock = next
}

function keyOf(table: DBCoreTable, value: unknown): string | null {
  const path = table.schema.primaryKey.keyPath
  if (typeof path !== 'string' || typeof value !== 'object' || value === null) return null
  const key = (value as Record<string, unknown>)[path]
  return typeof key === 'string' ? key : null
}

async function track(down: DBCore, tableName: SyncedTable, trans: DBCoreTransaction, op: OutboxEntry['op'], ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return
  const at = clock()
  const values: OutboxEntry[] = ids.map((id) => ({ key: outboxKey(tableName, id), table: tableName, id, op, at }))
  await down.table(OUTBOX).mutate({ type: 'put', trans, values })
  queueMicrotask(notify)
}

export const changeTrackingMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'strideChangeTracking',
  create(down) {
    return {
      ...down,
      transaction(stores, mode, options) {
        const remote = stores.includes(SYNC_META)
        // Запись в синхронизируемую таблицу должна видеть и очередь — расширяем область транзакции.
        const scope = mode === 'readwrite' && !stores.includes(OUTBOX) && stores.some(isSyncedTable) ? [...stores, OUTBOX] : stores
        const trans = down.transaction(scope, mode, options)
        if (remote) remoteTransactions.add(trans)
        return trans
      },
      table(name) {
        const table = down.table(name)
        if (!isSyncedTable(name)) return table
        return {
          ...table,
          async mutate(req: DBCoreMutateRequest) {
            // Изменения с сервера и миграции схемы (versionchange — очереди может ещё не быть) не отслеживаем.
            const mode = 'mode' in req.trans ? req.trans.mode : null
            if (remoteTransactions.has(req.trans) || mode === 'versionchange') return table.mutate(req)

            if (req.type === 'add' || req.type === 'put') {
              const at = clock()
              const stamp = stampField(name)
              const values = req.values.map((v: unknown) => (typeof v === 'object' && v !== null ? { ...v, [stamp]: at } : v))
              const result = await table.mutate({ ...req, values })
              const ids = values.map((v: unknown, i: number) => keyOf(table, v) ?? (typeof req.keys?.[i] === 'string' ? (req.keys[i] as string) : null))
              await track(down, name, req.trans, 'put', ids.filter((id: string | null): id is string => id !== null))
              return result
            }
            if (req.type === 'delete') {
              const result = await table.mutate(req)
              await track(down, name, req.trans, 'delete', req.keys.filter((k: unknown): k is string => typeof k === 'string'))
              return result
            }
            // deleteRange (clear(), where().delete()): сначала узнаём, какие ключи уйдут.
            const found = await table.query({ trans: req.trans, values: false, query: { index: table.schema.primaryKey, range: req.range } })
            const result = await table.mutate(req)
            await track(down, name, req.trans, 'delete', found.result.filter((k: unknown): k is string => typeof k === 'string'))
            return result
          },
        }
      },
    }
  },
}
