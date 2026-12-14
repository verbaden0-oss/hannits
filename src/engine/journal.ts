/** Расчёты экрана «Дневник»: теги, поиск, группы по дням, серия и тренд настроения. */

import type { JournalDayContext, JournalEntry } from '../db/journal'
import type { Goal, Task } from '../db/types'
import { addDays, isoToLocalDate, type DateString } from './dates'

export const MAX_JOURNAL_TAGS = 10
export const MAX_JOURNAL_TAG_LENGTH = 32
export const JOURNAL_TREND_DAYS = 14
const MAX_STREAK_DAYS = 400
const HEADING_LENGTH = 80

export type JournalMetric = 'mood' | 'energy' | 'stress'

export interface JournalDayGroup {
  date: DateString
  items: JournalEntry[]
}

export interface JournalTrendDay {
  date: DateString
  average: number | null
}

/** Убирает из тега знаки, которые ломают разметку Obsidian. */
export function cleanJournalTag(value: string): string {
  return value.replace(/[#,\r\n]/g, ' ').trim().slice(0, MAX_JOURNAL_TAG_LENGTH).trim()
}

/** Добавляет тег, если он не пустой, не повторяется и есть место. */
export function addJournalTag(tags: string[], value: string): string[] {
  const tag = cleanJournalTag(value)
  return !tag || tags.includes(tag) || tags.length >= MAX_JOURNAL_TAGS ? tags : [...tags, tag]
}

export function toggleJournalTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter((item) => item !== tag) : addJournalTag(tags, tag)
}

/** Теги записей: самые частые — первыми. */
export function journalTags(entries: JournalEntry[]): string[] {
  const counts = new Map<string, number>()
  for (const entry of entries) for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag)
}

export function filterJournal(entries: JournalEntry[], query: string, tag: string | null): JournalEntry[] {
  const needle = query.trim().toLowerCase()
  return entries.filter((entry) => {
    if (tag !== null && !entry.tags.includes(tag)) return false
    return !needle || `${entry.title} ${entry.body} ${entry.tags.join(' ')}`.toLowerCase().includes(needle)
  })
}

/** Записи по дням: новые сверху. */
export function groupJournalByDay(entries: JournalEntry[]): JournalDayGroup[] {
  const groups = new Map<string, JournalEntry[]>()
  const sorted = [...entries].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  for (const entry of sorted) {
    const items = groups.get(entry.date)
    if (items) items.push(entry)
    else groups.set(entry.date, [entry])
  }
  return [...groups.entries()].map(([date, items]) => ({ date, items }))
}

/** Дней подряд с записями. Сегодня ещё не писал — серия считается от вчера. */
export function journalStreak(entries: JournalEntry[], today: DateString): number {
  const days = new Set(entries.map((entry) => entry.date))
  let day = days.has(today) ? today : addDays(today, -1)
  let count = 0
  while (days.has(day) && count < MAX_STREAK_DAYS) {
    count++
    day = addDays(day, -1)
  }
  return count
}

function average(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

/** Среднее настроение по каждому из последних 14 дней. */
export function journalMoodTrend(entries: JournalEntry[], today: DateString): JournalTrendDay[] {
  const moods = new Map<string, number[]>()
  const from = addDays(today, 1 - JOURNAL_TREND_DAYS)
  for (const entry of entries) {
    if (!entry.mood || entry.date < from || entry.date > today) continue
    const values = moods.get(entry.date) ?? []
    values.push(entry.mood)
    moods.set(entry.date, values)
  }
  return Array.from({ length: JOURNAL_TREND_DAYS }, (_, index) => {
    const date = addDays(today, index - JOURNAL_TREND_DAYS + 1)
    return { date, average: average(moods.get(date) ?? []) }
  })
}

/** Среднее показателя за последние 14 дней. */
export function journalAverage(entries: JournalEntry[], metric: JournalMetric, today: DateString): number | null {
  const from = addDays(today, 1 - JOURNAL_TREND_DAYS)
  return average(entries.flatMap((entry) => {
    const value = entry[metric]
    return entry.date >= from && entry.date <= today && value ? [value] : []
  }))
}

/** Заголовок карточки: свой или первая строка текста; остальное — под ним. */
export function journalPreview(entry: JournalEntry): { heading: string; rest: string } {
  if (entry.title) return { heading: entry.title, rest: entry.body }
  const [first = '', ...lines] = entry.body.split('\n')
  if (first.length <= HEADING_LENGTH) return { heading: first, rest: lines.join('\n').trim() }
  // Длинная первая строка не помещается в заголовок — текст показываем целиком, чтобы ничего не потерять.
  return { heading: `${first.slice(0, HEADING_LENGTH).trim()}…`, rest: entry.body }
}

export function journalDayContext(goals: Goal[], tasks: Task[], today: DateString): JournalDayContext {
  return {
    activeGoals: goals.filter((goal) => goal.status === 'active').map((goal) => goal.title).slice(0, 6),
    openTasksToday: tasks.filter((task) => task.status === 'open' && task.date === today).length,
    doneToday: tasks.filter((task) =>
      task.status === 'done' && (isoToLocalDate(task.completedAt) ?? task.date) === today).length,
  }
}
