import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  LocalNotifications,
  Weekday as CapacitorWeekday,
  type LocalNotificationSchema,
  type Schedule,
} from '@capacitor/local-notifications'
import type { Weekday } from '../db/types'
import { today } from '../engine/dates'
import { planReminders, type PlannedReminder, type ReminderTrigger } from '../engine/reminderPlan'
import { ru } from '../content/ru'
import { readRaw, writeRaw } from './local'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { useTaskStore } from './tasks'
import type { NotificationStatus } from './reminders'

const PERM_KEY = 'stride:native-notify-perm'
const SCHEDULE_ID_MIN = 100_000
const MAX_PENDING_IOS = 60

const STRIDE_TO_CAP_WEEKDAY: Record<Weekday, CapacitorWeekday> = {
  1: CapacitorWeekday.Monday,
  2: CapacitorWeekday.Tuesday,
  3: CapacitorWeekday.Wednesday,
  4: CapacitorWeekday.Thursday,
  5: CapacitorWeekday.Friday,
  6: CapacitorWeekday.Saturday,
  7: CapacitorWeekday.Sunday,
}

let cachedPerm: NotificationStatus | null = null

export function isNativeRemindersPlatform(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform()
}

function mapPermission(display: string): NotificationStatus {
  if (display === 'granted') return 'granted'
  if (display === 'denied') return 'denied'
  return 'default'
}

function persistPermission(status: NotificationStatus): NotificationStatus {
  cachedPerm = status
  writeRaw(PERM_KEY, status)
  return status
}

export function getNativeNotificationStatus(): NotificationStatus {
  if (cachedPerm) return cachedPerm
  const saved = readRaw(PERM_KEY)
  if (saved === 'granted' || saved === 'denied' || saved === 'default') {
    cachedPerm = saved
    return saved
  }
  return 'default'
}

export async function refreshNativeNotificationStatus(): Promise<NotificationStatus> {
  if (!isNativeRemindersPlatform()) return 'unsupported'
  try {
    const res = await LocalNotifications.checkPermissions()
    return persistPermission(mapPermission(res.display))
  } catch {
    return getNativeNotificationStatus()
  }
}

export async function enableNativeNotifications(): Promise<NotificationStatus> {
  if (!isNativeRemindersPlatform()) return 'unsupported'
  try {
    const res = await LocalNotifications.requestPermissions()
    const mapped = persistPermission(mapPermission(res.display))
    if (mapped === 'granted') void syncNativeReminderSchedule()
    return mapped
  } catch {
    return persistPermission('denied')
  }
}

function hashTag(tag: string): number {
  let h = 2166136261
  for (let i = 0; i < tag.length; i++) {
    h ^= tag.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (Math.abs(h) % 99_000) + 1
}

export async function showNativeInstantNotification(title: string, body: string, tag: string): Promise<void> {
  if (!isNativeRemindersPlatform()) return
  const status = await refreshNativeNotificationStatus()
  if (status !== 'granted') return
  await LocalNotifications.schedule({
    notifications: [
      {
        id: hashTag(tag),
        title,
        body,
        sound: 'default',
        schedule: { at: new Date(Date.now() + 400) },
      },
    ],
  })
}

function toSchedule(trigger: ReminderTrigger): Schedule {
  if (trigger.type === 'once') return { at: trigger.at, allowWhileIdle: true }
  const { hour, minute } = trigger
  return trigger.type === 'daily'
    ? { on: { hour, minute }, allowWhileIdle: true }
    : { on: { weekday: STRIDE_TO_CAP_WEEKDAY[trigger.weekday], hour, minute }, allowWhileIdle: true }
}

function reminderText(item: PlannedReminder): { title: string; body: string } {
  if (item.kind === 'daily') return { title: ru.reminders.dailyTitle, body: ru.reminders.dailyNativeBody }
  if (item.kind === 'task') return { title: ru.reminders.taskTitle(item.task.time ?? ''), body: ru.reminders.taskBody(item.task.title) }
  const { habit } = item
  return {
    title: ru.reminders.habitTitle(habit.title),
    body: ru.reminders.habitBody(habit.progression[habit.level] ?? habit.mini, habit.anchor, habit.allowance),
  }
}

/** Без поля sound iOS показывает напоминание беззвучно. */
function toNotification(item: PlannedReminder, id: number): LocalNotificationSchema {
  return { id, ...reminderText(item), sound: 'default', schedule: toSchedule(item.trigger) }
}

/** Пересобирает автономное расписание локальных уведомлений iOS (в пределах лимита 64 pending). */
export async function syncNativeReminderSchedule(): Promise<void> {
  if (!isNativeRemindersPlatform()) return
  const status = await refreshNativeNotificationStatus()
  if (status !== 'granted') return

  try {
    const pending = await LocalNotifications.getPending()
    const ours = pending.notifications.filter((n) => n.id >= SCHEDULE_ID_MIN)
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
    }

    const { habits, checkins } = useHabitStore.getState()
    const items = planReminders({
      habits,
      checkins,
      tasks: useTaskStore.getState().tasks,
      reminderTime: useProfileStore.getState().profile.settings.reminderTime,
      date: today(),
      nowMs: Date.now(),
      limit: MAX_PENDING_IOS,
    }).map((item, index) => toNotification(item, SCHEDULE_ID_MIN + index))
    if (items.length > 0) {
      await LocalNotifications.schedule({ notifications: items })
    }
  } catch {
    /* системные ошибки планирования не должны ломать приложение */
  }
}

export function useNativeReminderSync(ready: boolean): void {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const tasks = useTaskStore((s) => s.tasks)
  const reminderTime = useProfileStore((s) => s.profile.settings.reminderTime)

  useEffect(() => {
    if (!ready || !isNativeRemindersPlatform()) return
    const timer = setTimeout(() => {
      void syncNativeReminderSchedule()
    }, 600)
    return () => clearTimeout(timer)
  }, [ready, habits, checkins, tasks, reminderTime])

  // Вернулись в приложение: мог начаться новый день или измениться разрешение в настройках iPhone.
  useEffect(() => {
    if (!ready || !isNativeRemindersPlatform()) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNativeReminderSchedule()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [ready])
}
