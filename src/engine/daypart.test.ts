import { describe, expect, it } from 'vitest'
import { daypartOf } from './daypart'

describe('daypartOf: время суток для фона', () => {
  it('границы утра, дня, вечера и ночи', () => {
    expect(daypartOf(4)).toBe('night')
    expect(daypartOf(5)).toBe('morning')
    expect(daypartOf(11)).toBe('morning')
    expect(daypartOf(12)).toBe('day')
    expect(daypartOf(17)).toBe('day')
    expect(daypartOf(18)).toBe('evening')
    expect(daypartOf(22)).toBe('evening')
    expect(daypartOf(23)).toBe('night')
    expect(daypartOf(0)).toBe('night')
  })
})
