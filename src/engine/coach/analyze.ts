/**
 * «Наставник» — слой анализа. Чистые функции: читают привычки/отметки/сессии/рефлексии
 * и достают факты о человеке. «Сегодня» — аргументом, никаких часов/рандома.
 * Окно анализа — 28 дней: хватает, чтобы увидеть ритм по дням недели, но не тянет древнюю историю.
 */

import type { CheckinStatus } from '../../db/types'
import { addDays, weekday, type DateString, type Weekday } from '../dates'

const WINDOW = 28
/** Сколько запланированных дней нужно, чтобы доверять доле выполнения привычки. */
const MIN_PLANNED = 6

export interface CoachHabit {
  id: string
  title: string
  days: readonly Weekday[]
  createdAt: DateString
  archived: boolean
  /** Текущий уровень и сколько их всего (для «готов поднять планку»). */
  level: number
  levels: number
  /** Текущая серия (из хранилища). */
  current: number
  /** Серия на паузе или заморожена. */
  paused?: boolean
  /** Формулировка идентичности («Я строю систему...»). */
  identity?: string | null
}

export interface CoachCheckin {
  habitId: string
  date: DateString
  status: CheckinStatus
}

export interface CoachInput {
  habits: readonly CoachHabit[]
  checkins: readonly CoachCheckin[]
  sessions: readonly { date: DateString; minutes: number }[]
  reflections: readonly { date: DateString; mood: number }[]
  tasks?: readonly { id: string; title: string; status: string; postponedCount?: number }[]
}

export interface HabitStat {
  id: string
  title: string
  /** Доля выполнения за окно (0..1), null — данных мало. */
  rate: number | null
  planned: number
  current: number
  level: number
  levels: number
  /** Запланирована сегодня и ещё не отмечена. */
  openToday: boolean
  paused?: boolean
  identity?: string | null
}

export interface CoachFacts {
  totalCheckins: number
  todayWeekday: Weekday
  /** Доля выполнения по дням недели (null — мало данных). */
  weekdayRate: Record<Weekday, number | null>
  bestWeekday: Weekday | null
  worstWeekday: Weekday | null
  /** Число пропусков в худший день недели за окно анализа. */
  worstWeekdayMisses: number
  plannedToday: number
  doneToday: number
  /** Все запланированные сегодня закрыты. */
  allDoneToday: boolean
  habits: HabitStat[]
  /** Открытые сегодня привычки с сериями, от большей серии к меньшей. */
  openToday: HabitStat[]
  /** Отметок «сделано» на этой и прошлой календарной неделе. */
  weekDone: number
  lastWeekDone: number
  /** Настроение выше в дни с практикой? diff — разница средних, null — данных мало. */
  moodPracticeDiff: number | null
  /** Открытая задача с >= 3 переносами вперёд. */
  stalledTask?: { id: string; title: string; postponedCount: number } | null
}

const isDone = (s: CheckinStatus): boolean => s === 'done' || s === 'mini'

function emptyWeekdayRate(): Record<Weekday, number | null> {
  return { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null, 7: null }
}

