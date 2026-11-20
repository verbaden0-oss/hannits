/** Журнал «серфинга тяги» — на устройстве (localStorage через state/local). Личные записи, не синхронизируются. */

import type { UrgeEntry } from '../db/types'
import { readJSON, writeJSON } from './local'

export type { UrgeEntry }

const KEY = 'stride:urges'
const MAX = 30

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

/** Добавить пережитую волну в начало журнала (храним последние 30). */
export function addUrge(entry: Omit<UrgeEntry, 'at' | 'hour'> & { at?: string; hour?: number }): void {
  const now = new Date()
  writeJSON(KEY, [{ ...entry, at: entry.at ?? now.toISOString(), hour: entry.hour ?? now.getHours() }, ...urgeLog()].slice(0, MAX))
}

/** Полностью очистить журнал (удаление данных восстановления). */
export function clearUrges(): void {
  writeJSON(KEY, [])
}

function urgeKey(entry: UrgeEntry): string {
  return JSON.stringify([entry.date, entry.at ?? null, entry.urge, entry.intensity, entry.emotion, entry.hour ?? null])
}

/** Заменить локальный журнал из полной копии или объединить его с текущим. */
export function importUrges(entries: readonly UrgeEntry[], mode: 'replace' | 'merge'): boolean {
  const combined = mode === 'replace' ? [...entries] : [...entries, ...urgeLog()]
  const unique = new Map<string, UrgeEntry>()
  for (const entry of combined) {
    if (!unique.has(urgeKey(entry))) unique.set(urgeKey(entry), entry)
  }
  const sorted = [...unique.values()].sort((a, b) => {
    const timeA = Date.parse(a.at ?? `${a.date}T00:00:00`)
    const timeB = Date.parse(b.at ?? `${b.date}T00:00:00`)
    return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0)
  })
  return writeJSON(KEY, sorted.slice(0, MAX))
}
