/**
 * История для «Сегодня»: полоса недели (как прошёл каждый день) и последние 7 дней одной привычки.
 * Чистые функции: «сегодня» — аргументом.
 */

import type { CheckinStatus } from '../db/types'
import { addDays, diffDays, startOfWeek, weekday, type DateString, type Weekday } from './dates'

/** Отметка дня в истории привычки. off — не по плану, none — привычки ещё не было, pending — сегодня, ещё не отмечено. */
export type DayMark = 'done' | 'freeze' | 'miss' | 'off' | 'none' | 'pending'

export interface HistoryHabit {
  id: string
  days: readonly Weekday[]
  createdAt: DateString
  pausedPeriods?: readonly { from: DateString; to: DateString }[]
  scheduleChangedAt?: DateString | null
}

export interface HistoryCheckin {
  habitId: string
  date: DateString
  status: CheckinStatus
}

/** Отметки последних `length` дней (и более поздние): история и полоса недели дальше не смотрят. */
export function recentCheckins<T extends HistoryCheckin>(checkins: readonly T[], date: DateString, length = 7): T[] {
  const from = addDays(date, 1 - length)
  return checkins.filter((c) => c.date >= from)
}

/** Отметки по привычкам — один проход вместо поиска по всему журналу для каждой. */
export function groupByHabit<T extends HistoryCheckin>(checkins: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const c of checkins) {
    const list = groups.get(c.habitId)
    if (list) list.push(c)
    else groups.set(c.habitId, [c])
  }
  return groups
}

/** Последние `length` дней привычки, от старых к сегодняшнему. */
export function habitHistory(habit: HistoryHabit, checkins: readonly HistoryCheckin[], date: DateString, length = 7): DayMark[] {
  const byDate = new Map<DateString, CheckinStatus>()
  for (const c of checkins) if (c.habitId === habit.id) byDate.set(c.date, c.status)
  const marks: DayMark[] = []
  for (let i = length - 1; i >= 0; i--) {
    const d = addDays(date, -i)
    const status = byDate.get(d)
    if (status === 'done' || status === 'mini') marks.push('done')
    else if (status === 'freeze') marks.push('freeze')
    else if (status === 'miss') marks.push('miss')
    else if (d < habit.createdAt) marks.push('none')
    else if (habit.pausedPeriods?.some((p) => p.from <= d && d <= p.to)) marks.push('off')
    else if (habit.scheduleChangedAt && d < habit.scheduleChangedAt) marks.push('off')
    else if (!habit.days.includes(weekday(d))) marks.push('off')
    else marks.push(d === date ? 'pending' : 'miss')
  }
  return marks
}

export interface WeekDay {
  date: DateString
  weekday: Weekday
  /** Доля сделанных привычек по плану 0..1; null — ничего не было запланировано. */
  ratio: number | null
  isToday: boolean
  future: boolean
}

/** Неделя с понедельника: как прошёл каждый день. */
export function weekStrip(habits: readonly HistoryHabit[], checkins: readonly HistoryCheckin[], date: DateString): WeekDay[] {
  const monday = startOfWeek(date)
  const doneByDate = new Map<DateString, Set<string>>()
  for (const c of checkins) {
    if (c.status !== 'done' && c.status !== 'mini') continue
    const set = doneByDate.get(c.date) ?? new Set<string>()
    set.add(c.habitId)
    doneByDate.set(c.date, set)
  }
  const days: WeekDay[] = []
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i)
    const wd = weekday(d)
    const planned = habits.filter((h) => h.createdAt <= d && h.days.includes(wd))
    const done = planned.filter((h) => doneByDate.get(d)?.has(h.id)).length
    days.push({ date: d, weekday: wd, ratio: planned.length === 0 ? null : done / planned.length, isToday: d === date, future: d > date })
  }
  return days
}

/**
 * Предлагать ли «Сделал вчера, забыл отметить» (Z6, аудит 2026-11-19 + P1-8).
 * День открыт, если вчера был день по плану, привычка уже существовала (с учётом возврата из архива),
 * и за вчера нет выполненной отметки или явного пропуска. Автозаморозка (`freeze`) оставляет день
 * открытым, чтобы человек мог отметиться за вчера и вернуть потраченную заморозку.
 */
export function isYesterdayOpen(
  habit: { createdAt: DateString; restoredAt?: DateString | null; days: readonly Weekday[] },
  date: DateString,
  yesterdayState: CheckinStatus | boolean | null,
): boolean {
  if (yesterdayState === true) return false
  if (yesterdayState === 'done' || yesterdayState === 'mini' || yesterdayState === 'miss') return false
  const yesterday = addDays(date, -1)
  const since = habit.restoredAt && habit.restoredAt > habit.createdAt ? habit.restoredAt : habit.createdAt
  return since <= yesterday && habit.days.includes(weekday(yesterday))
}

/** Один элемент на день: каждый день — следующий по кругу (совет дня). */
export function pickDaily<T>(items: readonly T[], date: DateString): T | null {
  if (items.length === 0) return null
  const n = diffDays('2026-01-01', date)
  return items[((n % items.length) + items.length) % items.length]
}
