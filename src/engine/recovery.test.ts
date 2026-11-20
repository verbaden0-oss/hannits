import { describe, expect, it } from 'vitest'
import type { RecoveryPlan, UrgeEntry } from '../db/types'
import { bestCleanPeriod, cleanStart, haltAdvice, lastRelapse, recentHighUrges, savedMoney, sobrietyDays, urgePatterns } from './recovery'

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
  supportContacts: [],
  emergencyNumber: '112',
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
