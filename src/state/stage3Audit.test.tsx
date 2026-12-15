import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/schema'
import { addDays, today } from '../engine/dates'
import { habitHistory, isYesterdayOpen } from '../engine/history'
import { computeLevelSuggestion, computeRuns } from '../engine/levels'
import { computeStreak } from '../engine/streak'
import { TEXT_SCALE_KEY, useDeviceStore } from './device'
import { useHabitStore } from './habits'

const memoryStorage = new Map<string, string>()

function installLocalStorage() {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memoryStorage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memoryStorage.set(key, value)
      },
      removeItem: (key: string) => {
        memoryStorage.delete(key)
      },
      clear: () => {
        memoryStorage.clear()
      },
    },
  })
}

describe('Этап 3 аудита — логика уровней, пауз, заморозки и масштаба текста', () => {
  beforeEach(async () => {
    installLocalStorage()
    memoryStorage.clear()
    await db.delete()
    await db.open()
    useHabitStore.setState({ loaded: false, habits: [], checkins: [], streaks: {}, proposals: {} })
    useDeviceStore.setState({ textScale: 100 })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('P1-8: новая привычка с level > 0 не получает предложение понизить уровень в первый день', async () => {
    const now = today()
    const runs = computeRuns([1, 2, 3, 4, 5, 6, 7], [], [], now, null, now)
    expect(runs).toEqual({ doneRun: 0, missRun: 0 })
    expect(computeLevelSuggestion(runs, 3, 2)).toBeNull()

    const id = await useHabitStore.getState().addCustom({
      title: 'Бег по утрам',
      mini: '5 минут',
      full: '30 минут',
      days: [1, 2, 3, 4, 5, 6, 7],
      color: 'blue',
      icon: 'footprints',
      level: 2,
      progression: ['5 мин', '15 мин', '30 мин'],
    })

    await useHabitStore.getState().load()
    expect(useHabitStore.getState().proposals[id]).toBeUndefined()
  })

  it('P1-8: дни в архиве (pausedPeriods) не сжигают заморозку и не обнуляют серию', () => {
    const start = '2026-12-01'
    const checkins = [
      { date: '2026-12-01', status: 'done' as const },
      { date: '2026-12-02', status: 'done' as const },
      { date: '2026-12-03', status: 'done' as const },
    ]
    const pausedPeriods = [{ from: '2026-12-04', to: '2026-12-10' }]
    const streak = computeStreak([1, 2, 3, 4, 5, 6, 7], checkins, '2026-12-11', start, { pausedPeriods })

    expect(streak.current).toBe(3)
    expect(streak.paused).toBe(false)
    expect(streak.freezeDates).toEqual([])
    expect(streak.freezeAvailable).toBe(true)

    const marks = habitHistory(
      { id: 'h1', days: [1, 2, 3, 4, 5, 6, 7], createdAt: start, pausedPeriods },
      checkins.map((c) => ({ habitId: 'h1', ...c })),
      '2026-12-11',
      7,
    )
    expect(marks.slice(0, 6)).toEqual(['off', 'off', 'off', 'off', 'off', 'off'])
    expect(marks[6]).toBe('pending')
  })

  it('P1-8: смена расписания на ежедневное не засчитывает прошлые дни как пропуски', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00'))

    const id = await useHabitStore.getState().addCustom({
      title: 'Английский',
      mini: '5 слов',
      full: '20 минут',
      days: [1],
      color: 'purple',
      icon: 'book-open',
    })
    await db.habits.update(id, { createdAt: '2026-12-07' })
    await db.checkins.put({ id: `${id}:2026-12-07`, habitId: id, date: '2026-12-07', status: 'done' })
    await db.checkins.put({ id: `${id}:2026-12-14`, habitId: id, date: '2026-12-14', status: 'done' })
    await useHabitStore.getState().load()

    await useHabitStore.getState().update(id, { days: [1, 2, 3, 4, 5, 6, 7] })
    const updated = useHabitStore.getState().habits.find((h) => h.id === id)
    expect(updated?.scheduleChangedAt).toBe('2026-12-15')

    const streak = useHabitStore.getState().streaks[id]
    expect(streak?.current).toBe(2)
    expect(streak?.freezeDates).toEqual([])
    expect(streak?.freezeAvailable).toBe(true)
  })

  it('P1-8: автозаморозка вчера оставляет «Отметить за вчера» открытым и возвращает заморозку', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T10:00:00'))
    const now = today()
    const yesterday = addDays(now, -1)
    const twoDaysAgo = addDays(now, -2)

    expect(isYesterdayOpen({ createdAt: twoDaysAgo, days: [1, 2, 3, 4, 5, 6, 7] }, now, 'freeze')).toBe(true)
    expect(isYesterdayOpen({ createdAt: twoDaysAgo, days: [1, 2, 3, 4, 5, 6, 7] }, now, 'done')).toBe(false)
    expect(isYesterdayOpen({ createdAt: twoDaysAgo, days: [1, 2, 3, 4, 5, 6, 7] }, now, 'miss')).toBe(false)

    const id = await useHabitStore.getState().addCustom({
      title: 'Вода',
      mini: 'Стакан',
      full: 'Стакан утром',
      days: [1, 2, 3, 4, 5, 6, 7],
      color: 'blue',
      icon: 'droplets',
    })
    await db.habits.update(id, { createdAt: twoDaysAgo })
    await db.checkins.put({ id: `${id}:${twoDaysAgo}`, habitId: id, date: twoDaysAgo, status: 'done' })
    await useHabitStore.getState().load()

    // Движок автоматически заморозил вчерашний день
    expect(useHabitStore.getState().streaks[id]?.freezeAvailable).toBe(false)

    // Пользователь отмечает вчера — заморозка возвращается
    await useHabitStore.getState().markYesterday(id)
    expect(useHabitStore.getState().streaks[id]?.freezeAvailable).toBe(true)
    expect(useHabitStore.getState().streaks[id]?.current).toBe(2)
    const yesterdayRow = await db.checkins.where('[habitId+date]').equals([id, yesterday]).first()
    expect(yesterdayRow?.status).toBe('done')
  })

  it('P2-5: настройка масштаба текста сохраняется и сбрасывается в localStorage', () => {
    useDeviceStore.getState().setTextScale(130)
    expect(useDeviceStore.getState().textScale).toBe(130)
    expect(localStorage.getItem(TEXT_SCALE_KEY)).toBe('130')

    useDeviceStore.getState().setTextScale(100)
    expect(useDeviceStore.getState().textScale).toBe(100)
    expect(localStorage.getItem(TEXT_SCALE_KEY)).toBeNull()
  })
})
