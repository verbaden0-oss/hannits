import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ru } from '../../content/ru'
import { addDays, today } from '../../engine/dates'
import { useJournal, type JournalEntry } from '../../state/journal'
import { JournalScreen } from './index'
import { JournalEntryCard } from './JournalEntryCard'
import { JournalQuickEntry } from './JournalQuickEntry'
import { JournalTrend } from './JournalTrend'
import { MoodPicker } from './MoodPicker'

vi.mock('../../state/journal', () => ({ useJournal: vi.fn(), useJournalStore: vi.fn() }))
vi.mock('../shell/ChatButton', () => ({ ChatButton: () => null }))
vi.mock('../shell/ProfileButton', () => ({ ProfileButton: () => null }))
// Шторки открываются в портале document.body, их взаимодействия проверяет UI-сценарий.
vi.mock('../../design/components/Sheet', () => ({ Sheet: () => null }))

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
    expect(html).toContain('lucide-check')
    expect(html).not.toMatch(/truncate|line-clamp/)
    expect(html.match(/class="touch /g)).toHaveLength(5)
    expect(html.match(/aria-label="[^"]+"/g)).toEqual(ru.journal.moodWords.map((word) => `aria-label="${word}"`))
  })

  it('keeps all five compact buttons named in the composer without duplicating captions', () => {
    const html = renderToStaticMarkup(<MoodPicker value={null} onPick={() => undefined} />)
    for (const word of ru.journal.moodWords) {
      expect(html).toContain(`aria-label="${word}"`)
      expect(html).not.toContain(`>${word}<`)
    }
    expect(html).not.toContain('lucide-check')
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(5)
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

describe('journal quick entry and history', () => {
  function renderJournal(entries: JournalEntry[], loading = false, failed = false) {
    vi.mocked(useJournal).mockReturnValue({ entries, loading, failed })
    return renderToStaticMarkup(<MemoryRouter><JournalScreen /></MemoryRouter>)
  }

  it('offers a thought and a blank entry without filters or duplicate prompts in an empty journal', () => {
    const html = renderJournal([])
    expect(html).toContain(ru.journal.emptyTitle)
    expect(html).toContain(`aria-label="${ru.journal.newEntry}"`)
    expect(html).toContain(ru.journal.writeThought)
    expect(html).toContain(ru.journal.otherTemplates)
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain(ru.journal.templates.day.meta)
    expect(html).not.toContain(`aria-label="${ru.common.search}"`)
    expect(html).not.toContain(ru.journal.nothingFound)
    expect(html).not.toContain(ru.journal.trendTitle)
  })

  it('distinguishes loading and a failed load from an empty journal', () => {
    const loading = renderJournal([], true)
    expect(loading).toContain(ru.journal.loading)
    expect(loading).not.toContain(ru.journal.emptyTitle)
    const failed = renderJournal([], false, true)
    expect(failed).toContain(ru.journal.loadError)
    expect(failed).toContain(ru.common.retry)
    expect(failed).not.toContain(ru.journal.emptyTitle)
  })

  it('shows each other template once with its complete description', () => {
    const html = renderToStaticMarkup(<JournalQuickEntry expanded onToggle={() => undefined} onTemplate={() => undefined} />)
    expect(html).toContain('aria-expanded="true"')
    expect(html).not.toMatch(/truncate|line-clamp/)
    expect(html.match(/<button /g)).toHaveLength(5)
    for (const key of ['day', 'thanks', 'trigger'] as const) {
      const { title, meta } = ru.journal.templates[key]
      expect(html).toContain(`aria-label="${title}. ${meta}"`)
      expect(html).toContain(`>${meta}<`)
    }
  })

  it('puts search and tags within reach and shows history before the two-week summary', () => {
    const date = today()
    const html = renderJournal([
      { ...entry, date },
      { ...entry, date: addDays(date, -1), id: 'older', title: 'Встреча' },
    ])
    expect(html).toContain(ru.journal.subtitle(2, 2))
    expect(html).toContain(`aria-label="${ru.common.search}"`)
    expect(html).toContain(ru.journal.tag(entry.tags[0]))
    expect(html).toContain(ru.journal.writeThought)
    expect(html).toContain(entry.title)
    expect(html.indexOf(ru.journal.writeThought)).toBeLessThan(html.indexOf(entry.title))
    expect(html.indexOf(entry.title)).toBeLessThan(html.indexOf(ru.journal.yesterday))
    expect(html.indexOf(ru.journal.yesterday)).toBeLessThan(html.indexOf(ru.journal.trendTitle))
  })
})
