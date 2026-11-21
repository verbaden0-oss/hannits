/**
 * Pure predictive & diagnostic analytics on device (#110):
 * - Streak slip risk forecast (proactive mini-version nudge)
 * - Friction detection (high mini-ratio habits & repeatedly postponed tasks)
 * - Habit co-occurrence pairs ("After A, B is done in N% of days")
 */

import { addDays, diffDays, type DateString } from '../dates'
import type { CoachCheckin, CoachFacts, CoachHabit } from './analyze'

export interface StreakRiskItem {
  habitId: string
  title: string
  streak: number
  reason: 'worstWeekday' | 'recentMini' | 'lowMood' | 'paused'
}

export interface FrictionItem {
  kind: 'habitMini' | 'taskPostponed'
  id: string
  title: string
  /** Процент мини-отметок (для habitMini) или число переносов (для taskPostponed). */
  metric: number
}

export interface HabitPair {
  anchorHabitId: string
  anchorTitle: string
  targetHabitId: string
  targetTitle: string
  /** Условная вероятность P(target | anchor) в процентах (0..100). */
  ratePct: number
  coDays: number
}

/** Прогноз риска срыва серии среди открытых сегодня привычек с серией >= 3. */
export function detectStreakRisks(
  checkins: readonly CoachCheckin[],
  facts: CoachFacts,
  reflections: readonly { date: DateString; mood: number }[],
  today: DateString,
): StreakRiskItem[] {
  const isWorstDay =
    facts.worstWeekday !== null &&
    facts.worstWeekday === facts.todayWeekday &&
    (facts.weekdayRate[facts.todayWeekday] ?? 1) < 0.6

  const hasRecentLowMood = reflections.some((r) => {
    const ago = diffDays(r.date, today)
    return ago >= 0 && ago <= 1 && r.mood <= 2
  })

  const miniWindowStart = addDays(today, -3)
  const miniCounts = new Map<string, number>()
  for (const c of checkins) {
    if (c.status === 'mini' && c.date >= miniWindowStart && c.date < today) {
      miniCounts.set(c.habitId, (miniCounts.get(c.habitId) ?? 0) + 1)
    }
  }

  const risks: StreakRiskItem[] = []
  for (const h of facts.openToday) {
    if (h.current < 3) continue
    if (h.paused) {
      risks.push({ habitId: h.id, title: h.title, streak: h.current, reason: 'paused' })
    } else if ((miniCounts.get(h.id) ?? 0) >= 2) {
      risks.push({ habitId: h.id, title: h.title, streak: h.current, reason: 'recentMini' })
    } else if (isWorstDay) {
      risks.push({ habitId: h.id, title: h.title, streak: h.current, reason: 'worstWeekday' })
    } else if (hasRecentLowMood) {
      risks.push({ habitId: h.id, title: h.title, streak: h.current, reason: 'lowMood' })
    }
  }

  return risks.sort((a, b) => b.streak - a.streak).slice(0, 2)
}

/** Поиск трения: привычки, где >60% выполнений за 14 дней — мини-версии, и задачи с >=3 переносами. */
export function detectFriction(
  habits: readonly CoachHabit[],
  checkins: readonly CoachCheckin[],
  tasks: readonly { id: string; title: string; status: string; postponedCount?: number }[],
  today: DateString,
): FrictionItem[] {
  const from = addDays(today, -13)
  const counts = new Map<string, { mini: number; total: number }>()
  for (const c of checkins) {
    if (c.date < from || c.date > today) continue
    if (c.status !== 'done' && c.status !== 'mini') continue
    const prev = counts.get(c.habitId) ?? { mini: 0, total: 0 }
    prev.total += 1
    if (c.status === 'mini') prev.mini += 1
    counts.set(c.habitId, prev)
  }

  const items: FrictionItem[] = []
  for (const h of habits) {
    if (h.archived) continue
    const c = counts.get(h.id)
    if (!c || c.total < 5) continue
    const ratio = c.mini / c.total
    if (ratio > 0.6) {
      items.push({ kind: 'habitMini', id: h.id, title: h.title, metric: Math.round(ratio * 100) })
    }
  }

  for (const t of tasks) {
    if (t.status === 'open' && (t.postponedCount ?? 0) >= 3) {
      items.push({ kind: 'taskPostponed', id: t.id, title: t.title, metric: t.postponedCount ?? 3 })
    }
  }

  return items.sort((a, b) => b.metric - a.metric).slice(0, 3)
}

/** Поиск устойчивых связок привычек: в дни выполнения A привычка B закрывается в >=75% случаев (lift > 1.1). */
export function detectHabitPairs(
  habits: readonly CoachHabit[],
  checkins: readonly CoachCheckin[],
  today: DateString,
  windowDays = 28,
): HabitPair[] {
  const active = habits.filter((h) => !h.archived)
  if (active.length < 2) return []

  const from = addDays(today, -(windowDays - 1))
  const byHabit = new Map<string, Set<DateString>>()
  const allDays = new Set<DateString>()

  for (const c of checkins) {
    if (c.date < from || c.date > today) continue
    if (c.status !== 'done' && c.status !== 'mini') continue
    let set = byHabit.get(c.habitId)
    if (!set) {
      set = new Set<DateString>()
      byHabit.set(c.habitId, set)
    }
    set.add(c.date)
    allDays.add(c.date)
  }

  const totalObservedDays = Math.max(windowDays, allDays.size)
  const pairs: HabitPair[] = []

  for (const a of active) {
    const daysA = byHabit.get(a.id)
    if (!daysA || daysA.size < 5) continue
    for (const b of active) {
      if (a.id === b.id) continue
      const daysB = byHabit.get(b.id)
      if (!daysB || daysB.size < 5) continue

      let coDays = 0
      for (const d of daysA) {
        if (daysB.has(d)) coDays += 1
      }
      if (coDays < 5) continue

      const condRate = coDays / daysA.size
      const baseRate = daysB.size / totalObservedDays
      const lift = baseRate > 0 ? condRate / baseRate : 0

      if (condRate >= 0.75 && lift >= 1.1) {
        pairs.push({
          anchorHabitId: a.id,
          anchorTitle: a.title,
          targetHabitId: b.id,
          targetTitle: b.title,
          ratePct: Math.round(condRate * 100),
          coDays,
        })
      }
    }
  }

  // Дедупликация симметричных пар (оставляем более сильное направление)
  const seen = new Set<string>()
  const unique: HabitPair[] = []
  for (const p of pairs.sort((x, y) => y.ratePct - x.ratePct || y.coDays - x.coDays)) {
    const key = [p.anchorHabitId, p.targetHabitId].sort().join('|')
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(p)
    if (unique.length >= 2) break
  }

  return unique
}
