import { describe, expect, it } from 'vitest'
import { detectFriction, detectHabitPairs, detectStreakRisks } from './friction'
import type { CoachCheckin, CoachFacts, CoachHabit } from './analyze'

const TODAY = '2026-11-21'

function makeHabit(id: string, title: string): CoachHabit {
  return { id, title, days: [1, 2, 3, 4, 5, 6, 7], createdAt: '2026-10-01', archived: false, level: 0, levels: 2, current: 6 }
}

describe('Predictive & friction engine (#110)', () => {
  it('detects streak slip risks from paused, repeated mini, worstWeekday, or low mood', () => {
    const facts: CoachFacts = {
      totalCheckins: 20,
      todayWeekday: 6,
      weekdayRate: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 0.3, 7: 1 },
      bestWeekday: 1,
      worstWeekday: 6,
      worstWeekdayMisses: 3,
      plannedToday: 2,
      doneToday: 0,
      allDoneToday: false,
      habits: [],
      openToday: [
        { id: 'h1', title: 'Бег', rate: 0.8, planned: 10, current: 10, level: 0, levels: 2, openToday: true, paused: true },
        { id: 'h2', title: 'Чтение', rate: 0.7, planned: 10, current: 5, level: 0, levels: 2, openToday: true },
      ],
      weekDone: 8,
      lastWeekDone: 9,
      moodPracticeDiff: null,
      stalledTask: null,
    }
    const checkins: CoachCheckin[] = [
      { habitId: 'h2', date: '2026-11-20', status: 'mini' },
      { habitId: 'h2', date: '2026-11-19', status: 'mini' },
    ]
    const risks = detectStreakRisks(checkins, facts, [], TODAY)
    expect(risks).toEqual([
      { habitId: 'h1', title: 'Бег', streak: 10, reason: 'paused' },
      { habitId: 'h2', title: 'Чтение', streak: 5, reason: 'recentMini' },
    ])
  })

  it('detects friction for mini-heavy habits (>60%) and stalled tasks (>=3 postpones)', () => {
    const h = makeHabit('h1', 'Медитация')
    const checkins: CoachCheckin[] = [
      { habitId: 'h1', date: '2026-11-15', status: 'mini' },
      { habitId: 'h1', date: '2026-11-16', status: 'mini' },
      { habitId: 'h1', date: '2026-11-17', status: 'mini' },
      { habitId: 'h1', date: '2026-11-18', status: 'mini' },
      { habitId: 'h1', date: '2026-11-19', status: 'done' },
    ]
    const tasks = [
      { id: 't1', title: 'Разобрать почту', status: 'open', postponedCount: 4 },
      { id: 't2', title: 'Закрытая', status: 'done', postponedCount: 5 },
    ]
    const items = detectFriction([h], checkins, tasks, TODAY)
    expect(items).toEqual([
      { kind: 'habitMini', id: 'h1', title: 'Медитация', metric: 80 },
      { kind: 'taskPostponed', id: 't1', title: 'Разобрать почту', metric: 4 },
    ])
  })

  it('detects strong habit co-occurrence pairs with deduplication', () => {
    const h1 = makeHabit('h1', 'Бег')
    const h2 = makeHabit('h2', 'Медитация')
    const checkins: CoachCheckin[] = []
    for (let d = 10; d <= 16; d++) {
      const date = `2026-11-${d}`
      checkins.push({ habitId: 'h1', date, status: 'done' })
      if (d <= 15) checkins.push({ habitId: 'h2', date, status: 'done' })
    }
    // h1: 7 days, h2: 6 days (all 6 overlap with h1) -> P(h2|h1)=86%, P(h1|h2)=100%
    const pairs = detectHabitPairs([h1, h2], checkins, TODAY, 28)
    expect(pairs).toHaveLength(1)
    expect(pairs[0].ratePct).toBeGreaterThanOrEqual(86)
    expect(pairs[0].coDays).toBe(6)
  })
})
