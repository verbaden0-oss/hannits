import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionPerformed } from '@capacitor/local-notifications'
import type { Checkin, Habit, Task } from '../db/types'

const {
  isNativeMock,
  setBadgeMock,
  setPrivacyBlurMock,
  setAppearanceMock,
  consumePendingRouteMock,
  addShortcutListenerMock,
  scheduleMock,
  registerActionTypesMock,
} = vi.hoisted(() => ({
  isNativeMock: vi.fn(() => true),
  setBadgeMock: vi.fn(async () => undefined),
  setPrivacyBlurMock: vi.fn(async () => undefined),
  setAppearanceMock: vi.fn(async () => undefined),
  consumePendingRouteMock: vi.fn(async () => ({ route: null as string | null })),
  addShortcutListenerMock: vi.fn(async () => ({ remove: vi.fn(async () => undefined) })),
  scheduleMock: vi.fn(async () => undefined),
  registerActionTypesMock: vi.fn(async () => undefined),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: isNativeMock },
  registerPlugin: () => ({
    setBadge: setBadgeMock,
    setPrivacyBlur: setPrivacyBlurMock,
    setAppearance: setAppearanceMock,
    consumePendingRoute: consumePendingRouteMock,
    addListener: addShortcutListenerMock,
  }),
}))

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    getPending: vi.fn(async () => ({ notifications: [] })),
    cancel: vi.fn(async () => undefined),
    schedule: scheduleMock,
    registerActionTypes: registerActionTypesMock,
    addListener: vi.fn(async () => ({ remove: vi.fn(async () => undefined) })),
  },
  Weekday: { Sunday: 1, Monday: 2, Tuesday: 3, Wednesday: 4, Thursday: 5, Friday: 6, Saturday: 7 },
}))

import { today } from '../engine/dates'
import { applyBadge, countOpenTodayHabits } from './badge'
import { useHabitStore } from './habits'
import { sanitizeNativeRoute } from './nativeIos'
import { handleNativeNotificationAction } from './nativeReminders'
import { useTaskStore } from './tasks'

const makeHabit = (id: string): Habit => ({
  id,
  catalogId: null,
  title: 'Зарядка',
  icon: 'Flame',
  color: 'coral',
  mini: '2 минуты',
  full: '5 минут',
  progression: ['2 минуты', '5 минут'],
  level: 0,
  anchor: null,
  identity: null,
  place: null,
  fallback: null,
  allowance: null,
  days: [1, 2, 3, 4, 5, 6, 7],
  time: '09:00',
  createdAt: '2026-01-01',
  archived: false,
  contractSigned: null,
  levelChangedAt: null,
})

const makeTask = (id: string, status: Task['status']): Task => ({
  id,
  title: 'Отправить отчёт',
  note: null,
  date: today(),
  time: '12:00',
  durationMin: null,
  priority: 2,
  goalId: null,
  habitId: null,
  skillId: null,
  practiceKey: null,
  repeat: 'none',
  seriesId: null,
  remind: false,
  sortOrder: 0,
  status,
  createdAt: '2026-01-01',
  completedAt: status === 'done' ? '2026-01-01T10:00:00.000Z' : null,
})

const makeAction = (
  actionId: string,
  notification: Partial<ActionPerformed['notification']> & { id: number; title: string; body: string },
): ActionPerformed => ({ actionId, notification })

describe('nativeIos & app badge', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
    isNativeMock.mockReturnValue(true)
    setBadgeMock.mockClear()
    scheduleMock.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sanitizes native quick-action routes against an allowlist', () => {
    expect(sanitizeNativeRoute('/sos')).toBe('/sos')
    expect(sanitizeNativeRoute('/chat')).toBe('/chat')
    expect(sanitizeNativeRoute('/plan?task=abc_123')).toBe('/plan?task=abc_123')
    expect(sanitizeNativeRoute('https://evil.test')).toBeNull()
    expect(sanitizeNativeRoute('/unknown')).toBeNull()
  })

  it('counts open today habits and sends badge count to StrideNative on iOS', () => {
    const date = today()
    const habits = [makeHabit('h1'), makeHabit('h2')]
    const checkins: Checkin[] = [{ id: 'c1', habitId: 'h1', date, status: 'done' }]
    const count = countOpenTodayHabits(habits, checkins, date)
    expect(count).toBe(1)

    applyBadge(count)
    expect(setBadgeMock).toHaveBeenCalledWith({ count: 1 })
  })

  it('marks an open habit done from lock-screen notification without unchecking an already done one', async () => {
    const date = today()
    const mark = vi.fn(async () => {
      useHabitStore.setState({
        checkins: [{ id: 'c1', habitId: 'h1', date, status: 'done' }],
      })
    })
    const prev = useHabitStore.getState()
    useHabitStore.setState({ habits: [makeHabit('h1')], checkins: [], mark })
    const navigate = vi.fn()

    try {
      const event = makeAction('done', {
        id: 100001,
        title: 'Пора: Зарядка',
        body: '2 минуты',
        extra: { kind: 'habit', id: 'h1', route: '/today' },
      })

      await handleNativeNotificationAction(event, navigate)
      expect(mark).toHaveBeenCalledWith('h1', 'done', date)
      expect(setBadgeMock).toHaveBeenCalledWith({ count: 0 })
      expect(navigate).not.toHaveBeenCalled()

      // Повторное нажатие на уже выполненную привычку не снимает отметку.
      await handleNativeNotificationAction(event, navigate)
      expect(mark).toHaveBeenCalledTimes(1)
    } finally {
      useHabitStore.setState(prev)
    }
  })

  it('marks an open task done, snoozes for 30 min, and navigates on tap', async () => {
    const toggleTask = vi.fn(async () => undefined)
    const prevTasks = useTaskStore.getState()
    useTaskStore.setState({ tasks: [makeTask('t1', 'open')], toggle: toggleTask })
    const navigate = vi.fn()

    try {
      await handleNativeNotificationAction(
        makeAction('done', {
          id: 100002,
          title: 'Задача',
          body: 'Отправить отчёт',
          extra: { kind: 'task', id: 't1', route: '/plan?task=t1' },
        }),
        navigate,
      )
      expect(toggleTask).toHaveBeenCalledWith('t1')

      const now = 1_700_000_000_000
      await handleNativeNotificationAction(
        makeAction('snooze30', {
          id: 100002,
          title: 'Задача',
          body: 'Отправить отчёт',
          actionTypeId: 'STRIDE_TASK',
          extra: { kind: 'task', id: 't1', route: '/plan?task=t1' },
        }),
        navigate,
        now,
      )
      expect(scheduleMock).toHaveBeenCalledWith(
        expect.objectContaining({
          notifications: [
            expect.objectContaining({
              title: 'Задача',
              schedule: { at: new Date(now + 30 * 60_000), allowWhileIdle: true },
            }),
          ],
        }),
      )

      await handleNativeNotificationAction(
        makeAction('tap', {
          id: 99500,
          title: 'Наставник ответил',
          body: 'Готово',
          extra: { kind: 'coach', route: '/chat' },
        }),
        navigate,
      )
      expect(navigate).toHaveBeenCalledWith('/chat')
    } finally {
      useTaskStore.setState(prevTasks)
    }
  })
})
