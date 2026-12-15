import 'fake-indexeddb/auto'
import type { ActionPerformed } from '@capacitor/local-notifications'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/schema'
import { addDays, localDateTime, today } from '../engine/dates'
import { PRIVACY_BLUR_KEY, useDeviceStore } from './device'
import { useHabitStore } from './habits'
import {
  consumePendingNativeRoute,
  openNativeAppSettings,
  peekPendingNativeRoute,
  resetNativeIosForTests,
  sanitizeNativeRoute,
} from './nativeIos'
import {
  ACTION_TYPE_HABIT,
  ACTION_TYPE_HABIT_COUNTER,
  handleNativeNotificationAction,
  reminderActionDate,
  resolveReminderScheduledDate,
  toNotification,
} from './nativeReminders'

const nativeMocks = vi.hoisted(() => ({
  isNative: false,
  consumePendingRoute: vi.fn<() => Promise<{ route: string | null }>>(),
  setPrivacyBlur: vi.fn<(opts: { enabled: boolean }) => Promise<void>>(),
  openAppSettings: vi.fn<() => Promise<{ opened?: boolean }>>(),
  setBadge: vi.fn<(opts: { count: number }) => Promise<void>>(),
  scheduleLocal: vi.fn<(opts: { notifications: Array<{ badge?: number; extra?: Record<string, unknown> }> }) => Promise<void>>(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => nativeMocks.isNative,
  },
  registerPlugin: () => ({
    consumePendingRoute: nativeMocks.consumePendingRoute,
    setPrivacyBlur: nativeMocks.setPrivacyBlur,
    openAppSettings: nativeMocks.openAppSettings,
    setBadge: nativeMocks.setBadge,
    setAppearance: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
  }),
}))

vi.mock('@capacitor/local-notifications', () => ({
  Weekday: {
    Sunday: 1,
    Monday: 2,
    Tuesday: 3,
    Wednesday: 4,
    Thursday: 5,
    Friday: 6,
    Saturday: 7,
  },
  LocalNotifications: {
    schedule: nativeMocks.scheduleLocal,
    checkPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
    requestPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
    registerActionTypes: vi.fn().mockResolvedValue(undefined),
    getPending: vi.fn().mockResolvedValue({ notifications: [] }),
    cancel: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
  },
}))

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

beforeEach(async () => {
  vi.stubGlobal('localStorage', new MemoryStorage())
  vi.stubGlobal('window', globalThis)
  nativeMocks.isNative = true
  nativeMocks.consumePendingRoute.mockReset().mockResolvedValue({ route: null })
  nativeMocks.setPrivacyBlur.mockReset().mockResolvedValue(undefined)
  nativeMocks.openAppSettings.mockReset().mockResolvedValue({ opened: true })
  nativeMocks.setBadge.mockReset().mockResolvedValue(undefined)
  nativeMocks.scheduleLocal.mockReset().mockResolvedValue(undefined)
  resetNativeIosForTests()
  await db.delete()
  await db.open()
  useHabitStore.setState({ loaded: false, habits: [], checkins: [], streaks: {}, proposals: {} })
  useDeviceStore.setState({ privacyBlur: true })
})

afterEach(() => {
  nativeMocks.isNative = false
  resetNativeIosForTests()
  vi.unstubAllGlobals()
})

describe('Этап 2 аудита: нативные маршруты ярлыков iOS и настройки', () => {
  it('разрешает безопасный маршрут /journal?new=1 и отбрасывает небезопасные ссылки', () => {
    expect(sanitizeNativeRoute('/journal?new=1')).toBe('/journal?new=1')
    expect(sanitizeNativeRoute('/journal?new=evening')).toBe('/journal?new=evening')
    expect(sanitizeNativeRoute('/sos')).toBe('/sos')
    expect(sanitizeNativeRoute('/plan?task=abc_12')).toBe('/plan?task=abc_12')
    expect(sanitizeNativeRoute('/journal?new=script')).toBeNull()
    expect(sanitizeNativeRoute('https://example.com/sos')).toBeNull()
  })

  it('буферизует маршрут ярлыка при раннем peekPendingNativeRoute и отдаёт его роутеру один раз', async () => {
    nativeMocks.consumePendingRoute.mockResolvedValueOnce({ route: '/journal?new=1' })

    const peeked = await peekPendingNativeRoute()
    expect(peeked).toBe('/journal?new=1')
    expect(nativeMocks.consumePendingRoute).toHaveBeenCalledTimes(1)

    const consumed = await consumePendingNativeRoute()
    expect(consumed).toBe('/journal?new=1')
    expect(nativeMocks.consumePendingRoute).toHaveBeenCalledTimes(1)

    nativeMocks.consumePendingRoute.mockResolvedValueOnce({ route: null })
    const second = await consumePendingNativeRoute()
    expect(second).toBeNull()
  })

  it('вызывает переход в системные настройки iPhone через StrideNative.openAppSettings', async () => {
    const opened = await openNativeAppSettings()
    expect(opened).toBe(true)
    expect(nativeMocks.openAppSettings).toHaveBeenCalledTimes(1)
  })
})

