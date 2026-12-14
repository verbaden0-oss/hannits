import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ru } from '../../content/ru'
import type { JournalEntry } from '../../state/journal'
import { JournalEntryCard } from './JournalEntryCard'
import { JournalTrend } from './JournalTrend'
import { MoodPicker } from './MoodPicker'

const entry: JournalEntry = {
  id: 'synthetic-entry', date: '2026-12-01', time: '09:15', title: 'Прогулка', body: 'Вышел пройтись.',
  mood: 4, energy: 3, stress: null, tags: ['идеи'], syncedAt: 1,
}

describe('journal moods', () => {
  it('names every face and marks the picked one', () => {
    const html = renderToStaticMarkup(<MoodPicker captions value={4} onPick={() => undefined} />)
    for (const word of ru.journal.moodWords) {
      expect(html).toContain(`aria-label="${word}"`)
      expect(html).toContain(`>${word}<`)
    }
    expect(html.match(/data-mood=/g)).toHaveLength(5)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  })

  it('keeps the mood word and all actions on the entry card', () => {
    const noop = () => undefined
    const html = renderToStaticMarkup(<JournalEntryCard entry={entry} onTag={noop} onDiscuss={noop} onEdit={noop} onRemove={noop} />)
    expect(html).toContain(`aria-label="${ru.journal.moodWords[3]}"`)
    expect(html).toContain('data-mood="4"')
    expect(html).toContain(ru.journal.discuss)
    expect(html).toContain(`aria-label="${ru.journal.edit}"`)
    expect(html).toContain(`aria-label="${ru.journal.remove}"`)
  })

  it('describes days with and without a mood on the trend', () => {
    const days = [{ date: '2026-12-01', average: 4 }, { date: '2026-12-02', average: null }]
    const html = renderToStaticMarkup(
      <JournalTrend days={days} averages={{ mood: 4, energy: null, stress: null }} dayLabel={(date) => date} />,
    )
    expect(html).toContain(ru.journal.trendAria('2026-12-01', 4))
    expect(html).toContain(ru.journal.trendAria('2026-12-02', null))
  })
})
