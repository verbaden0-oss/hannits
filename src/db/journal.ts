/**
 * src/db/journal.ts — клиент личного дневника (`/api/telegram/coach/journal`).
 * Записи хранит сервер; у владельца он же кладёт их в Obsidian.
 */

import { coachRequest } from './coach'

export type JournalScore = 1 | 2 | 3 | 4 | 5

export interface JournalEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM */
  time: string
  title: string
  body: string
  mood: JournalScore | null
  energy: JournalScore | null
  stress: JournalScore | null
  tags: string[]
  /** Когда запись попала в Obsidian; null — ещё не попала. */
  syncedAt: number | null
}

/** Сводка дня, которую сервер добавляет к записи в Obsidian. */
export interface JournalDayContext {
  activeGoals: string[]
  openTasksToday: number
  doneToday: number
}

export interface JournalSaveInput extends Omit<JournalEntry, 'syncedAt'> {
  context: JournalDayContext
}

export interface JournalSaveResult {
  entry: JournalEntry
  synced: boolean
}

function score(value: unknown): JournalScore | null {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : null
}

/** Проверка записи с сервера или из кэша; битая запись — null. */
export function parseJournalEntry(value: unknown): JournalEntry | null {
  if (typeof value !== 'object' || value === null) return null
  const row = value as Record<string, unknown>
  if (typeof row.id !== 'string' || typeof row.date !== 'string' || typeof row.body !== 'string') return null
  return {
    id: row.id,
    date: row.date,
    time: typeof row.time === 'string' ? row.time : '',
    title: typeof row.title === 'string' ? row.title : '',
    body: row.body,
    mood: score(row.mood),
    energy: score(row.energy),
    stress: score(row.stress),
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    syncedAt: typeof row.syncedAt === 'number' ? row.syncedAt : null,
  }
}

export function parseJournalEntries(value: unknown): JournalEntry[] {
  if (!Array.isArray(value)) return []
  return value.map(parseJournalEntry).filter((entry): entry is JournalEntry => entry !== null)
}

export async function fetchJournal(token: string): Promise<JournalEntry[]> {
  const res = await coachRequest<{ entries?: unknown }>(token, 'journal')
  return parseJournalEntries(res?.entries)
}

/** null — сервер ответил, но запись не вернул: считаем, что не сохранилось. */
export async function saveJournalEntry(token: string, input: JournalSaveInput): Promise<JournalSaveResult | null> {
  const res = await coachRequest<{ entry?: unknown; synced?: unknown }>(token, 'journal', 'POST', input)
  const entry = parseJournalEntry(res?.entry)
  return entry ? { entry, synced: res?.synced === true } : null
}

export async function deleteJournalEntry(token: string, id: string): Promise<void> {
  await coachRequest(token, `journal?id=${encodeURIComponent(id)}`, 'DELETE')
}
