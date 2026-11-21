import { describe, expect, it } from 'vitest'
import { selectLeverWithBandit, type LeverCandidate } from './bandit'
import { detectRiskWindows, toServerRiskWindows } from './riskWindows'
import { planCoach } from './levers'
import type { CoachFacts } from './analyze'
import type { PacingSignals } from './pacing'

function makeCandidate(lever: 'lossAversion' | 'patternExposure' | 'futurePacing', priorRank: number): LeverCandidate {
  return {
    priorRank,
    plan: {
      message: { kind: 'future' },
      lever,
      action: null,
      pacing: 'steady',
      urgent: priorRank === 0,
    },
  }
}

describe('Lever Bandit (selectLeverWithBandit, #109)', () => {
  it('preserves clinical priority on cold start (< 3 total trials)', () => {
    const candidates = [makeCandidate('lossAversion', 0), makeCandidate('futurePacing', 2)]
    const chosen = selectLeverWithBandit(candidates, { lossAversion: { wins: 0, trials: 1 }, futurePacing: { wins: 1, trials: 1 } })
    expect(chosen?.lever).toBe('lossAversion')
  })

  it('prefers higher-converting lever once sufficient trials exist', () => {
    const candidates = [makeCandidate('lossAversion', 0), makeCandidate('patternExposure', 1), makeCandidate('futurePacing', 2)]
    const chosen = selectLeverWithBandit(candidates, {
      lossAversion: { wins: 1, trials: 10 },
      patternExposure: { wins: 1, trials: 8 },
      futurePacing: { wins: 8, trials: 10 },
    })
    expect(chosen?.lever).toBe('futurePacing')
  })

  it('never overrides safety modes afterLapse and overload in planCoach', () => {
    const facts: CoachFacts = {
      totalCheckins: 10,
      todayWeekday: 4,
      weekdayRate: { 1: 1, 2: 1, 3: 1, 4: 0.2, 5: 1, 6: 1, 7: 1 },
      bestWeekday: 1,
      worstWeekday: 4,
      worstWeekdayMisses: 4,
      plannedToday: 2,
      doneToday: 0,
      allDoneToday: false,
      habits: [{ id: 'h1', title: 'Бег', rate: 0.8, planned: 10, current: 7, level: 0, levels: 2, openToday: true }],
      openToday: [{ id: 'h1', title: 'Бег', rate: 0.8, planned: 10, current: 7, level: 0, levels: 2, openToday: true }],
      weekDone: 5,
      lastWeekDone: 5,
      moodPracticeDiff: null,
      stalledTask: null,
    }
    const overloadSignals: PacingSignals = {
      recoveryEnabled: true,
      urges: [{ date: '2026-11-21', hour: 21, intensity: 9 }],
      lapses: [],
      moods: [],
    }
    const plan = planCoach({
      facts,
      signals: overloadSignals,
      today: '2026-11-21',
      hour: 20,
      tone: 'hard',
      outcomes: { lossAversion: { wins: 20, trials: 20 } },
    })
    expect(plan?.pacing).toBe('overload')
    expect(plan?.lever).toBe('compassion')
  })
})

describe('Risk Windows (detectRiskWindows, #109)', () => {
  it('clusters weekday x 2-hour buckets and returns top 2 windows', () => {
    // 2026-11-19 & 2026-11-12 are Thursdays (weekday 4), 2026-11-21 & 2026-11-14 are Saturdays (weekday 6)
    const windows = detectRiskWindows(
      {
        urges: [
          { date: '2026-11-19', hour: 21, intensity: 8 },
          { date: '2026-11-12', hour: 20, intensity: 9 },
          { date: '2026-11-05', hour: 21, intensity: 7 },
          { date: '2026-11-21', hour: 22, intensity: 6 },
          { date: '2026-11-14', hour: 23, intensity: 7 },
          // Single isolated urge should not trigger a window
          { date: '2026-11-18', hour: 10, intensity: 4 },
        ],
      },
      '2026-11-21',
    )

    expect(windows).toHaveLength(2)
    expect(windows[0]).toMatchObject({ weekday: 4, startHour: 20, endHour: 22, count: 3, avgIntensity: 8 })
    expect(windows[1]).toMatchObject({ weekday: 6, startHour: 22, endHour: 24, count: 2 })
    expect(toServerRiskWindows(windows)).toEqual([
      { weekday: 4, hour: 20 },
      { weekday: 6, hour: 22 },
    ])
  })

  it('ignores entries outside windowDays', () => {
    const windows = detectRiskWindows(
      {
        urges: [
          { date: '2026-08-01', hour: 21, intensity: 9 },
          { date: '2026-08-08', hour: 21, intensity: 9 },
        ],
      },
      '2026-11-21',
      60,
    )
    expect(windows).toEqual([])
  })
})
