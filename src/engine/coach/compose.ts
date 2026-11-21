/**
 * «Наставник» — слой решения: из фактов выбирает, ЧТО сказать (вид сообщения + числа),
 * но не КАК (текст — в ru.ts, рендер — в state). Чистые функции.
 */

import type { Weekday } from '../dates'
import type { CoachFacts, HabitStat } from './analyze'

export type CoachTone = 'calm' | 'warn' | 'win' | 'grow' | 'care'

export type CoachMessage =
  | { kind: 'firstSteps' }
  | { kind: 'allDone' }
  | { kind: 'risk'; title: string; streak: number }
  | { kind: 'starter'; title: string }
  | { kind: 'autopilot'; title: string }
  | { kind: 'struggling'; title: string }
  | { kind: 'bestDay'; weekday: Weekday }
  | { kind: 'momentum'; delta: number }
  | { kind: 'moodPractice'; higher: boolean }
  | { kind: 'care' }
  | { kind: 'reset' }
  | { kind: 'pattern'; weekday: Weekday; misses: number; taskTitle?: string }
  | { kind: 'identity'; title: string; identity: string }
  | { kind: 'future' }

export const TONE: Record<CoachMessage['kind'], CoachTone> = {
  firstSteps: 'calm',
  allDone: 'win',
  risk: 'warn',
  starter: 'calm',
  autopilot: 'grow',
  struggling: 'warn',
  bestDay: 'calm',
  momentum: 'win',
  moodPractice: 'grow',
  care: 'care',
  reset: 'care',
  pattern: 'warn',
  identity: 'grow',
  future: 'calm',
}

const AUTOPILOT_RATE = 0.85
const STRUGGLING_RATE = 0.35
const RISK_STREAK = 3
const MOOD_DIFF = 0.3

/** Детерминированный выбор варианта по сиду (дню). */
export function pick<T>(items: readonly T[], seed: number): T {
  return items[((seed % items.length) + items.length) % items.length]
}

function byRateDesc(a: HabitStat, b: HabitStat): number {
  return (b.rate ?? 0) - (a.rate ?? 0) || b.current - a.current
}

/**
 * Привычка под риском: открыта сегодня и серия ≥ 3 — её жалко потерять (неприятие потери).
 * Приоритет — самой длинной серии; слабый день недели поднимает её выше при равенстве.
 */
function riskHabit(facts: CoachFacts): HabitStat | null {
  const weakToday = facts.worstWeekday === facts.todayWeekday
  const risky = facts.openToday.filter((h) => h.current >= RISK_STREAK)
  const weight = (h: HabitStat) => h.current + (weakToday || (h.rate !== null && h.rate < 0.6) ? 0.5 : 0)
  return risky.sort((a, b) => weight(b) - weight(a))[0] ?? null
}

/** Все уместные сообщения, самые полезные — первыми (для блока «Наставник» на «Прогрессе»). */
export function coachMessages(facts: CoachFacts): CoachMessage[] {
  if (facts.totalCheckins < 3) return [{ kind: 'firstSteps' }]

  const out: CoachMessage[] = []
  if (facts.allDoneToday) out.push({ kind: 'allDone' })

  const risk = riskHabit(facts)
  if (risk) out.push({ kind: 'risk', title: risk.title, streak: risk.current })

  if (facts.doneToday === 0 && facts.openToday.length > 0) {
    const starter = [...facts.openToday].sort(byRateDesc)[0]
    out.push({ kind: 'starter', title: starter.title })
  }

  const autopilot = facts.habits.find((h) => h.rate !== null && h.rate >= AUTOPILOT_RATE && h.planned >= 8 && h.level < h.levels - 1)
  if (autopilot) out.push({ kind: 'autopilot', title: autopilot.title })

  const struggling = facts.habits.find((h) => h.rate !== null && h.rate <= STRUGGLING_RATE && h.planned >= 6)
  if (struggling) out.push({ kind: 'struggling', title: struggling.title })

  if (facts.bestWeekday === facts.todayWeekday) out.push({ kind: 'bestDay', weekday: facts.todayWeekday })

  if (facts.weekDone > 0 || facts.lastWeekDone > 0) out.push({ kind: 'momentum', delta: facts.weekDone - facts.lastWeekDone })

  if (facts.moodPracticeDiff !== null && Math.abs(facts.moodPracticeDiff) >= MOOD_DIFF) {
    out.push({ kind: 'moodPractice', higher: facts.moodPracticeDiff > 0 })
  }

  return out
}

/**
 * Одна реплика дня. Время решает state: вечером важнее защитить серию (риск),
 * утром — задать разгон (старт). «Первый шаг» и «идеальный день» важны всегда.
 * Когда ничего срочного нет — ротация информационных реплик по сиду (каждый день по-новому).
 */
export function coachLine(facts: CoachFacts, seed: number, opts: { evening?: boolean } = {}): CoachMessage | null {
  const all = coachMessages(facts)
  if (all.length === 0) return null

  const urgent: CoachMessage['kind'][] = ['firstSteps', 'allDone']
  if (opts.evening) urgent.push('risk')
  if (facts.doneToday === 0) urgent.push('starter')
  for (const kind of urgent) {
    const m = all.find((x) => x.kind === kind)
    if (m) return m
  }
  return pick(all, seed)
}
