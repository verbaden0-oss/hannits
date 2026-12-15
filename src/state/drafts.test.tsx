import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../content/ru'
import {
  COACH_DRAFT_KEY,
  JOURNAL_DRAFT_KEY,
  TASK_DRAFT_KEY,
  clearJournalDraft,
  clearTaskDraft,
  readJournalDraft,
  readTaskDraft,
  useDraftStore,
  writeJournalDraft,
  writeTaskDraft,
} from './drafts'
import { THEME_KEY, clearDeviceData } from './local'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  readonly [Symbol.toStringTag] = 'Storage'
  get length() {
    return this.values.size
  }
  clear() {
    this.values.clear()
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
}

let storage: MemoryStorage

beforeEach(() => {
  storage = new MemoryStorage()
  vi.stubGlobal('localStorage', storage)
  useDraftStore.getState().reload()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('хранилище черновиков (Дневник, Задачи, Наставник)', () => {
  it('не сохраняет пустую форму или нетронутую заготовку шаблона Дневника', () => {
    writeJournalDraft({
      date: '2026-12-15',
      time: '20:00',
      title: '   ',
      body: ru.journal.templates.day.prefill,
      mood: 4,
      energy: null,
      stress: null,
      tags: [ru.journal.templates.day.tag],
      tagDraft: '',
      template: 'day',
    })
    expect(storage.getItem(JOURNAL_DRAFT_KEY)).toBeNull()
    expect(readJournalDraft()).toBeNull()
  })

  it('сохраняет, читает и очищает черновик новой записи Дневника', () => {
    writeJournalDraft({
      date: '2026-12-15',
      time: '21:15',
      title: 'Вечерние мысли',
      body: 'Сегодня удалось вовремя остановиться.',
      mood: 4,
      energy: 3,
      stress: 2,
      tags: ['итоги дня', 'вечер'],
      tagDraft: '',
      template: 'day',
    })
    expect(readJournalDraft()).toMatchObject({
      title: 'Вечерние мысли',
      body: 'Сегодня удалось вовремя остановиться.',
      mood: 4,
      energy: 3,
      stress: 2,
    })

    clearJournalDraft()
    expect(readJournalDraft()).toBeNull()
  })

  it('сохраняет и очищает черновик новой задачи, игнорируя пустую форму с датой по умолчанию', () => {
    writeTaskDraft({
      title: '  ',
      note: '',
      date: '2026-12-15',
      time: '',
      remind: false,
      duration: '',
      priority: '1',
      repeat: 'none',
      goalId: 'goal-1',
      habitId: '',
      skillId: '',
      practiceKey: '',
    })
    expect(readTaskDraft()).toBeNull()

    writeTaskDraft({
      title: 'Записаться к врачу',
      note: 'Взять результаты анализов',
      date: '2026-12-16',
      time: '14:30',
      remind: true,
      duration: '30',
      priority: '2',
      repeat: 'none',
      goalId: '',
      habitId: '',
      skillId: '',
      practiceKey: '',
    })
    expect(readTaskDraft()).toMatchObject({
      title: 'Записаться к врачу',
      time: '14:30',
      priority: '2',
    })

    clearTaskDraft()
    expect(readTaskDraft()).toBeNull()
  })

  it('синхронизирует черновик сообщения Наставнику и стирает все черновики при очистке устройства', () => {
    storage.setItem(THEME_KEY, 'dark')
    useDraftStore.getState().setCoachDraft('Хочу разобрать вечернюю тревогу')
    expect(storage.getItem(COACH_DRAFT_KEY)).toBe('Хочу разобрать вечернюю тревогу')

    useDraftStore.getState().clearCoachDraftIfMatches('Другой текст')
    expect(useDraftStore.getState().coachDraft).toBe('Хочу разобрать вечернюю тревогу')

    useDraftStore.getState().clearCoachDraftIfMatches('Хочу разобрать вечернюю тревогу')
    expect(useDraftStore.getState().coachDraft).toBe('')
    expect(storage.getItem(COACH_DRAFT_KEY)).toBeNull()

    useDraftStore.getState().setCoachDraft('Неотправленное сообщение')
    writeJournalDraft({
      date: '2026-12-15',
      time: '22:00',
      title: '',
      body: 'Личный черновик',
      mood: null,
      energy: null,
      stress: null,
      tags: [],
      tagDraft: '',
      template: null,
    })
    writeTaskDraft({
      title: 'Личная задача',
      note: '',
      date: '2026-12-15',
      time: '',
      remind: false,
      duration: '',
      priority: '1',
      repeat: 'none',
      goalId: '',
      habitId: '',
      skillId: '',
      practiceKey: '',
    })

    clearDeviceData()
    useDraftStore.getState().reload()

    expect(useDraftStore.getState().coachDraft).toBe('')
    expect(readJournalDraft()).toBeNull()
    expect(readTaskDraft()).toBeNull()
    expect(storage.getItem(TASK_DRAFT_KEY)).toBeNull()
    expect(storage.getItem(THEME_KEY)).toBe('dark')
  })
})
