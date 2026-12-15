/** Стрики, заморозки и правило «не пропускать дважды» (PLAN §5). */

import { addDays, compare, eachDay, isValidDate, startOfWeek, type DateString, type Weekday, weekday, weekKey } from './dates'
import type { CheckinStatus } from '../db/types'

export type { CheckinStatus } from '../db/types'

export interface CheckinEntry {
  date: DateString
  status: CheckinStatus
}

export interface StreakResult {
  /** Текущая серия на «сегодня» включительно. */
  current: number
  /** Лучшая серия за всё время. */
  best: number
  /** Пропуск без заморозки: серия на паузе, но не обнулена. */
  paused: boolean
  /** Даты, которые движок закрыл заморозкой. */
  freezeDates: DateString[]
  /** Сегодня запланированный день и уже отмечен (done или mini). */
  doneToday: boolean
  /** Заморозка этой недели ещё не использована (можно заморозить сегодня вручную). */
  freezeAvailable: boolean
}

const STATUS_RANK: Record<CheckinStatus, number> = { miss: 0, progress: 0, freeze: 1, mini: 2, done: 3 }

function byDate(entries: CheckinEntry[]): Map<DateString, CheckinStatus> {
  const map = new Map<DateString, CheckinStatus>()
  for (const entry of entries) {
    if (!isValidDate(entry.date)) continue
    const existing = map.get(entry.date)
    if (existing === undefined || STATUS_RANK[entry.status] > STATUS_RANK[existing]) {
      map.set(entry.date, entry.status)
    }
  }
  return map
}

/**
 * Правила (PLAN §5):
 * - считаются только запланированные дни; незапланированный не прерывает и не продлевает;
 * - done и mini продлевают серию;
 * - сегодняшний день без отметки не прерывает до конца дня;
 * - заморозка: одна на календарную неделю, срабатывает сама при первом пропуске — серия сохраняется, но не растёт;
 * - пропуск без заморозки ставит серию на паузу; второй пропуск подряд обнуляет её.
 */
export interface StreakOptions {
  /** Интервалы паузы/архива: дни без выполнения внутри не тратят заморозку и не рвут серию. */
  pausedPeriods?: readonly { from: DateString; to: DateString }[]
  /** Дата смены расписания: прошлые дни без отметок до неё не считаются пропусками. */
  scheduleChangedAt?: DateString | null
}

function isDatePaused(date: DateString, periods?: readonly { from: DateString; to: DateString }[]): boolean {
  if (!periods || periods.length === 0) return false
  return periods.some((p) => p.from <= date && date <= p.to)
}

export function computeStreak(
  scheduleDays: Weekday[],
  checkins: CheckinEntry[],
  today: DateString,
  startDate: DateString,
  options?: StreakOptions,
): StreakResult {
  const statusByDate = byDate(checkins)
  const scheduled = new Set(scheduleDays)
  const freezesUsed = new Set<DateString>()
  const pausedPeriods = options?.pausedPeriods
  const scheduleChangedAt = options?.scheduleChangedAt ?? null

  let current = 0
  let best = 0
  let paused = false
  let missRun = 0
  let doneToday = false
  const freezeDates: DateString[] = []

  if (compare(startDate, today) > 0) {
    return { current: 0, best: 0, paused: false, freezeDates: [], doneToday: false, freezeAvailable: true }
  }

  // День недели и ключ недели ведём счётчиком: считать их заново для каждого дня истории дорого.
  let key = weekKey(startDate)
  let nextDay = weekday(startDate)
  for (const date of eachDay(startDate, today)) {
    const day = nextDay
    nextDay = (day === 7 ? 1 : day + 1) as Weekday
    if (day === 1) key = date
    if (!scheduled.has(day)) continue

    const status = statusByDate.get(date)
    const isToday = date === today

    if (status === 'done' || status === 'mini') {
      current += 1
      best = Math.max(best, current)
      paused = false
      missRun = 0
      if (isToday) doneToday = true
      continue
    }

    // Дни паузы/архива и дни до смены расписания без отметок не тратят заморозку и не рвут серию.
    if (isDatePaused(date, pausedPeriods)) continue
    if (scheduleChangedAt && date < scheduleChangedAt && status === undefined) continue

    // Заморозка (ручная или записанная раньше) — только одна на неделю; лишняя считается пропуском.
    if (status === 'freeze' && !freezesUsed.has(key)) {
      freezesUsed.add(key)
      freezeDates.push(date)
      missRun = 0
      continue
    }

    // нет отметки, явный пропуск или лишняя заморозка
    if (isToday) continue

    if (!freezesUsed.has(key)) {
      freezesUsed.add(key)
      freezeDates.push(date)
      missRun = 0
      continue
    }

    missRun += 1
    if (missRun >= 2) {
      current = 0
      missRun = 0
      paused = false
    } else {
      paused = true
    }
  }

  const freezeAvailable = !freezesUsed.has(weekKey(today))
  return { current, best, paused, freezeDates, doneToday, freezeAvailable }
}

/** Выполнений (done/mini, по дням) за календарную неделю, в которую входит дата. */
export function doneInWeek(entries: CheckinEntry[], anyDateInWeek: DateString): number {
  const monday = startOfWeek(anyDateInWeek)
  const sunday = addDays(monday, 6)
  const seen = new Set<DateString>()
  for (const e of entries) {
    if ((e.status === 'done' || e.status === 'mini') && e.date >= monday && e.date <= sunday) seen.add(e.date)
  }
  return seen.size
}

/**
 * Недельная серия: цель — N выполнений за календарную неделю (в любые дни).
 * Серия считается в НЕДЕЛЯХ: сколько недель подряд цель достигнута, включая текущую, если уже добрана.
 * Текущая незавершённая неделя не обнуляет серию до своего конца (нет наказания за «ещё не успел»).
 */
export function computeWeeklyStreak(entries: CheckinEntry[], timesPerWeek: number, today: DateString, startDate: DateString): StreakResult {
  const target = Math.max(1, Math.round(timesPerWeek))
  const statusByDate = byDate(entries)
  const todayStatus = statusByDate.get(today)
  const doneToday = todayStatus === 'done' || todayStatus === 'mini'

  if (compare(startDate, today) > 0) {
    return { current: 0, best: 0, paused: false, freezeDates: [], doneToday: false, freezeAvailable: false }
  }

  const thisMonday = startOfWeek(today)
  let current = 0
  let best = 0
  const days = eachDay(startOfWeek(startDate), addDays(thisMonday, 6))
  for (let i = 0; i < days.length; i += 7) {
    const monday = days[i]
    let done = 0
    for (let j = i; j < i + 7; j++) {
      const status = statusByDate.get(days[j])
      if (status === 'done' || status === 'mini') done += 1
    }
    const isCurrentWeek = compare(monday, thisMonday) === 0
    if (done >= target) {
      current += 1
      best = Math.max(best, current)
    } else if (!isCurrentWeek) {
      current = 0
    }
  }
  return { current, best, paused: false, freezeDates: [], doneToday, freezeAvailable: false }
}
