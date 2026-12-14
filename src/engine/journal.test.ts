import { describe, expect, it } from 'vitest'
import type { JournalEntry } from '../db/journal'
import {
  MAX_JOURNAL_TAGS,
  journalDayContext,
  addJournalTag,
  filterJournal,
  groupJournalByDay,
  journalAverage,
  journalMoodTrend,
  journalPreview,
  journalStreak,
  journalTags,
  toggleJournalTag,
} from './journal'

const TODAY = '2026-12-13'

function entry(patch: Partial<JournalEntry>): JournalEntry {
  return {
    id: 'id', date: TODAY, time: '10:00', title: '', body: 'текст',
    mood: null, energy: null, stress: null, tags: [], syncedAt: null, ...patch,
  }
}

describe('теги дневника', () => {
  it('чистит, не повторяет и не выходит за предел', () => {
    expect(addJournalTag([], ' #работа, ')).toEqual(['работа'])
    expect(addJournalTag(['работа'], 'работа')).toEqual(['работа'])
    expect(addJournalTag(['работа'], ' # ')).toEqual(['работа'])
    const full = Array.from({ length: MAX_JOURNAL_TAGS }, (_, i) => `т${i}`)
    expect(addJournalTag(full, 'ещё')).toEqual(full)
    expect(toggleJournalTag(['а', 'б'], 'а')).toEqual(['б'])
  })

  it('ставит частые теги первыми', () => {
    expect(journalTags([entry({ tags: ['редкий', 'частый'] }), entry({ tags: ['частый'] })])).toEqual(['частый', 'редкий'])
  })
})

describe('поиск и группы', () => {
  it('ищет без учёта регистра в заголовке, тексте и тегах', () => {
    const list = [entry({ id: 'a', title: 'Прогулка' }), entry({ id: 'b', body: 'Спал плохо' }), entry({ id: 'c', tags: ['сон'] })]
    expect(filterJournal(list, 'ПРОГУЛ', null).map((e) => e.id)).toEqual(['a'])
    expect(filterJournal(list, 'сон', null).map((e) => e.id)).toEqual(['c'])
    expect(filterJournal(list, '', 'сон').map((e) => e.id)).toEqual(['c'])
  })

  it('раскладывает по дням, новые сверху', () => {
    const groups = groupJournalByDay([
      entry({ id: 'old', date: '2026-12-11' }),
      entry({ id: 'morning', time: '08:00' }),
      entry({ id: 'evening', time: '21:00' }),
    ])
    expect(groups.map((g) => [g.date, g.items.map((e) => e.id)])).toEqual([
      [TODAY, ['evening', 'morning']],
      ['2026-12-11', ['old']],
    ])
  })
})

describe('серия и настроение', () => {
  it('не обрывает серию, пока сегодня ещё не писал', () => {
    const past = [entry({ date: '2026-12-12' }), entry({ date: '2026-12-11' })]
    expect(journalStreak(past, TODAY)).toBe(2)
    expect(journalStreak([...past, entry({})], TODAY)).toBe(3)
    expect(journalStreak([entry({ date: '2026-12-10' })], TODAY)).toBe(0)
  })

  it('усредняет настроение по дням за две недели', () => {
    const trend = journalMoodTrend([entry({ mood: 5 }), entry({ mood: 2 }), entry({ date: '2026-11-29', mood: 1 })], TODAY)
    expect(trend).toHaveLength(14)
    expect(trend[0]).toEqual({ date: '2026-11-30', average: null })
    expect(trend[13]).toEqual({ date: TODAY, average: 3.5 })
  })

  it('не берёт в среднее старые записи и пропуски', () => {
    const list = [entry({ energy: 4 }), entry({}), entry({ date: '2026-11-29', energy: 1 })]
    expect(journalAverage(list, 'energy', TODAY)).toBe(4)
    expect(journalAverage(list, 'stress', TODAY)).toBeNull()
  })
})

describe('заголовок карточки', () => {
  it('берёт первую строку, остальное показывает ниже', () => {
    expect(journalPreview(entry({ body: 'Первая\nВторая' }))).toEqual({ heading: 'Первая', rest: 'Вторая' })
    expect(journalPreview(entry({ title: 'Свой', body: 'Текст' }))).toEqual({ heading: 'Свой', rest: 'Текст' })
  })

  it('не теряет конец длинной первой строки', () => {
    const body = 'слово '.repeat(40).trim()
    expect(journalPreview(entry({ body })).rest).toBe(body)
  })
})

it('counts completion on the local day, falling back only for missing or invalid times', () => {
  const task = { date: '2026-11-18', completedAt: '2026-11-17T10:00:00', status: 'done' } as Parameters<typeof journalDayContext>[1][number]
  expect(journalDayContext([], [task], '2026-11-17').doneToday).toBe(1)
  expect(journalDayContext([], [task], '2026-11-18').doneToday).toBe(0)
  expect(journalDayContext([], [{ ...task, completedAt: 'invalid' }], '2026-11-18').doneToday).toBe(1)
})
