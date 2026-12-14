import { lapseDates } from './riskWindows'
import { describe, expect, it } from 'vitest'
import {
  buildWeeklyBrief,
  extractBriefNumbers,
  formatIsoWeek,
  getInsightTargetWeek,
  validateWeeklyInsights,
  type WeeklyBriefInput,
} from './weekly'

describe('weekly engine', () => {
  it('formatIsoWeek calculates ISO weeks correctly', () => {
    expect(formatIsoWeek('2026-11-22')).toBe('2026-W47')
    expect(formatIsoWeek('2026-11-16')).toBe('2026-W47')
    expect(formatIsoWeek('2026-01-01')).toBe('2026-W01')
  })

  it('getInsightTargetWeek selects proper week window based on day and hour', () => {
    // Sunday 19:00 -> current week
    const sunEvening = getInsightTargetWeek('2026-11-22', 19)
    expect(sunEvening.startDate).toBe('2026-11-16')
    expect(sunEvening.endDate).toBe('2026-11-22')
    expect(sunEvening.week).toBe('2026-W47')

    // Sunday 14:00 -> previous week
    const sunAfternoon = getInsightTargetWeek('2026-11-22', 14)
    expect(sunAfternoon.startDate).toBe('2026-11-09')
    expect(sunAfternoon.endDate).toBe('2026-11-15')
    expect(sunAfternoon.week).toBe('2026-W46')

    // Monday 10:00 -> previous week
    const monMorning = getInsightTargetWeek('2026-11-23', 10)
    expect(monMorning.startDate).toBe('2026-11-16')
    expect(monMorning.endDate).toBe('2026-11-22')
    expect(monMorning.week).toBe('2026-W47')
  })

  it('buildWeeklyBrief aggregates habits, weekdays and recovery accurately', () => {
    const input: WeeklyBriefInput = {
      targetDate: '2026-11-22', // Sunday of W47
      habits: [
        {
          id: 'h1',
          title: 'Утренняя зарядка',
          schedule: [1, 2, 3, 4, 5, 6, 7],
        },
        {
          id: 'h2',
          title: 'Чтение',
          schedule: [1, 3, 5],
        },
      ],
      checkins: [
        { habitId: 'h1', date: '2026-11-16', status: 'done' }, // Mon
        { habitId: 'h1', date: '2026-11-17', status: 'done' }, // Tue
        { habitId: 'h1', date: '2026-11-18', status: 'done' }, // Wed
        { habitId: 'h1', date: '2026-11-19', status: 'mini' }, // Thu
        { habitId: 'h1', date: '2026-11-20', status: 'done' }, // Fri
        { habitId: 'h1', date: '2026-11-21', status: 'miss' }, // Sat
        { habitId: 'h1', date: '2026-11-22', status: 'done' }, // Sun
        { habitId: 'h2', date: '2026-11-16', status: 'done' }, // Mon
        { habitId: 'h2', date: '2026-11-18', status: 'done' }, // Wed
        { habitId: 'h2', date: '2026-11-20', status: 'skip' }, // Fri
      ],
      streaks: {
        h1: { current: 6, best: 14 },
        h2: { current: 2, best: 5 },
      },
      recovery: {
        enabled: true,
        urges: [
          { date: '2026-11-17', intensity: 7, hour: 20 },
          { date: '2026-11-20', intensity: 8, hour: 22 },
        ],
        lapses: [{ date: '2026-11-21' }],
        thoughts: [
          { date: '2026-11-15', distortions: ['previous'] },
          { date: '2026-11-23', distortions: ['next'] },
          { date: '2026-11-17', distortions: ['allOrNothing', 'catastrophizing'] },
          { date: '2026-11-20', distortions: ['allOrNothing', 'fortuneTelling'] },
        ],
      },
    }

    const brief = buildWeeklyBrief(input)

    expect(brief.week).toBe('2026-W47')
    expect(brief.startDate).toBe('2026-11-16')
    expect(brief.endDate).toBe('2026-11-22')
    expect(brief.habits).toHaveLength(2)

    // h1: planned 7, done 6 (done + mini)
    expect(brief.habits[0].plannedDays).toBe(7)
    expect(brief.habits[0].doneDays).toBe(6)
    expect(brief.habits[0].rate).toBe(86)

    // h2: planned 3, done 2
    expect(brief.habits[1].plannedDays).toBe(3)
    expect(brief.habits[1].doneDays).toBe(2)
    expect(brief.habits[1].rate).toBe(67)

    expect(brief.totalPlanned).toBe(10)
    expect(brief.totalDone).toBe(8)
    expect(brief.maxStreakRecord).toBe(14)

    // best weekday is Monday (both done 2/2 = 100%) or Wednesday
    expect(brief.bestWeekday).toBe(1)
    // worst weekday is Saturday (0/1 = 0%)
    expect(brief.worstWeekday).toBe(6)

    expect(brief.recovery).toBeDefined()
    expect(brief.recovery?.urgesCount).toBe(2)
    expect(brief.recovery?.lapsesCount).toBe(1)
    expect(brief.recovery?.urgesBySlot.evening).toBe(2)
    expect(brief.recovery?.topDistortions).toEqual(['allOrNothing', 'catastrophizing', 'fortuneTelling'])
  })

  it('validateWeeklyInsights verifies cards and requires fact number in record card', () => {
    const brief = buildWeeklyBrief({
      targetDate: '2026-11-22',
      habits: [{ id: 'h1', title: 'Спорт', schedule: [1, 2, 3] }],
      checkins: [
        { habitId: 'h1', date: '2026-11-16', status: 'done' },
        { habitId: 'h1', date: '2026-11-17', status: 'done' },
        { habitId: 'h1', date: '2026-11-18', status: 'done' },
      ],
      streaks: { h1: { current: 3, best: 12 } },
    })

    const numbers = extractBriefNumbers(brief)
    expect(numbers.has(12)).toBe(true)
    expect(numbers.has(3)).toBe(true)

    // Valid response
    const valid = validateWeeklyInsights(
      {
        cards: [
          { kind: 'trap', text: 'По субботам падает фокус на вечерних делах.' },
          { kind: 'lever', text: 'Перенос спорта на утро дает 100% стабильность.' },
          { kind: 'record', text: 'Ты удержал лучшую серию в 12 дней подряд.' },
        ],
      },
      brief
    )
    expect(valid.ok).toBe(true)

    // Invalid: record card has invented number
    const inventedNum = validateWeeklyInsights(
      {
        cards: [
          { kind: 'trap', text: 'Ловушка.' },
          { kind: 'lever', text: 'Рычаг.' },
          { kind: 'record', text: 'Ты сделал 999 отжиманий.' },
        ],
      },
      brief
    )
    expect(inventedNum.ok).toBe(false)
    if (!inventedNum.ok) {
      expect(inventedNum.reason).toBe('record_number_not_in_brief')
    }

    // Invalid: duplicate kinds
    const dupes = validateWeeklyInsights(
      {
        cards: [
          { kind: 'trap', text: 'Ловушка 1.' },
          { kind: 'trap', text: 'Ловушка 2.' },
          { kind: 'record', text: 'Серия 12 дней.' },
        ],
      },
      brief
    )
    expect(dupes.ok).toBe(false)

    // Invalid: banned word
    const banned = validateWeeklyInsights(
      {
        cards: [
          { kind: 'trap', text: 'Опасность срыва после работы.' },
          { kind: 'lever', text: 'Рычаг.' },
          { kind: 'record', text: 'Серия 12 дней.' },
        ],
      },
      brief,
      ['срыв']
    )
    expect(banned.ok).toBe(false)
    if (!banned.ok) {
      expect(banned.reason).toContain('banned_word_срыв')
    }
  })
})

it('keeps separate reviews without duplicating their plan date', () => {
  const date = '2026-11-16'
  expect(lapseDates([date], [{ date }])).toEqual([date])
  expect(lapseDates([date], [{ date }, { date }])).toEqual([date, date])
})

it('limits flexible targets to eligible days', () => {
  const brief = buildWeeklyBrief({ targetDate: '2026-11-22', today: '2026-11-18', streaks: {},
    habits: [{ id: 'h', title: 'Walk', createdAt: '2026-11-17', schedule: [], weeklyTarget: 3 }],
    checkins: [{ habitId: 'h', date: '2026-11-17', status: 'mini' }],
  })
  expect(brief.habits[0]).toMatchObject({ plannedDays: 2, doneDays: 1 })
})