/** Главный разбор: из сырых данных — факты о ритме человека. */
export function analyzeCoach(input: CoachInput, today: DateString): CoachFacts {
  const from = addDays(today, -(WINDOW - 1))
  const active = input.habits.filter((h) => !h.archived)

  // done|mini по привычке и дате за окно
  const doneByHabit = new Map<string, Set<DateString>>()
  let totalCheckins = 0
  for (const c of input.checkins) {
    if (isDone(c.status)) totalCheckins++
    if (c.date < from || c.date > today || !isDone(c.status)) continue
    const set = doneByHabit.get(c.habitId) ?? new Set<DateString>()
    set.add(c.date)
    doneByHabit.set(c.habitId, set)
  }

  const todayWeekday = weekday(today)
  const wdDone: Record<Weekday, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }
  const wdPlanned: Record<Weekday, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }

  const windowDays = Array.from({ length: WINDOW }, (_, i) => {
    const date = addDays(from, i)
    return { date, wd: weekday(date) }
  })

  const stats: HabitStat[] = []
  for (const h of active) {
    let planned = 0
    let done = 0
    for (const { date: d, wd } of windowDays) {
      if (d < h.createdAt) continue
      if (!h.days.includes(wd)) continue
      planned++
      wdPlanned[wd]++
      if (doneByHabit.get(h.id)?.has(d)) {
        done++
        wdDone[wd]++
      }
    }
    const scheduledToday = h.createdAt <= today && h.days.includes(todayWeekday)
    const doneToday = doneByHabit.get(h.id)?.has(today) ?? false
    stats.push({
      id: h.id,
      title: h.title,
      rate: planned >= MIN_PLANNED ? done / planned : null,
      planned,
      current: h.current,
      level: h.level,
      levels: h.levels,
      openToday: scheduledToday && !doneToday,
      paused: h.paused,
      identity: h.identity,
    })
  }

  const weekdayRate = emptyWeekdayRate()
  for (let wd = 1 as Weekday; wd <= 7; wd = (wd + 1) as Weekday) {
    if (wdPlanned[wd] >= MIN_PLANNED) weekdayRate[wd] = wdDone[wd] / wdPlanned[wd]
  }
  const rated = (Object.entries(weekdayRate) as [string, number | null][]).filter(([, r]) => r !== null) as [string, number][]
  const bestWeekday = rated.length >= 3 ? (Number(rated.reduce((a, b) => (b[1] > a[1] ? b : a))[0]) as Weekday) : null
  const worstWeekday = rated.length >= 3 ? (Number(rated.reduce((a, b) => (b[1] < a[1] ? b : a))[0]) as Weekday) : null
  const worstWeekdayMisses = worstWeekday !== null ? Math.max(0, wdPlanned[worstWeekday] - wdDone[worstWeekday]) : 0

  const scheduledToday = active.filter((h) => h.createdAt <= today && h.days.includes(todayWeekday))
  const plannedToday = scheduledToday.length
  const doneToday = scheduledToday.filter((h) => doneByHabit.get(h.id)?.has(today)).length
  const openToday = stats.filter((s) => s.openToday).sort((a, b) => b.current - a.current)

  const stalled = input.tasks?.find((t) => t.status === 'open' && (t.postponedCount ?? 0) >= 3)
  const stalledTask = stalled ? { id: stalled.id, title: stalled.title, postponedCount: stalled.postponedCount! } : null

  return {
    totalCheckins,
    todayWeekday,
    weekdayRate,
    bestWeekday,
    worstWeekday,
    worstWeekdayMisses,
    plannedToday,
    doneToday,
    allDoneToday: plannedToday > 0 && doneToday === plannedToday,
    habits: stats,
    openToday,
    weekDone: countWeek(input.checkins, today, 0),
    lastWeekDone: countWeek(input.checkins, today, -1),
    moodPracticeDiff: moodPractice(input, from, today),
    stalledTask,
  }
}

/** Отметок «сделано» за календарную неделю (offset 0 — текущая, −1 — прошлая). */
function countWeek(checkins: readonly CoachCheckin[], today: DateString, offsetWeeks: number): number {
  const wd = weekday(today)
  const monday = addDays(today, -(wd - 1) + offsetWeeks * 7)
  const sunday = addDays(monday, 6)
  return checkins.filter((c) => isDone(c.status) && c.date >= monday && c.date <= sunday).length
}

/** Среднее настроение в дни с практикой минус в дни без неё; null — данных мало. */
function moodPractice(input: CoachInput, from: DateString, today: DateString): number | null {
  const practiceDays = new Set(input.sessions.filter((s) => s.date >= from && s.date <= today && s.minutes > 0).map((s) => s.date))
  const withP: number[] = []
  const without: number[] = []
  for (const r of input.reflections) {
    if (r.date < from || r.date > today) continue
    ;(practiceDays.has(r.date) ? withP : without).push(r.mood)
  }
  if (withP.length < 3 || without.length < 3) return null
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  return avg(withP) - avg(without)
}