describe('Этап 2 аудита: независимое размытие экрана в App Switcher', () => {
  it('включено по умолчанию и синхронизирует нативный флаг при переключении', () => {
    expect(useDeviceStore.getState().privacyBlur).toBe(true)

    useDeviceStore.getState().setPrivacyBlur(false)
    expect(useDeviceStore.getState().privacyBlur).toBe(false)
    expect(localStorage.getItem(PRIVACY_BLUR_KEY)).toBe('false')
    expect(nativeMocks.setPrivacyBlur).toHaveBeenCalledWith({ enabled: false })

    useDeviceStore.getState().setPrivacyBlur(true)
    expect(localStorage.getItem(PRIVACY_BLUR_KEY)).toBe('true')
    expect(nativeMocks.setPrivacyBlur).toHaveBeenLastCalledWith({ enabled: true })
  })
})

describe('Этап 2 аудита: честный бейдж 0 и фиксация scheduledDate в пушах iOS', () => {
  it('повторное уведомление после полуночи относится к последнему срабатыванию', () => {
    const now = new Date(2026, 11, 23, 0, 10).getTime()
    const scheduledDate = '2026-12-15'
    expect(reminderActionDate({ scheduledDate, recurrence: { type: 'daily', hour: 22, minute: 0 } }, now)).toBe('2026-12-22')
    expect(reminderActionDate({ scheduledDate, recurrence: { type: 'weekly', weekday: 2, hour: 22, minute: 0 } }, now)).toBe('2026-12-22')
    expect(reminderActionDate({ scheduledDate }, now)).toBe(scheduledDate)
  })

  it('не подменяет 0 на 1 в бейдже запланированных и отложенных уведомлений', async () => {
    const baseDate = '2026-12-15'
    const morning = localDateTime(baseDate, 9, 0)?.getTime() ?? Date.now()
    const notif = toNotification(
      { kind: 'daily', trigger: { type: 'daily', hour: 20, minute: 0 } },
      100_001,
      0,
      baseDate,
      morning,
    )
    expect(notif.badge).toBe(0)
    expect(notif.extra).toMatchObject({ kind: 'daily', route: '/today', scheduledDate: '2026-12-15' })

    const pastEvening = localDateTime(baseDate, 21, 30)?.getTime() ?? Date.now()
    expect(resolveReminderScheduledDate({ type: 'daily', hour: 20, minute: 0 }, baseDate, pastEvening)).toBe(
      '2026-12-16',
    )

    const snoozeEvent: ActionPerformed = {
      actionId: 'snooze30',
      notification: {
        id: 100_005,
        title: 'OpenEyes',
        body: 'Пора',
        actionTypeId: ACTION_TYPE_HABIT,
        extra: { kind: 'habit', id: 'h-1', route: '/today', scheduledDate: baseDate },
      },
    }
    await handleNativeNotificationAction(snoozeEvent, () => undefined, pastEvening)
    expect(nativeMocks.scheduleLocal).toHaveBeenCalledTimes(1)
    const scheduled = nativeMocks.scheduleLocal.mock.calls[0]?.[0]?.notifications[0]
    expect(scheduled?.badge).toBe(0)
    expect(scheduled?.extra).toMatchObject({ scheduledDate: baseDate })
  })

  it('при нажатии кнопки пуша после полуночи засчитывает шаг за дату пуша (вчера), не тратя сегодняшний день', async () => {
    await useHabitStore.getState().load()
    const currentToday = today()
    const yesterday = addDays(currentToday, -1)
    const twoDaysAgo = addDays(currentToday, -2)

    const habitId = await useHabitStore.getState().addCustom({
      title: 'Вода',
      mini: '1 стакан',
      full: '4 стакана',
      days: [1, 2, 3, 4, 5, 6, 7],
      icon: 'Droplets',
      color: 'blue',
      targetCount: 4,
      unit: 'стак.',
    })
    // Сдвигаем дату создания на позавчера, чтобы вчерашний день был допустим для отметки.
    await useHabitStore.getState().update(habitId, { createdAt: twoDaysAgo })

    const afterMidnightEvent: ActionPerformed = {
      actionId: 'done',
      notification: {
        id: 100_010,
        title: 'Пора: Вода',
        body: '1 стакан',
        actionTypeId: ACTION_TYPE_HABIT_COUNTER,
        extra: { kind: 'habit', id: habitId, route: '/today', scheduledDate: yesterday },
      },
    }
    await handleNativeNotificationAction(afterMidnightEvent, () => undefined)

    const checkins = useHabitStore.getState().checkins
    expect(checkins.find((c) => c.habitId === habitId && c.date === yesterday)).toMatchObject({
      status: 'progress',
      count: 1,
    })
    expect(checkins.find((c) => c.habitId === habitId && c.date === currentToday)).toBeUndefined()
  })
})
