import { describe, expect, it } from 'vitest'
import { averageRating, buildPlan, planWeeks, replanFrom, sessionMinutes, shouldAdvanceStage, shouldSlowDown, STAGE_KEYS, weeklyCompletion } from './plan'

describe('план прогрессии навыка (PLAN §5)', () => {
  it('этапов пять, план начинается с этапа уровня пользователя', () => {
    expect(STAGE_KEYS).toEqual(['intro', 'basics', 'practice', 'confidence', 'mastery'])

    const fromScratch = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 3 })
    expect(fromScratch.startStage).toBe(0)
    expect(fromScratch.stages.map((s) => s.key)).toEqual([...STAGE_KEYS])
    expect(planWeeks(fromScratch.stages)).toBe(15)

    const mid = buildPlan({ level: 3, kind: 'skill', baseMinutes: 20, daysPerWeek: 3 })
    expect(mid.startStage).toBe(2)
    expect(mid.stages.map((s) => s.key)).toEqual(['practice', 'confidence', 'mastery'])
  })

  it('пересчёт плана после правки: пройденные этапы не меняются', () => {
    const before = buildPlan({ level: 1, kind: 'skill', baseMinutes: 40, daysPerWeek: 3 }).stages
    const after = replanFrom(before, 2, { level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 5, stageWeeks: 2 })
    expect(after.slice(0, 2)).toEqual(before.slice(0, 2))
    expect(after[2]).toEqual({ key: 'practice', weeks: 2, minutes: 20, targetSessions: 10 })
    expect(after.map((s) => s.key)).toEqual(before.map((s) => s.key))
  })

  it('средняя самооценка: пусто — 0', () => {
    expect(averageRating([])).toBe(0)
    expect(averageRating([6, 8])).toBe(7)
  })

  it('длина сессии: 50% на старте, +25% за этап, максимум 125%, округление до 5, минимум 5', () => {
    expect(sessionMinutes(40, 0, 0)).toBe(20)
    expect(sessionMinutes(40, 1, 0)).toBe(30)
    expect(sessionMinutes(40, 2, 0)).toBe(40)
    expect(sessionMinutes(40, 3, 0)).toBe(50) // 125%
    expect(sessionMinutes(40, 4, 0)).toBe(50) // упор в 125%
    expect(sessionMinutes(30, 0, 0)).toBe(15)
    expect(sessionMinutes(18, 0, 0)).toBe(10) // 9 → 10
    expect(sessionMinutes(10, 0, 0)).toBe(5) // 5 → минимум
    expect(sessionMinutes(4, 0, 0)).toBe(5) // меньше минимума → 5
  })

  it('план уровня 1: сессии 50/75/100/125/125% от базы 40', () => {
    const plan = buildPlan({ level: 1, kind: 'skill', baseMinutes: 40, daysPerWeek: 3 })
    expect(plan.stages.map((s) => s.minutes)).toEqual([20, 30, 40, 50, 50])
  })

  it('длина этапа: навык 2–4 недели, по умолчанию 3; хобби всегда 3', () => {
    const def = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 2 })
    expect(def.stages[0].weeks).toBe(3)

    const short = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 2, stageWeeks: 2 })
    expect(short.stages[0].weeks).toBe(2)

    const long = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 2, stageWeeks: 4 })
    expect(long.stages[0].weeks).toBe(4)

    const tooLong = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 2, stageWeeks: 9 })
    expect(tooLong.stages[0].weeks).toBe(4)

    const hobby = buildPlan({ level: 1, kind: 'hobby', baseMinutes: 20, daysPerWeek: 2, stageWeeks: 2 })
    expect(hobby.stages[0].weeks).toBe(3)
  })

  it('целевые сессии этапа = дни недели × недели', () => {
    const plan = buildPlan({ level: 1, kind: 'skill', baseMinutes: 20, daysPerWeek: 3, stageWeeks: 2 })
    expect(plan.stages[0].targetSessions).toBe(6)
    expect(plan.stages[4].targetSessions).toBe(6)
  })

  it('переход этапа: навык — 80% и оценка ≥ 7; хобби — без порогов', () => {
    expect(shouldAdvanceStage('skill', 8, 10, 7)).toBe(true)
    expect(shouldAdvanceStage('skill', 7, 10, 7)).toBe(false) // 70%
    expect(shouldAdvanceStage('skill', 8, 10, 6)).toBe(false) // оценка 6
    expect(shouldAdvanceStage('skill', 0, 0, 7)).toBe(false) // нет плана
    expect(shouldAdvanceStage('hobby', 0, 10, 0)).toBe(true)
    expect(shouldAdvanceStage('hobby', 2, 10, 5)).toBe(true)
  })

  it('замедление: две недели подряд < 50%', () => {
    expect(shouldSlowDown([0.4, 0.3])).toBe(true)
    expect(shouldSlowDown([0.49, 0.49])).toBe(true)
    expect(shouldSlowDown([0.5, 0.4])).toBe(false)
    expect(shouldSlowDown([0.8, 0.4, 0.3])).toBe(true) // считаем две последние
    expect(shouldSlowDown([0.2])).toBe(false)
    expect(shouldSlowDown([])).toBe(false)
  })

  it('выполнение по неделям: только полные недели после начала этапа, по порядку', () => {
    // Вторник 2026-11-17: прошлые полные недели — 02.11–08.11 и 09.11–15.11.
    const today = '2026-11-17'
    // Навык создан сегодня — прошлых недель этапа нет, замедляться не с чего.
    expect(weeklyCompletion([], 3, today, today)).toEqual([])
    expect(shouldSlowDown(weeklyCompletion([], 3, today, today))).toBe(false)
    // Этап начался в среду 04.11 — первая неделя неполная и не считается.
    expect(weeklyCompletion([], 3, '2026-11-04', today)).toEqual([0])
    // Обе недели внутри этапа: 1 из 3 и 3 из 3 — порядок хронологический.
    const dates = ['2026-11-03', '2026-11-09', '2026-11-11', '2026-11-13']
    expect(weeklyCompletion(dates, 3, '2026-11-01', today)).toEqual([1 / 3, 1])
    expect(weeklyCompletion([], 0, '2026-11-01', today)).toEqual([])
  })
})
