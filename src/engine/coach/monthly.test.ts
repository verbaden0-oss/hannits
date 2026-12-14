import { describe, it, expect } from 'vitest'
import { buildMonthlyBrief, getInsightTargetMonth, validateMonthlySummary } from './monthly'

describe('Monthly Coach Summary (#112e)', () => {
  it('picks previous month before day 28 and current month from day 28 onward', () => {
    expect(getInsightTargetMonth('2026-01-15')).toEqual({
      month: '2025-12',
      startDate: '2025-12-01',
      endDate: '2025-12-31',
    })
    expect(getInsightTargetMonth('2026-11-28')).toEqual({
      month: '2026-11',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    })
  })

  it('builds anonymized brief with accurate counts and validates text numbers', () => {
    const brief = buildMonthlyBrief({
      targetMonth: '2026-10',
      habits: [{ id: 'h1', title: 'Чтение', schedule: [1, 2, 3, 4, 5, 6, 7] }],
      checkins: [
        { habitId: 'h1', date: '2026-10-01', status: 'done' },
        { habitId: 'h1', date: '2026-10-02', status: 'mini' },
        { habitId: 'h1', date: '2026-10-03', status: 'done' },
      ],
      streaks: { h1: { current: 3, best: 12 } },
      sessions: [{ date: '2026-10-05', minutes: 25 }],
      tasks: [{ status: 'done', completedAt: '2026-10-06T12:00:00Z' }],
      reflections: [
        { date: '2026-10-01', mood: 4 },
        { date: '2026-10-02', mood: 4 },
        { date: '2026-10-03', mood: 5 },
      ],
    })

    expect(brief.month).toBe('2026-10')
    expect(brief.daysCompleted).toBe(3)
    expect(brief.totalDone).toBe(3)
    expect(brief.maxStreak).toBe(12)
    expect(brief.practiceMinutes).toBe(25)
    expect(brief.tasksDone).toBe(1)
    expect(brief.topHabit).toEqual({ title: 'Чтение', doneDays: 3 })
    expect(brief.avgMood).toBe(4.3)

    expect(
      validateMonthlySummary('В октябре ты держался 3 дня, лучшая серия достигла 12, а практика заняла 25 минут.', brief, []),
    ).toEqual({ ok: true })
    expect(validateMonthlySummary('Ты выполнил 99 привычек.', brief, [])).toEqual({
      ok: false,
      reason: 'unauthorized-number: 99',
    })
  })
})

it('caps weekly goals and ignores off-schedule, future and pre-creation checkins', () => {
  const brief = buildMonthlyBrief({ targetMonth: '2026-11', today: '2026-11-18', streaks: {},
    habits: [
      { id: 'fixed', title: 'Read', schedule: [1], createdAt: '2026-11-16' },
      { id: 'flex', title: 'Run', schedule: [], weeklyTarget: 1, createdAt: '2026-11-15' },
    ],
    checkins: [
      { habitId: 'fixed', date: '2026-11-09', status: 'done' },
      { habitId: 'fixed', date: '2026-11-18', status: 'done' },
      { habitId: 'fixed', date: '2026-11-23', status: 'done' },
      { habitId: 'flex', date: '2026-11-15', status: 'done' },
      { habitId: 'flex', date: '2026-11-16', status: 'done' },
      { habitId: 'flex', date: '2026-11-17', status: 'mini' },
    ],
  })
  expect(brief).toMatchObject({ totalPlanned: 3, totalDone: 2, daysCompleted: 3 })
})
