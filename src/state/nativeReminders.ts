import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  LocalNotifications,
  Weekday as CapacitorWeekday,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications'
import type { Weekday } from '../db/types'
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
        schedule: { at: new Date(Date.now() + 400) },
      },
    ],
  })
}

function parseClock(hhmm: string | null | undefined): { hour: number; minute: number } | null {
  if (!hhmm) return null
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim())
  if (!match) return null
  return { hour: Number(match[1]), minute: Number(match[2]) }
}

function parseTaskTrigger(dateStr: string | null, timeStr: string | null): Date | null {
  if (!dateStr || !timeStr) return null
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  const clock = parseClock(timeStr)
  if (!dateMatch || !clock) return null
  return new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]), clock.hour, clock.minute, 0, 0)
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

    const items: LocalNotificationSchema[] = []
    let nextId = SCHEDULE_ID_MIN

    const reminderClock = parseClock(useProfileStore.getState().profile.settings.reminderTime)
    if (reminderClock) {
      items.push({
        id: nextId++,
        title: ru.reminders.dailyTitle,
        body: ru.profile.reminderNote,
        schedule: { on: { hour: reminderClock.hour, minute: reminderClock.minute }, allowWhileIdle: true },
      })
    }

    const habits = useHabitStore.getState().habits
    for (const habit of habits) {
      if (items.length >= MAX_PENDING_IOS) break
      if (habit.archived) continue
      const clock = parseClock(habit.time)
      if (!clock) continue
      const body = habit.progression[habit.level] ?? habit.mini
      for (const wd of habit.days) {
        if (items.length >= MAX_PENDING_IOS) break
        items.push({
          id: nextId++,
          title: ru.reminders.habitTitle(habit.title),
          body: ru.reminders.habitBody(body, habit.anchor, habit.allowance),
          schedule: {
            on: { weekday: STRIDE_TO_CAP_WEEKDAY[wd], hour: clock.hour, minute: clock.minute },
            allowWhileIdle: true,
          },
        })
      }
    }

    const nowMs = Date.now()
    const tasks = useTaskStore.getState().tasks
    const upcomingTasks = tasks
      .filter((t) => t.status === 'open' && (t.remindConfigured === true ? t.remind : Boolean(t.time)))
      .map((t) => ({ task: t, at: parseTaskTrigger(t.date, t.time) }))
      .filter((item): item is { task: (typeof tasks)[number]; at: Date } => item.at !== null && item.at.getTime() > nowMs)
      .sort((a, b) => a.at.getTime() - b.at.getTime())

    for (const { task, at } of upcomingTasks) {
      if (items.length >= MAX_PENDING_IOS) break
      items.push({
        id: nextId++,
        title: ru.reminders.taskTitle(task.time ?? ''),
        body: ru.reminders.taskBody(task.title),
        schedule: { at, allowWhileIdle: true },
      })
    }

    if (items.length > 0) {
      await LocalNotifications.schedule({ notifications: items })
    }
  } catch {
    /* системные ошибки планирования не должны ломать приложение */
  }
}

export function useNativeReminderSync(ready: boolean): void {
  const habits = useHabitStore((s) => s.habits)
  const tasks = useTaskStore((s) => s.tasks)
  const reminderTime = useProfileStore((s) => s.profile.settings.reminderTime)

  useEffect(() => {
    if (!ready || !isNativeRemindersPlatform()) return
    const timer = setTimeout(() => {
      void syncNativeReminderSchedule()
    }, 600)
    return () => clearTimeout(timer)
  }, [ready, habits, tasks, reminderTime])
}
