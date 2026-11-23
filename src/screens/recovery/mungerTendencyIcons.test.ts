import { describe, expect, it } from 'vitest'
import { MUNGER_TENDENCIES } from '../../engine/coach/munger-tendencies'
import { MUNGER_TENDENCY_ICONS } from './mungerTendencyIcons'

describe('иконки тенденций Мангера', () => {
  it('имеет отдельную тематическую иконку для каждой из 25 тенденций', () => {
    const icons = MUNGER_TENDENCIES.map((id) => MUNGER_TENDENCY_ICONS[id])
    expect(icons).toHaveLength(25)
    expect(new Set(icons).size).toBe(25)
  })
})
