/**
 * Pure monthly summary brief builder & validator ("Letter to myself", #112e).
 * Privacy invariant: no diary/note/reflection strings leave the device — only anonymized numbers & habit titles.
 */

import { eachDay, isoToLocalDate, weekday } from '../dates'
import { validateCoachText, type ValidationResult } from './validate'

export interface MonthlyBriefV1 {
  v: 1
  month: string
  startDate: string
  endDate: string
  daysCompleted: number
  totalPlanned: number
  totalDone: number
  completionRatePct: number
  maxStreak: number
  practiceMinutes: number
  tasksDone: number
  topHabit: { title: string; doneDays: number } | null
  avgMood: number | null
  limits: {
    maxChars: 420
    maxSentences: 6
  }
}

export interface MonthlyBriefInput {
  targetMonth: string
  today?: string
  habits: readonly { id: string; title: string; schedule: readonly number[]; createdAt?: string; weeklyTarget?: number | null; archived?: boolean }[]
  checkins: readonly { habitId: string; date: string; status: 'done' | 'mini' | 'skip' | 'miss' | 'progress' | 'freeze' }[]
  streaks: Record<string, { current: number; best: number }>
  sessions?: readonly { date: string; minutes: number }[]
  tasks?: readonly { status: string; completedAt?: string | null }[]
  reflections?: readonly { date: string; mood: number }[]
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

export function monthDateRange(yyyyMm: string): { startDate: string; endDate: string } {
  const [y, m] = yyyyMm.split('-').map(Number)
  const lastDay = daysInMonth(y, m)
  return {
    startDate: `${y}-${pad2(m)}-01`,
    endDate: `${y}-${pad2(m)}-${pad2(lastDay)}`,
  }
}

/**
 * Determine target month for monthly summary:
 * On days >= 28 of the current month -> current month; otherwise -> previous completed calendar month.
 */
export function getInsightTargetMonth(todayStr: string): { month: string; startDate: string; endDate: string } {
  const [y, m, d] = todayStr.split('-').map(Number)
  let targetYear = y
  let targetMonth = m
  if (d < 28) {
    targetMonth -= 1
    if (targetMonth < 1) {
      targetMonth = 12
      targetYear -= 1
    }
  }
  const month = `${targetYear}-${pad2(targetMonth)}`
  return { month, ...monthDateRange(month) }
}

/** Build deterministic anonymized monthly summary brief. */
export function buildMonthlyBrief(input: MonthlyBriefInput): MonthlyBriefV1 {
  const { startDate, endDate: monthEnd } = monthDateRange(input.targetMonth)
  const endDate = input.today && input.today < monthEnd ? input.today : monthEnd
  const days = eachDay(startDate, endDate)

  const checkinMap = new Map<string, string>()
  const doneDates = new Set<string>()
  for (const c of input.checkins) {
    if (c.date < startDate || c.date > endDate) continue
    checkinMap.set(`${c.habitId}:${c.date}`, c.status)
  }

  let totalPlanned = 0
  let totalDone = 0
  let maxStreak = 0
  let topHabit: { title: string; doneDays: number } | null = null

  for (const h of input.habits) {
    if (h.archived) continue
    const streak = input.streaks[h.id]?.best ?? 0
    if (streak > maxStreak) maxStreak = streak

    let planned = 0
    let done = 0
    let weekPlanned = 0
    let weekDone = 0
    for (const dayStr of days) {
      if (h.createdAt && dayStr < h.createdAt) continue
      const wd = weekday(dayStr)
      if (wd === 1) weekPlanned = weekDone = 0
      const target = h.weeklyTarget && h.weeklyTarget >= 1 ? h.weeklyTarget : null
      if (!target && !h.schedule.includes(wd)) continue
      if (!target || weekPlanned < target) {
        weekPlanned++
        planned++
      }
      const status = checkinMap.get(`${h.id}:${dayStr}`)
      if (status === 'done' || status === 'mini') {
        doneDates.add(dayStr)
        if (!target || weekDone < target) {
          weekDone++
          done++
        }
      }
    }
    totalPlanned += planned
    totalDone += done
    if (done > 0 && (!topHabit || done > topHabit.doneDays)) {
      topHabit = { title: h.title.slice(0, 40), doneDays: done }
    }
  }

  let practiceMinutes = 0
  for (const s of input.sessions ?? []) {
    if (s.date >= startDate && s.date <= endDate) practiceMinutes += s.minutes
  }

  let tasksDone = 0
  for (const t of input.tasks ?? []) {
    if (t.status === 'done' && typeof t.completedAt === 'string') {
      const cDate = isoToLocalDate(t.completedAt)
      if (cDate && cDate >= startDate && cDate <= endDate) tasksDone += 1
    }
  }

  const monthMoods = (input.reflections ?? []).filter((r) => r.date >= startDate && r.date <= endDate)
  const avgMood =
    monthMoods.length >= 3
      ? Math.round((monthMoods.reduce((acc, r) => acc + r.mood, 0) / monthMoods.length) * 10) / 10
      : null

  return {
    v: 1,
    month: input.targetMonth,
    startDate,
    endDate,
    daysCompleted: doneDates.size,
    totalPlanned,
    totalDone,
    completionRatePct: totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0,
    maxStreak,
    practiceMinutes: Math.round(practiceMinutes),
    tasksDone,
    topHabit,
    avgMood,
    limits: {
      maxChars: 420,
      maxSentences: 6,
    },
  }
}

export function extractMonthlyNumbers(brief: MonthlyBriefV1): Set<number> {
  const allowed = new Set<number>([1, 2, 3, 5, 7, 10])
  const fields = [
    brief.daysCompleted,
    brief.totalPlanned,
    brief.totalDone,
    brief.completionRatePct,
    brief.maxStreak,
    brief.practiceMinutes,
    brief.tasksDone,
    brief.topHabit?.doneDays,
  ]
  for (const val of fields) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      allowed.add(Math.round(val))
    }
  }
  if (brief.avgMood !== null && Number.isFinite(brief.avgMood)) {
    for (const p of String(brief.avgMood).split('.')) {
      const n = Number(p)
      if (Number.isInteger(n)) allowed.add(n)
    }
  }
  return allowed
}

/** Validate LLM-generated monthly summary letter against strict safety, numeric & length bounds. */
export function validateMonthlySummary(
  text: string,
  brief: MonthlyBriefV1,
  bannedWords: readonly string[],
): ValidationResult {
  return validateCoachText(text, {
    allowedNumbers: extractMonthlyNumbers(brief),
    bannedWords,
    maxChars: brief.limits?.maxChars ?? 420,
    maxSentences: brief.limits?.maxSentences ?? 6,
  })
}
