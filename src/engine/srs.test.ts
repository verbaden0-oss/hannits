import { describe, expect, it } from 'vitest'
import { dueCards, nextInterval, SRS_INTERVALS, scheduleCard } from './srs'

describe('интервальные повторения (PLAN §5)', () => {
  it('интервалы 1/3/7/14', () => {
    expect(SRS_INTERVALS).toEqual([1, 3, 7, 14])
  })

  it('успех переводит на следующий интервал', () => {
    expect(nextInterval(1, true)).toBe(3)
    expect(nextInterval(3, true)).toBe(7)
    expect(nextInterval(7, true)).toBe(14)
  })

  it('после 14 остаётся 14', () => {
    expect(nextInterval(14, true)).toBe(14)
  })

  it('неудача возвращает на 1 день', () => {
    expect(nextInterval(1, false)).toBe(1)
    expect(nextInterval(3, false)).toBe(1)
    expect(nextInterval(7, false)).toBe(1)
    expect(nextInterval(14, false)).toBe(1)
  })

  it('неизвестный интервал трактуется как 1 день', () => {
    expect(nextInterval(5, true)).toBe(1)
  })

  it('дата следующего показа', () => {
    expect(scheduleCard(1, true, '2026-11-16')).toEqual({ intervalDays: 3, dueDate: '2026-11-19' })
    expect(scheduleCard(14, true, '2026-11-16')).toEqual({ intervalDays: 14, dueDate: '2026-11-30' })
    expect(scheduleCard(7, false, '2026-11-16')).toEqual({ intervalDays: 1, dueDate: '2026-11-17' })
  })

  it('выборка карточек на сегодня: срок наступил или сегодня', () => {
    const cards = [
      { id: 'a', dueDate: '2026-11-15' },
      { id: 'b', dueDate: '2026-11-16' },
      { id: 'c', dueDate: '2026-11-17' },
    ]
    expect(dueCards(cards, '2026-11-16').map((c) => c.id)).toEqual(['a', 'b'])
    expect(dueCards([], '2026-11-16')).toEqual([])
  })
})
