import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ru } from '../../content/ru'
import { HeatMap, heatSelection, type HeatDay } from './HeatMap'

const days: HeatDay[] = [
  { date: '2024-02-28', value: 0 },
  { date: '2024-02-29', value: null },
  { date: '2024-03-01', value: 2 / 3 },
  { date: '2024-03-02', value: null, future: true },
]

describe('HeatMap', () => {
  it('steps across three consecutive days in both directions, including a day without plans', () => {
    const last = heatSelection(days)
    expect(last.selectedDay).toBe(days[2])
    expect(last.next).toBeUndefined()
    expect(last.status).toBe(ru.progress.heatSelected('1 марта', '67%'))
    const middle = heatSelection(days, last.previous)
    expect(middle.selectedDay).toBe(days[1])
    expect(middle.status).toBe(ru.progress.heatSelectedNone('29 февраля'))
    const first = heatSelection(days, middle.previous)
    expect(first.previous).toBeUndefined()
    expect(first.status).toBe(ru.progress.heatSelected('28 февраля', '0%'))
    expect(heatSelection(days, first.next)).toEqual(middle)
    expect(heatSelection(days, middle.next)).toEqual(last)
  })

  it('reports a date outside the new period and restores it with fresh data on return', () => {
    const date = days[0].date
    const short = heatSelection(days.slice(1), date)
    expect(short.selectedDay).toBeUndefined()
    expect(short.status).toBe(ru.progress.heatOutside('28 февраля'))
    expect(short.previous).toBeUndefined()
    expect(short.next).toBeUndefined()
    expect(heatSelection([{ date, value: 1 }, ...days.slice(1)], date).status).toBe(ru.progress.heatSelected('28 февраля', '100%'))
  })

  it('keeps cleared, empty and future days unselected', () => {
    for (const selection of [heatSelection(days, ''), heatSelection([]), heatSelection(days.slice(3)), heatSelection(days, days[3].date)]) {
      expect(selection.selectedDay).toBeUndefined()
      expect(selection.previous).toBeUndefined()
      expect(selection.next).toBeUndefined()
    }
  })

  it('matches the field, highlight and live result to the last non-future day', () => {
    const html = renderToStaticMarkup(<HeatMap days={days} label={ru.progress.heatTitle} />)
    expect(html).toContain('min="2024-02-28"')
    expect(html).toContain('max="2024-03-01"')
    expect(html).toContain('value="2024-03-01"')
    expect(html.match(/ring-2 ring-label/g)).toHaveLength(1)
    expect(html).toMatch(/data-day="2024-03-01"[^>]*ring-2 ring-label/)
    expect(html).toContain(ru.progress.heatSelected('1 марта', '67%'))
    expect(html).toContain('role="status"')
    const buttons = html.match(/<button\b[^>]*>/g) ?? []
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toContain('aria-label="Предыдущий день"')
    expect(buttons[0]).not.toContain('disabled=""')
    expect(buttons[1]).toContain('aria-label="Следующий день"')
    expect(buttons[1]).toContain('disabled=""')
  })
})
