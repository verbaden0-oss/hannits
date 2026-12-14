/** Журнал «серфинга тяги»: Dexie `urgesLog` (синхронизируется с аккаунтом) + зеркало последних 30 в localStorage. */

import { db } from '../db/schema'
import type { UrgeEntry, UrgeRecord } from '../db/types'
import { readJSON, readRaw, writeJSON, writeRaw } from './local'

export type { UrgeEntry, UrgeRecord }

const KEY = 'stride:urges'
/** Отметка, что старый журнал из localStorage уже перенесён: пустая таблица после неё означает «всё удалено». */
const MIGRATED_KEY = 'stride:urges-db-migrated'
const MAX = 30
const MAX_DB_URGES = 500

function isLog(v: unknown): v is UrgeEntry[] {
  return Array.isArray(v) && v.length <= MAX && v.every((item) => {
    if (typeof item !== 'object' || item === null) return false
    const row = item as Record<string, unknown>
    return typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
      typeof row.urge === 'string' && typeof row.intensity === 'number' &&
      Number.isFinite(row.intensity) && row.intensity >= 1 && row.intensity <= 10 &&
      (row.emotion === null || typeof row.emotion === 'string') &&
      (row.at === undefined || (typeof row.at === 'string' && Number.isFinite(Date.parse(row.at)))) &&
      (row.hour === undefined || (Number.isInteger(row.hour) && Number(row.hour) >= 0 && Number(row.hour) <= 23))
  })
}

export function urgeLog(): UrgeEntry[] {
  return readJSON<UrgeEntry[]>(KEY, isLog) ?? []
}

function sortUrgesDesc<T extends UrgeEntry>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => {
    const timeA = Date.parse(a.at ?? `${a.date}T00:00:00`)
    const timeB = Date.parse(b.at ?? `${b.date}T00:00:00`)
    return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0)
  })
}

function urgeKey(entry: UrgeEntry): string {
  return JSON.stringify([entry.date, entry.at ?? null, entry.urge, entry.intensity, entry.emotion, entry.hour ?? null])
}

/**
 * Загрузить полную историю тяги из Dexie `urgesLog` (с однократной миграцией из localStorage).
 * `migrate = false` — после синхронизации или стирания: пустая таблица очищает и зеркало.
 */
export async function loadUrgesFromDb(migrate = true): Promise<UrgeRecord[]> {
  const localEntries = urgeLog()
  let rows = await db.urgesLog.toArray()
  if (rows.length === 0 && localEntries.length > 0) {
    if (migrate && readRaw(MIGRATED_KEY) !== '1') {
      rows = localEntries.map((entry) => ({ ...entry, id: entry.id ?? crypto.randomUUID() }))
      await db.urgesLog.bulkPut(rows)
    } else {
      writeJSON(KEY, null)
    }
  }
  writeRaw(MIGRATED_KEY, '1')
  return sortUrgesDesc(rows).slice(0, MAX_DB_URGES)
}

/** Добавить записи из резервной копии в Dexie, пропуская уже имеющиеся. */
export async function addMissingUrges(entries: readonly UrgeEntry[]): Promise<void> {
  if (entries.length === 0) return
  const existing = await db.urgesLog.toArray()
  const keys = new Set(existing.map(urgeKey))
  const ids = new Set(existing.map((row) => row.id))
  const added: UrgeRecord[] = []
  for (const entry of entries) {
    const key = urgeKey(entry)
    if (keys.has(key) || (entry.id && ids.has(entry.id))) continue
    const id = entry.id ?? crypto.randomUUID()
    keys.add(key)
    ids.add(id)
    added.push({ ...entry, id })
  }
  if (added.length > 0) await db.urgesLog.bulkPut(added)
}

function urgeRecord(entry: UrgeEntry): UrgeRecord {
  const now = new Date()
  return {
    ...entry,
    id: entry.id ?? crypto.randomUUID(),
    at: entry.at ?? now.toISOString(),
    hour: entry.hour ?? now.getHours(),
  }
}

function mirrorUrge(full: UrgeRecord) {
  writeJSON(KEY, [full, ...urgeLog().filter((item) => item.id !== full.id)].slice(0, MAX))
}

/** Формы подтверждают запись только после успешной записи в основной журнал. */
export async function saveUrge(entry: UrgeEntry): Promise<void> {
  const full = urgeRecord(entry)
  await db.urgesLog.put(full)
  mirrorUrge(full)
}

/** Синхронный вызов из Наставника возвращает id сразу для отмены действия. */
export function addUrge(entry: UrgeEntry): string {
  const full = urgeRecord(entry)
  mirrorUrge(full)
  void db.urgesLog.put(full).catch(() => {
    // IndexedDB может быть недоступна в тестовом окружении без Dexie — localStorage уже сохранён
  })
  return full.id
}

/** Удалить запись волны по id (для Undo или очистки). */
export async function removeUrgeById(id: string): Promise<void> {
  await db.urgesLog.delete(id)
  const remaining = urgeLog().filter((item) => item.id !== id)
  writeJSON(KEY, remaining.slice(0, MAX))
}

/** Полностью очистить журнал (удаление данных восстановления). */
export function clearUrges(): void {
  writeJSON(KEY, [])
  void db.urgesLog.clear().catch(() => {
    // Игнорируем ошибку IndexedDB в синхронной очистке
  })
}

/** Заменить локальный журнал из полной копии или объединить его с текущим. */
export function importUrges(entries: readonly UrgeEntry[], mode: 'replace' | 'merge'): boolean {
  const combined = mode === 'replace' ? [...entries] : [...entries, ...urgeLog()]
  const unique = new Map<string, UrgeEntry>()
  for (const entry of combined) {
    if (!unique.has(urgeKey(entry))) unique.set(urgeKey(entry), entry)
  }
  const sorted = sortUrgesDesc([...unique.values()])
  return writeJSON(KEY, sorted.slice(0, MAX))
}
