import { describe, expect, it } from 'vitest'
import { addDays, diffDays, eachDay, isValidDate, startOfWeek, today, weekday, weekKey } from './dates'

describe('dates', () => {
  it('валидные и невалидные даты', () => {
    expect(isValidDate('2026-01-31')).toBe(true)
    expect(isValidDate('2026-02-29')).toBe(false)
    expect(isValidDate('2024-02-29')).toBe(true)
    expect(isValidDate('2026-13-01')).toBe(false)
    expect(isValidDate('2026-00-10')).toBe(false)
    expect(isValidDate('26-01-01')).toBe(false)
  })

  it('сдвиг на дни через границы месяца и года', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2026-06-15', 0)).toBe('2026-06-15')
  })

  it('разница дней', () => {
    expect(diffDays('2026-01-01', '2026-01-10')).toBe(9)
    expect(diffDays('2026-01-10', '2026-01-01')).toBe(-9)
    expect(diffDays('2026-01-01', '2026-01-01')).toBe(0)
    // через переход на летнее время — без сдвига
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2)
  })

  it('день недели: неделя начинается с понедельника', () => {
    expect(weekday('2026-11-16')).toBe(1) // понедельник
    expect(weekday('2026-11-17')).toBe(2)
    expect(weekday('2026-11-22')).toBe(7) // воскресенье
    expect(weekday('2026-11-23')).toBe(1)
  })

  it('начало недели — понедельник, в т.ч. у воскресенья', () => {
    expect(startOfWeek('2026-11-16')).toBe('2026-11-16')
    expect(startOfWeek('2026-11-19')).toBe('2026-11-16')
    expect(startOfWeek('2026-11-22')).toBe('2026-11-16')
    expect(weekKey('2026-11-16')).toBe('2026-11-16')
  })

  it('перечисление дней', () => {
    expect(eachDay('2026-01-31', '2026-02-02')).toEqual(['2026-01-31', '2026-02-01', '2026-02-02'])
    expect(eachDay('2026-02-03', '2026-02-01')).toEqual([])
  })

  it('today — локальная дата валидного формата', () => {
    const t = today()
    expect(isValidDate(t)).toBe(true)
    expect(t).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
