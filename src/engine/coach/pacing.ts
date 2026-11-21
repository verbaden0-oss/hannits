/**
 * Pacing mode computation (pure functions).
 * Determines psychological pace: afterLapse > overload > momentum > steady.
 */

import type { CheckinStatus } from '../../db/types'
import { addDays, diffDays, weekday, type DateString } from '../dates'
import type { CoachHabit, CoachCheckin } from './analyze'

export type PacingMode = 'afterLapse' | 'overload' | 'momentum' | 'steady'

export interface PacingSignals {
  recoveryEnabled: boolean
  urges: readonly { date: DateString; hour: number | null; intensity: number }[]
  lapses: readonly DateString[] // RecoveryPlan.relapses \u222a lapseReviews dates
  moods: readonly { date: DateString; mood: number }[]
  pausedHabitsCount?: number
}

export const LAPSE_RECENT_DAYS = 3
export const LAPSE_MOMENTUM_DAYS = 14
export const OVERLOAD_URGES_COUNT = 3
export const OVERLOAD_URGES_DAYS = 2
export const OVERLOAD_URGE_INTENSITY = 8
export const OVERLOAD_URGE_INTENSITY_DAYS = 1
export const OVERLOAD_MOOD_THRESHOLD = 2
export const OVERLOAD_PAUSED_HABITS = 2
export const MOMENTUM_RATE_THRESHOLD = 0.8
export const MOMENTUM_WINDOW_DAYS = 14
export const MOMENTUM_MIN_PLANNED = 7
export const MOMENTUM_URGE_INTENSITY_CEILING = 7
export const MOMENTUM_URGE_DAYS = 3

const isDoneStatus = (s: CheckinStatus): boolean => s === 'done' || s === 'mini'

function hasConsecutiveLowMood(moods: readonly { date: DateString; mood: number }[], today: DateString): boolean {
  if (!moods || moods.length < 2) return false
  const recent = moods
    .filter((m) => {
      const diff = diffDays(m.date, today)
      return diff >= 0 && diff <= 3
    })
    .sort((a, b) => b.date.localeCompare(a.date))

  for (let i = 0; i < recent.length - 1; i++) {
    const cur = recent[i]
    const prev = recent[i + 1]
    const diff = diffDays(prev.date, cur.date)
    if (diff === 1 && cur.mood <= OVERLOAD_MOOD_THRESHOLD && prev.mood <= OVERLOAD_MOOD_THRESHOLD) {
      return true
    }
  }
  return false
}

export function computeMomentumRate(
  habits: readonly CoachHabit[],
  checkins: readonly CoachCheckin[],
  today: DateString
): { planned: number; done: number; rate: number | null } {
  const from = addDays(today, -(MOMENTUM_WINDOW_DAYS - 1))
  const active = habits.filter((h) => !h.archived)
  const doneSet = new Set<string>()

  for (const c of checkins) {
    if (isDoneStatus(c.status) && c.date >= from && c.date <= today) {
      doneSet.add(`${c.habitId}:${c.date}`)
    }
  }

  let planned = 0
  let done = 0

  for (const h of active) {
    for (let i = 0; i < MOMENTUM_WINDOW_DAYS; i++) {
      const d = addDays(from, i)
      if (d < h.createdAt) continue
      const wd = weekday(d)
      if (!h.days.includes(wd)) continue
      planned++
      if (doneSet.has(`${h.id}:${d}`)) {
        done++
      }
    }
  }

  return {
    planned,
    done,
    rate: planned >= MOMENTUM_MIN_PLANNED ? done / planned : null,
  }
}

export function pacingMode(
  input: { habits: readonly CoachHabit[]; checkins: readonly CoachCheckin[] },
  signals: PacingSignals,
  today: DateString
): PacingMode {
  // 1. afterLapse priority
  if (signals.recoveryEnabled && signals.lapses && signals.lapses.length > 0) {
    const hasRecentLapse = signals.lapses.some((lapseDate) => {
      const diff = diffDays(lapseDate, today)
      return diff >= 0 && diff <= LAPSE_RECENT_DAYS
    })
    if (hasRecentLapse) return 'afterLapse'
  }

  // 2. overload priority
  const isPausedOverload = (signals.pausedHabitsCount ?? 0) >= OVERLOAD_PAUSED_HABITS
  const isMoodOverload = hasConsecutiveLowMood(signals.moods, today)

  let isUrgeCountOverload = false
  let isUrgeIntensityOverload = false

  if (signals.recoveryEnabled && signals.urges && signals.urges.length > 0) {
    const count48h = signals.urges.filter((u) => {
      const diff = diffDays(u.date, today)
      return diff >= 0 && diff <= OVERLOAD_URGES_DAYS
    }).length
    if (count48h >= OVERLOAD_URGES_COUNT) isUrgeCountOverload = true

    const hasHighIntensity24h = signals.urges.some((u) => {
      const diff = diffDays(u.date, today)
      return diff >= 0 && diff <= OVERLOAD_URGE_INTENSITY_DAYS && u.intensity >= OVERLOAD_URGE_INTENSITY
    })
    if (hasHighIntensity24h) isUrgeIntensityOverload = true
  }

  if (isPausedOverload || isMoodOverload || isUrgeCountOverload || isUrgeIntensityOverload) {
    return 'overload'
  }

  // 3. momentum check
  const momentum = computeMomentumRate(input.habits, input.checkins, today)
  if (momentum.rate !== null && momentum.rate >= MOMENTUM_RATE_THRESHOLD) {
    let blockedByRecovery = false
    if (signals.recoveryEnabled) {
      if (signals.urges && signals.urges.some((u) => {
        const diff = diffDays(u.date, today)
        return diff >= 0 && diff <= MOMENTUM_URGE_DAYS && u.intensity >= MOMENTUM_URGE_INTENSITY_CEILING
      })) {
        blockedByRecovery = true
      }
      if (signals.lapses && signals.lapses.some((l) => {
        const diff = diffDays(l, today)
        return diff >= 0 && diff <= LAPSE_MOMENTUM_DAYS
      })) {
        blockedByRecovery = true
      }
    }
    if (!blockedByRecovery) return 'momentum'
  }

  // 4. default steady
  return 'steady'
}
