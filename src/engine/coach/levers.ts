/**
 * Pure coach lever planning (planCoach).
 * Maps rhythm facts, pacing signals, hour and tone to a deterministic CoachPlan.
 */

import type { DateString } from '../dates'
import type { CoachCheckin, CoachFacts, CoachHabit } from './analyze'
import { coachLine, type CoachMessage } from './compose'
import { pacingMode, type PacingMode, type PacingSignals } from './pacing'

export type CoachToneSetting = 'soft' | 'direct' | 'hard'

export type Lever =
  | 'lossAversion'
  | 'patternExposure'
  | 'futurePacing'
  | 'identityStake'
  | 'momentumChallenge'
  | 'compassion'
  | 'aveReset'

export type CoachAction =
  | { kind: 'miniHabit'; habitId: string; minutes: number }
  | { kind: 'levelUp'; habitId: string }
  | { kind: 'openSos' }
  | { kind: 'openLapseReview' }
  | { kind: 'openThought' }

export interface CoachPlan {
  message: CoachMessage
  lever: Lever | null
  action: CoachAction | null
  pacing: PacingMode
  urgent: boolean
}

export function planCoach(params: {
  facts: CoachFacts
  signals: PacingSignals
  today: DateString
  hour: number
  tone: CoachToneSetting
  seed?: number
  habits?: readonly CoachHabit[]
  checkins?: readonly CoachCheckin[]
}): CoachPlan | null {
  const { facts, signals, today, hour, tone, seed = 0, habits, checkins } = params

  // 1. Determine pacing mode using real habits/checkins when provided
  const habitsInput: readonly CoachHabit[] = habits ?? facts.habits.map((h) => ({
    id: h.id,
    title: h.title,
    days: [],
    createdAt: '2026-01-01',
    archived: false,
    level: h.level,
    levels: h.levels,
    current: h.current,
    paused: h.paused,
    identity: h.identity,
  }))

  const pacing = pacingMode({ habits: habitsInput, checkins: checkins ?? [] }, signals, today)

  // 2. In overload and afterLapse, tone is strictly forced to soft
  const effectiveTone: CoachToneSetting = (pacing === 'overload' || pacing === 'afterLapse') ? 'soft' : tone

  // 3. Strict modes
  if (pacing === 'afterLapse') {
    return {
      message: { kind: 'reset' },
      lever: 'aveReset',
      action: { kind: 'openLapseReview' },
      pacing,
      urgent: true,
    }
  }

  if (pacing === 'overload') {
    return {
      message: { kind: 'care' },
      lever: 'compassion',
      action: { kind: 'openSos' },
      pacing,
      urgent: true,
    }
  }

  // 4. Momentum & Steady lever evaluation by priority and minimum tone
  const isEvening = hour >= 18

  // Lever: lossAversion (min tone: direct)
  if (isEvening && (effectiveTone === 'direct' || effectiveTone === 'hard')) {
    const riskHabit = facts.openToday.find((h) => h.current >= 3)
    if (riskHabit) {
      return {
        message: { kind: 'risk', title: riskHabit.title, streak: riskHabit.current },
        lever: 'lossAversion',
        action: { kind: 'miniHabit', habitId: riskHabit.id, minutes: 2 },
        pacing,
        urgent: true,
      }
    }
  }

  // Lever: patternExposure (min tone: direct)
  if (
    facts.worstWeekday !== null &&
    facts.worstWeekday === facts.todayWeekday &&
    facts.weekdayRate[facts.todayWeekday] !== null &&
    facts.weekdayRate[facts.todayWeekday]! < 0.5 &&
    facts.worstWeekdayMisses >= 3 &&
    (effectiveTone === 'direct' || effectiveTone === 'hard')
  ) {
    return {
      message: {
        kind: 'pattern',
        weekday: facts.todayWeekday,
        misses: facts.worstWeekdayMisses,
        taskTitle: facts.stalledTask?.title,
      },
      lever: 'patternExposure',
      action: null,
      pacing,
      urgent: true,
    }
  }

  // Lever: futurePacing (min tone: direct)
  if (isEvening && facts.doneToday === 0 && facts.plannedToday > 0 && (effectiveTone === 'direct' || effectiveTone === 'hard')) {
    return {
      message: { kind: 'future' },
      lever: 'futurePacing',
      action: null,
      pacing,
      urgent: false,
    }
  }

  // Lever: identityStake (min tone: hard)
  if (effectiveTone === 'hard') {
    const identityHabit = facts.openToday.find((h) => typeof h.identity === 'string' && h.identity.trim().length > 0)
    if (identityHabit) {
      return {
        message: { kind: 'identity', title: identityHabit.title, identity: identityHabit.identity!.trim() },
        lever: 'identityStake',
        action: null,
        pacing,
        urgent: false,
      }
    }
  }

  // Lever: momentumChallenge (min tone: soft, requires momentum pacing)
  if (pacing === 'momentum') {
    const autopilotHabit = facts.habits.find(
      (h) => h.rate !== null && h.rate >= 0.85 && h.planned >= 8 && h.level < h.levels - 1
    )
    if (autopilotHabit) {
      return {
        message: { kind: 'autopilot', title: autopilotHabit.title },
        lever: 'momentumChallenge',
        action: { kind: 'levelUp', habitId: autopilotHabit.id },
        pacing,
        urgent: false,
      }
    }
  }

  // 5. Fallback to regular V1 coachLine rotation
  const line = coachLine(facts, seed, { evening: isEvening })
  if (!line) return null

  return {
    message: line,
    lever: null,
    action: null,
    pacing,
    urgent: line.kind === 'firstSteps' || line.kind === 'allDone',
  }
}
