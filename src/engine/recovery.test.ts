import { describe, expect, it } from 'vitest'
import type { LapseReview, RecoveryPlan, ThoughtRecord, UrgeEntry } from '../db/types'
import { bestCleanPeriod, cleanStart, haltAdvice, lastRelapse, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, urgePatterns } from './recovery'

const plan: RecoveryPlan = {
  id: 'me',
  enabled: true,
  startedAt: '2026-11-01',
  relapses: ['2026-11-10', '2026-11-20'],
  dailySpend: 250,
  currency: '₽',
  values: [],
  warningSigns: [],
  triggers: [],
  barriers: [],
}

function urge(patch: Partial<UrgeEntry>): UrgeEntry {
  return { date: '2026-11-24', urge: 'ставки', intensity: 5, emotion: null, ...patch }
}

describe('чистый путь', () => {
  it('считается от последнего срыва', () => {
    expect(lastRelapse(plan)).toBe('2026-11-20')
    expect(cleanStart(plan)).toBe('2026-11-20')
    expect(sobrietyDays(plan, '2026-11-25')).toBe(5)
  })

  it('без срывов — от начала пути; путь не начат — ноль', () => {
    expect(sobrietyDays({ ...plan, relapses: [] }, '2026-11-25')).toBe(24)
    expect(sobrietyDays({ ...plan, startedAt: null, relapses: [] }, '2026-11-25')).toBe(0)
  })

  it('лучший период — самый длинный отрезок между срывами', () => {
    expect(bestCleanPeriod(plan, '2026-11-25')).toBe(10)
  })

  it('сэкономленные деньги — только при введённом расходе', () => {
    expect(savedMoney(10, 250)).toBe(2500)
    expect(savedMoney(10, null)).toBeNull()
    expect(savedMoney(10, 0)).toBeNull()
    expect(savedMoney(3, 99.5)).toBe(299)
  })
})

describe('urgePatterns', () => {
  it('средняя сила, сильные тяги и группировки', () => {
    const entries = [
      urge({ intensity: 8, emotion: 'тревога', hour: 21 }),
      urge({ intensity: 4, emotion: 'скука', hour: 21 }),
      urge({ intensity: 9, emotion: 'тревога', hour: 9 }),
    ]
    const patterns = urgePatterns(entries)
    expect(patterns.total).toBe(3)
    expect(patterns.average).toBe(7)
    expect(patterns.high).toBe(2)
    expect(patterns.byEmotion[0]).toEqual({ key: 'тревога', count: 2 })
    expect(patterns.byHour[0]).toEqual({ key: '21', count: 2 })
    expect(patterns.byWeekday).toHaveLength(1)
  })

  it('пустой журнал — нули без деления на ноль', () => {
    expect(urgePatterns([])).toMatchObject({ total: 0, average: 0, high: 0 })
  })
})

describe('HALT и свежие тяги', () => {
  it('подсказки идут в порядке HALT без повторов', () => {
    expect(haltAdvice(['tired', 'hungry', 'hungry'])).toEqual(['hungry', 'tired'])
    expect(haltAdvice([])).toEqual([])
  })

  it('сильные тяги за последние 7 дней — только факт', () => {
    const entries = [
      urge({ date: '2026-11-24', intensity: 8 }),
      urge({ date: '2026-11-18', intensity: 9 }),
      urge({ date: '2026-11-25', intensity: 7 }),
      urge({ date: '2026-11-23', intensity: 5 }),
    ]
    expect(recentHighUrges(entries, '2026-11-25', 7)).toBe(2)
  })
})

describe('самостоятельная активность и следующие шаги', () => {
  it('показывает только заполненные опоры и активность за последние семь дней', () => {
    const setup = {
      ...plan,
      values: ['семья'],
      triggers: ['вечер'],
      practiceHistory: [{ id: 'p1', practiceKey: 'safety' as const, date: '2026-11-24', completedAt: '2026-11-24T10:00:00.000Z' }],
    }
    const urges = [urge({ date: '2026-11-25' }), urge({ date: '2026-11-15' })]
    const reviews = [{ id: 'r1', date: '2026-11-25', whatHappened: 'Событие', triggers: [], thoughts: [], feelings: [], whatHelped: [], nextTime: 'Позвонить другу', createdAt: '2026-11-25' }] satisfies LapseReview[]
    const thoughts = [{ id: 't1', date: '2026-11-10', situation: 'Ситуация', automaticThought: '', emotions: '', evidenceFor: '', evidenceAgainst: '', balancedThought: '', action: '', createdAt: '2026-11-10' }] satisfies ThoughtRecord[]

    expect(recoveryProgress(setup, urges, reviews, thoughts, '2026-11-25')).toEqual({
      milestones: [
        { key: 'reasons', complete: true },
        { key: 'signals', complete: true },
        { key: 'barriers', complete: false },
        { key: 'practice', complete: true },
        { key: 'reflection', complete: true },
      ],
      completedMilestones: 4,
      totalMilestones: 5,
      activitiesLast7Days: 3,
      activeDaysLast7Days: 2,
    })
  })

  it('выбирает подсказку только по записям и данным плана', () => {
    expect(recoveryRecommendation(plan, [urge({ intensity: 8 })], [], [], '2026-11-25')).toEqual({
      key: 'safety-plan',
      observations: 1,
      nextStep: null,
    })
    expect(recoveryRecommendation({ ...plan, triggers: ['вечер'] }, [], [], [], '2026-11-25')).toEqual({
      key: 'add-barrier',
      observations: 1,
      nextStep: null,
    })
    const review: LapseReview = {
      id: 'r1',
      date: '2026-11-24',
      whatHappened: 'Событие',
      triggers: [],
      thoughts: [],
      feelings: [],
      whatHelped: [],
      nextTime: 'Позвонить другу',
      createdAt: '2026-11-24',
    }
    expect(recoveryRecommendation(plan, [], [review], [], '2026-11-25')).toMatchObject({
      key: 'previous-step',
      nextStep: 'Позвонить другу',
    })
    expect(recoveryRecommendation(plan, [], [], [], '2026-11-25')).toMatchObject({ key: 'start-small' })
  })
})
