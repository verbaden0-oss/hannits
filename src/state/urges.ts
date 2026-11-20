/** Журнал «серфинга тяги» — на устройстве (localStorage через state/local). Личные записи, не синхронизируются. */

import type { UrgeEntry } from '../db/types'
import { readJSON, writeJSON } from './local'

export type { UrgeEntry }

const KEY = 'stride:urges'
const MAX = 30

function isLog(v: unknown): v is UrgeEntry[] {
  return Array.isArray(v)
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
