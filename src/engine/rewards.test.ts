import { describe, expect, it } from 'vitest'
import { ACHIEVEMENT_IDS as ACHIEVEMENTS, evaluateAchievements, rollSurprise, SURPRISE_CHANCE } from './rewards'

describe('награды (PLAN §5)', () => {
  it('сюрприз с вероятностью 1 из 4: rng подменяется в тестах', () => {
    expect(rollSurprise(() => 0, false)).toBe(true)
    expect(rollSurprise(() => 0.249, false)).toBe(true)
    expect(rollSurprise(() => 0.25, false)).toBe(false)
    expect(rollSurprise(() => 0.99, false)).toBe(false)
  })

  it('сюрприз не выпадает дважды подряд', () => {
    expect(rollSurprise(() => 0, true)).toBe(false)
    expect(rollSurprise(() => 0.1, true)).toBe(false)
  })

  it('шанс 1 из 4 — константа движка', () => {
    expect(SURPRISE_CHANCE).toBe(0.25)
  })

  it('достижения по правилам, а не случайно', () => {
    expect(evaluateAchievements({ totalCheckins: 1, bestStreak: 0, stagesCompleted: 0, levelsUpped: 0, reflections: 0 }, [])).toEqual(['first-checkin'])
    expect(evaluateAchievements({ totalCheckins: 0, bestStreak: 7, stagesCompleted: 0, levelsUpped: 0, reflections: 0 }, [])).toEqual(['streak-7'])
    expect(evaluateAchievements({ totalCheckins: 0, bestStreak: 100, stagesCompleted: 0, levelsUpped: 0, reflections: 0 }, [])).toEqual(['streak-7', 'streak-30', 'streak-100'])
  })

  it('уже полученные не выдаются повторно', () => {
    const got = evaluateAchievements(
      { totalCheckins: 10, bestStreak: 7, stagesCompleted: 0, levelsUpped: 0, reflections: 0 },
      ['first-checkin', 'streak-7'],
    )
    expect(got).toEqual([])
  })

  it('все правила покрыты', () => {
    const got = evaluateAchievements(
      { totalCheckins: 5, bestStreak: 3, stagesCompleted: 1, levelsUpped: 1, reflections: 1 },
      [],
    )
    expect(got).toEqual(['first-checkin', 'first-stage', 'first-level-up', 'first-reflection'])
  })

  it('список достижений не пуст и id уникальны', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThan(0)
    expect(new Set(ACHIEVEMENTS).size).toBe(ACHIEVEMENTS.length)
  })
})
