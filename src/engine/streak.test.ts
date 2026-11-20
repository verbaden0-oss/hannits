import { describe, expect, it } from 'vitest'
import { computeStreak, type CheckinEntry } from './streak'
import type { Weekday } from './dates'

// 2026-11-16 — понедельник
const MON_WED_FRI: Weekday[] = [1, 3, 5]

describe('стрики привычки (PLAN §5)', () => {
  it('пусто: без отметок серия 0', () => {
    const r = computeStreak(MON_WED_FRI, [], '2026-11-16', '2026-11-16')
    expect(r).toEqual({ current: 0, best: 0, paused: false, freezeDates: [], doneToday: false, freezeAvailable: true })
  })

  it('ручная заморозка — одна на неделю: вторая считается пропуском', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' }, // пн
      { date: '2026-11-18', status: 'freeze' }, // ср — заморозка недели
      { date: '2026-11-20', status: 'freeze' }, // пт — лишняя, это пропуск
      { date: '2026-11-23', status: 'done' }, // пн следующей недели
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-23', '2026-11-16')
    expect(r.freezeDates).toEqual(['2026-11-18'])
    expect(r.current).toBe(2)

    const wed = computeStreak(MON_WED_FRI, checkins.slice(0, 2), '2026-11-18', '2026-11-16')
    expect(wed.freezeAvailable).toBe(false)
    expect(computeStreak(MON_WED_FRI, checkins.slice(0, 1), '2026-11-18', '2026-11-16').freezeAvailable).toBe(true)
  })

  it('считаются только запланированные дни, незапланированный не прерывает', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' }, // пн
      { date: '2026-11-18', status: 'done' }, // ср
      { date: '2026-11-20', status: 'done' }, // пт
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-20', '2026-11-16')
    expect(r.current).toBe(3)
    expect(r.best).toBe(3)
    expect(r.doneToday).toBe(true)
  })

  it('mini — полноценный день: продлевает серию', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'mini' },
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-18', '2026-11-16')
    expect(r.current).toBe(2)
  })

  it('сегодняшний день без отметки серию не прерывает', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-20', '2026-11-16')
    expect(r.current).toBe(2)
    expect(r.paused).toBe(false)
    expect(r.doneToday).toBe(false)
  })

  it('пропущенный запланированный день закрывается заморозкой: серия сохраняется, но не растёт', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      // пт 2026-11-20 пропущен
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-23', '2026-11-16')
    expect(r.current).toBe(2)
    expect(r.freezeDates).toEqual(['2026-11-20'])
    expect(r.paused).toBe(false)
  })

  it('заморозка одна на календарную неделю; второй пропуск той же недели — пауза', () => {
    // 16 пропущен → заморозка; 18 пропущен той же недели → пауза; 20 — сегодня, ещё не решено
    const r = computeStreak(MON_WED_FRI, [], '2026-11-20', '2026-11-16')
    expect(r.freezeDates).toEqual(['2026-11-16'])
    expect(r.current).toBe(0)
    expect(r.paused).toBe(true)
  })

  it('второй пропуск подряд без заморозки обнуляет серию', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-02', status: 'done' },
      { date: '2026-11-04', status: 'done' },
      { date: '2026-11-06', status: 'done' },
      { date: '2026-11-09', status: 'done' },
      { date: '2026-11-11', status: 'done' },
      { date: '2026-11-13', status: 'done' },
      // 16 → заморозка; 18 → пауза; 20 → второй пропуск подряд: обнуление
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-23', '2026-11-02')
    expect(r.freezeDates).toEqual(['2026-11-16'])
    expect(r.current).toBe(0)
    expect(r.paused).toBe(false)
    expect(r.best).toBe(6)
  })

  it('лучшая серия за всё время сохраняется', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      { date: '2026-11-20', status: 'done' },
      { date: '2026-11-23', status: 'done' },
      { date: '2026-11-25', status: 'done' },
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-25', '2026-11-16')
    expect(r.current).toBe(5)
    expect(r.best).toBe(5)
  })

  it('отметка после паузы возобновляет серию с сохранённого значения', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'freeze' }, // явная заморозка
      { date: '2026-11-18', status: 'done' },
      // пт 20 пропущен → лимит недели исчерпан → пауза
      { date: '2026-11-23', status: 'done' }, // возобновление
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-23', '2026-11-16')
    expect(r.current).toBe(2)
    expect(r.paused).toBe(false)
  })

  it('новая календарная неделя даёт новую заморозку', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'done' },
      // пт 20 — заморозка (неделя 16.11)
      { date: '2026-11-23', status: 'done' },
      { date: '2026-11-25', status: 'done' },
      // пт 27 — заморозка (неделя 23.11)
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-28', '2026-11-16')
    expect(r.freezeDates).toEqual(['2026-11-20', '2026-11-27'])
    expect(r.current).toBe(4)
    expect(r.paused).toBe(false)
  })

  it('явная заморозка занимает лимит недели', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'freeze' }, // явная заморозка
      // пт 20 пропущен — лимит недели исчерпан → пауза
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-21', '2026-11-16')
    expect(r.freezeDates).toEqual(['2026-11-18'])
    expect(r.current).toBe(1)
    expect(r.paused).toBe(true)
  })

  it('явный пропуск в прошлом закрывается заморозкой, как и отсутствие отметки', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-18', status: 'miss' },
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-20', '2026-11-16')
    expect(r.freezeDates).toEqual(['2026-11-18'])
    expect(r.current).toBe(1)
  })

  it('отметки в незапланированные дни игнорируются', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-17', status: 'done' }, // вт — не запланирован
      { date: '2026-11-16', status: 'done' },
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-17', '2026-11-16')
    expect(r.current).toBe(1)
  })

  it('отметки после «сегодня» не влияют на результат', () => {
    const checkins: CheckinEntry[] = [
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-25', status: 'done' }, // будущее
    ]
    const r = computeStreak(MON_WED_FRI, checkins, '2026-11-18', '2026-11-16')
    expect(r.current).toBe(1)
  })

  it('пустой график: серия всегда 0', () => {
    const checkins: CheckinEntry[] = [{ date: '2026-11-16', status: 'done' }]
    const r = computeStreak([], checkins, '2026-11-18', '2026-11-16')
    expect(r.current).toBe(0)
    expect(r.doneToday).toBe(false)
  })

  it('начало позже сегодняшнего дня — пустой результат', () => {
    const r = computeStreak(MON_WED_FRI, [], '2026-11-16', '2026-11-20')
    expect(r).toEqual({ current: 0, best: 0, paused: false, freezeDates: [], doneToday: false, freezeAvailable: true })
  })
})
