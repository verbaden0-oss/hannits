import { describe, expect, it } from 'vitest'
import { computeLevelSuggestion, computeRuns } from './levels'
import type { Weekday } from './dates'
import type { CheckinEntry } from './streak'

const MON_WED_FRI: Weekday[] = [1, 3, 5]

describe('уровни привычки (PLAN §5)', () => {
  it('пустая история: предложений нет', () => {
    expect(computeLevelSuggestion(computeRuns(MON_WED_FRI, [], [], '2026-11-16'), 4, 0)).toBe(null)
  })

  it('7 дней подряд со статусом done → предложение повысить', () => {
    const checkins: CheckinEntry[] = []
    const done = ['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-04', '2026-11-06', '2026-11-09']
    for (const d of done) checkins.push({ date: d, status: 'done' })
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-09')
    expect(runs.doneRun).toBe(7)
    expect(computeLevelSuggestion(runs, 4, 0)).toBe('up')
  })

  it('после смены уровня счёт начинается заново: назавтра повторного предложения нет', () => {
    const done = ['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-04', '2026-11-06', '2026-11-09', '2026-11-11']
    const checkins: CheckinEntry[] = done.map((d) => ({ date: d, status: 'done' as const }))
    // Повысили 09.11 — 11.11 это первый день нового счёта.
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-11', '2026-11-09')
    expect(runs.doneRun).toBe(1)
    expect(computeLevelSuggestion(runs, 4, 1)).toBe(null)
    // Пропуски до смены уровня тоже не считаются.
    expect(computeRuns(MON_WED_FRI, [], [], '2026-11-11', '2026-11-09').missRun).toBe(0)
  })

  it('6 дней — ещё рано; 7 с mini внутри — тоже рано (нужен статус done)', () => {
    const six: CheckinEntry[] = ['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-04', '2026-11-06'].map((d) => ({ date: d, status: 'done' as const }))
    expect(computeLevelSuggestion(computeRuns(MON_WED_FRI, six, [], '2026-11-06'), 4, 0)).toBe(null)

    const withMini: CheckinEntry[] = [
      ...['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-04', '2026-11-06'].map((d) => ({ date: d, status: 'done' as const })),
      { date: '2026-11-09', status: 'mini' },
    ]
    expect(computeLevelSuggestion(computeRuns(MON_WED_FRI, withMini, [], '2026-11-09'), 4, 0)).toBe(null)
  })

  it('на последнем уровне повышать некуда', () => {
    const checkins: CheckinEntry[] = ['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-04', '2026-11-06', '2026-11-09'].map((d) => ({ date: d, status: 'done' as const }))
    expect(computeLevelSuggestion(computeRuns(MON_WED_FRI, checkins, [], '2026-11-09'), 4, 3)).toBe(null)
  })

  it('2 пропуска подряд → предложение вернуться', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'freeze' },
      { date: '2026-11-20', status: 'freeze' },
      { date: '2026-11-23', status: 'done' },
      // 25 и 27 пропущены; сегодня 2026-11-28
    ]
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-28')
    expect(runs.missRun).toBe(2)
    expect(computeLevelSuggestion(runs, 4, 2)).toBe('down')
  })

  it('один пропуск — предложения вернуться нет; сегодняшний пропуск не считается', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      { date: '2026-11-20', status: 'done' },
      { date: '2026-11-23', status: 'done' },
      // 25 пропущен, 27 — сегодня без отметки (день не кончился)
    ]
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-27')
    expect(runs.missRun).toBe(1)
    expect(computeLevelSuggestion(runs, 4, 2)).toBe(null)
  })

  it('заморозка прерывает серию пропусков', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      { date: '2026-11-20', status: 'done' },
      // 23 — пропуск недели, автоматически заморозка
      { date: '2026-11-25', status: 'done' },
    ]
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-27')
    expect(runs.missRun).toBe(0)
  })

  it('пропущенный день между отметками рвёт серию done', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      { date: '2026-11-20', status: 'done' },
      // 23 пропущен (заморозка)
      { date: '2026-11-25', status: 'done' },
      { date: '2026-11-27', status: 'done' },
    ]
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-27')
    expect(runs.doneRun).toBe(2)
  })

  it('отметки в незапланированные дни не влияют на серии', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-17', status: 'done' }, // вт — не запланирован
      { date: '2026-11-16', status: 'done' },
    ]
    const runs = computeRuns(MON_WED_FRI, checkins, [], '2026-11-17')
    expect(runs.doneRun).toBe(1)
  })
})
