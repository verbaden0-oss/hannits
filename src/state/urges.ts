/** Журнал «серфинга тяги» — на устройстве (Dexie `urgesLog` + зеркало последних 30 в localStorage). Личные записи, не синхронизируются. */

import { db } from '../db/schema'
import type { UrgeEntry, UrgeRecord } from '../db/types'
import { readJSON, writeJSON } from './local'

export type { UrgeEntry, UrgeRecord }

const KEY = 'stride:urges'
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

/** Загрузить полную историю тяги из Dexie `urgesLog` (с однократной миграцией из localStorage). */
export async function loadUrgesFromDb(): Promise<UrgeRecord[]> {
  const localEntries = urgeLog()
  let rows = await db.urgesLog.toArray()
  if (rows.length === 0 && localEntries.length > 0) {
    const migrated: UrgeRecord[] = localEntries.map((entry) => ({
      ...entry,
      id: entry.id ?? crypto.randomUUID(),
    }))
    await db.urgesLog.bulkPut(migrated)
    rows = migrated
  }
  return sortUrgesDesc(rows).slice(0, MAX_DB_URGES)
}

/** Добавить пережитую волну в локальный журнал и Dexie `urgesLog`. Возвращает id созданной записи. */
export function addUrge(entry: Omit<UrgeEntry, 'at' | 'hour'> & { at?: string; hour?: number }): string {
  const now = new Date()
  const id = entry.id ?? crypto.randomUUID()
  const full: UrgeRecord = {
    ...entry,
    id,
    at: entry.at ?? now.toISOString(),
    hour: entry.hour ?? now.getHours(),
  }
  writeJSON(KEY, [full, ...urgeLog()].slice(0, MAX))
  void db.urgesLog.put(full).catch(() => {
    // IndexedDB может быть недоступна в тестовом окружении без Dexie — localStorage уже сохранён
  })
  return id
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
