import { describe, expect, it } from 'vitest'
import { computeWeeklyStreak, doneInWeek, type CheckinEntry } from './streak'
import { addDays } from './dates'

const done = (date: string): CheckinEntry => ({ date, status: 'done' })

// 2026-11-18 — среда; понедельник этой недели — 2026-11-16.
const TODAY = '2026-11-18'
const START = '2026-10-01'

describe('doneInWeek', () => {
  it('считает выполнения в календарной неделе даты', () => {
    const entries = [done('2026-11-16'), done('2026-11-17'), done('2026-11-09')]
    expect(doneInWeek(entries, TODAY)).toBe(2)
    expect(doneInWeek(entries, '2026-11-09')).toBe(1)
  })
})

describe('computeWeeklyStreak: N раз в неделю', () => {
  it('цель недели ещё не добрана — серия не растёт', () => {
    const r = computeWeeklyStreak([done('2026-11-16'), done('2026-11-17')], 3, TODAY, START)
    expect(r.current).toBe(0)
    expect(r.doneToday).toBe(false)
  })

  it('цель текущей недели добрана — серия 1', () => {
    const r = computeWeeklyStreak([done('2026-11-16'), done('2026-11-17'), done('2026-11-18')], 3, TODAY, START)
    expect(r.current).toBe(1)
    expect(r.doneToday).toBe(true)
  })

  it('три недели подряд с целью 2 — серия 3', () => {
    const entries = [
      // позапрошлая неделя (2026-11-02..08)
      done('2026-11-03'), done('2026-11-05'),
      // прошлая неделя (2026-11-09..15)
      done('2026-11-10'), done('2026-11-14'),
      // эта неделя (с 2026-11-16)
      done('2026-11-16'), done('2026-11-17'),
    ]
    const r = computeWeeklyStreak(entries, 2, TODAY, '2026-11-02')
    expect(r.current).toBe(3)
    expect(r.best).toBe(3)
  })

  it('прошлая неделя недобрана — серия обрывается, best сохраняется', () => {
    const entries = [
      done('2026-11-03'), done('2026-11-05'), // позапрошлая: 2 — ок
      done('2026-11-10'), // прошлая: 1 — мало (цель 2)
      done('2026-11-16'), done('2026-11-17'), // эта: 2 — ок
    ]
    const r = computeWeeklyStreak(entries, 2, TODAY, '2026-11-02')
    expect(r.current).toBe(1)
    expect(r.best).toBe(1)
  })

  it('будущий старт — пустая серия', () => {
    expect(computeWeeklyStreak([], 3, TODAY, addDays(TODAY, 7)).current).toBe(0)
  })
})
