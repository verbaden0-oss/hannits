import { describe, expect, it } from 'vitest'
import { habitHistory, isYesterdayOpen, pickDaily, weekStrip, type HistoryHabit } from './history'
import type { Weekday } from './dates'

const every: Weekday[] = [1, 2, 3, 4, 5, 6, 7]
const habit: HistoryHabit = { id: 'h', days: every, createdAt: '2026-11-10' }

describe('habitHistory: последние 7 дней привычки', () => {
  it('сделано, заморозка, пропуск, сегодня ещё не отмечено', () => {
    // 2026-11-18 — среда
    const marks = habitHistory(
      habit,
      [
        { habitId: 'h', date: '2026-11-12', status: 'done' },
        { habitId: 'h', date: '2026-11-13', status: 'mini' },
        { habitId: 'h', date: '2026-11-14', status: 'freeze' },
        { habitId: 'h', date: '2026-11-15', status: 'miss' },
        { habitId: 'other', date: '2026-11-16', status: 'done' },
      ],
      '2026-11-18',
    )
    expect(marks).toEqual(['done', 'done', 'freeze', 'miss', 'miss', 'miss', 'pending'])
  })

  it('дни до создания и не по плану', () => {
    const weekdaysOnly: HistoryHabit = { id: 'h', days: [1, 2, 3, 4, 5], createdAt: '2026-11-15' }
    // 2026-11-12 чт … 2026-11-18 ср; 15-е — вс, 16-е — пн
    const marks = habitHistory(weekdaysOnly, [], '2026-11-18')
    expect(marks).toEqual(['none', 'none', 'none', 'off', 'miss', 'miss', 'pending'])
  })

  it('сегодня отмечено — done, а не pending', () => {
    expect(habitHistory(habit, [{ habitId: 'h', date: '2026-11-18', status: 'done' }], '2026-11-18').at(-1)).toBe('done')
  })
})

describe('weekStrip: неделя с понедельника', () => {
  it('доля сделанного по дням, сегодня и будущее', () => {
    const habits: HistoryHabit[] = [habit, { id: 'g', days: every, createdAt: '2026-11-10' }]
    const days = weekStrip(
      habits,
      [
        { habitId: 'h', date: '2026-11-16', status: 'done' },
        { habitId: 'g', date: '2026-11-16', status: 'mini' },
        { habitId: 'h', date: '2026-11-17', status: 'done' },
        { habitId: 'g', date: '2026-11-17', status: 'miss' },
      ],
      '2026-11-18',
    )
    expect(days.map((d) => d.date)).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'])
    expect(days[0].ratio).toBe(1)
    expect(days[1].ratio).toBe(0.5)
    expect(days[2]).toMatchObject({ ratio: 0, isToday: true, future: false })
    expect(days[3].future).toBe(true)
  })

  it('день без плана — null', () => {
    expect(weekStrip([], [], '2026-11-18')[0].ratio).toBeNull()
  })
})

describe('pickDaily: совет дня', () => {
  it('каждый день — следующий элемент, по кругу; пусто — null', () => {
    const items = ['a', 'b', 'c']
    expect(pickDaily(items, '2026-01-01')).toBe('a')
    expect(pickDaily(items, '2026-01-02')).toBe('b')
    expect(pickDaily(items, '2026-01-04')).toBe('a')
    expect(pickDaily(items, '2025-12-31')).toBe('c')
    expect(pickDaily([], '2026-01-01')).toBeNull()
  })
})

describe('isYesterdayOpen: «Сделал вчера» (Z6)', () => {
  // 2026-11-18 — среда, вчера 2026-11-17 — вторник
  const base = { createdAt: '2026-11-10', days: every }

  it('вчера был день по плану, отметки нет — открыт', () => {
    expect(isYesterdayOpen(base, '2026-11-18', false)).toBe(true)
  })

  it('любая отметка за вчера закрывает день: miss, заморозка — тоже', () => {
    expect(isYesterdayOpen(base, '2026-11-18', true)).toBe(false)
  })

  it('вчера не было дня по плану — не предлагаем', () => {
    const monWedFri: Weekday[] = [1, 3, 5]
    // 2026-11-17 — вторник, в плане его нет
    expect(isYesterdayOpen({ ...base, days: monWedFri }, '2026-11-18', false)).toBe(false)
  })

  it('привычка создана вчера — предлагаем; создана сегодня — нет', () => {
    expect(isYesterdayOpen({ ...base, createdAt: '2026-11-17' }, '2026-11-18', false)).toBe(true)
    expect(isYesterdayOpen({ ...base, createdAt: '2026-11-18' }, '2026-11-18', false)).toBe(false)
  })

  it('дни архива не считаются: после возврата из архива сегодня — не предлагаем', () => {
    // Вернули сегодня (restoredAt = 2026-11-18), вчера привычка была в архиве
    expect(isYesterdayOpen({ ...base, restoredAt: '2026-11-18' }, '2026-11-18', false)).toBe(false)
    // Вернули вчера — вчера уже день по плану, отметки нет → предлагаем
    expect(isYesterdayOpen({ ...base, restoredAt: '2026-11-17' }, '2026-11-18', false)).toBe(true)
    // restoredAt раньше createdAt окно не расширяет (берём max)
    expect(isYesterdayOpen({ ...base, restoredAt: '2026-11-01' }, '2026-11-10', false)).toBe(false)
  })
})
