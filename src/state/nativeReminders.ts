import { useEffect } from 'react'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import {
  LocalNotifications,
  Weekday as CapacitorWeekday,
  type ActionPerformed,
  type LocalNotificationSchema,
  type Schedule,
} from '@capacitor/local-notifications'
import type { Weekday } from '../db/types'
import { addDays, diffDays, isValidDate, localDateTime, today, weekday, type DateString } from '../engine/dates'
import { planReminders, type PlannedReminder, type ReminderTrigger } from '../engine/reminderPlan'
import { ru } from '../content/ru'
import { countOpenTodayHabits } from './badge'
import { readRaw, writeRaw } from './local'
import { useHabitStore } from './habits'
import { sanitizeNativeRoute, setNativeAppBadge } from './nativeIos'
import { useProfileStore } from './profile'
import { useTaskStore } from './tasks'
import type { NotificationStatus } from './reminders'

const PERM_KEY = 'stride:native-notify-perm'
const SCHEDULE_ID_MIN = 100_000
const SNOOZE_ID_MIN = 90_000
const MAX_PENDING_IOS = 60
const SNOOZE_DELAY_MS = 30 * 60_000

export const ACTION_TYPE_HABIT = 'STRIDE_HABIT'
export const ACTION_TYPE_HABIT_COUNTER = 'STRIDE_HABIT_COUNTER'
export const ACTION_TYPE_TASK = 'STRIDE_TASK'
export const ACTION_TYPE_COACH = 'STRIDE_COACH'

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
let actionTypesRegistered = false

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

export async function registerNativeNotificationActions(): Promise<void> {
  if (!isNativeRemindersPlatform() || actionTypesRegistered) return
  try {
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: ACTION_TYPE_HABIT,
          actions: [
            { id: 'done', title: ru.reminders.actions.done, foreground: false },
            { id: 'snooze30', title: ru.reminders.actions.snooze30, foreground: false },
          ],
        },
        {
          id: ACTION_TYPE_HABIT_COUNTER,
          actions: [
            { id: 'done', title: ru.reminders.actions.stepOne, foreground: false },
            { id: 'snooze30', title: ru.reminders.actions.snooze30, foreground: false },
          ],
        },
        {
          id: ACTION_TYPE_TASK,
          actions: [
            { id: 'done', title: ru.reminders.actions.done, foreground: false },
            { id: 'snooze30', title: ru.reminders.actions.snooze30, foreground: false },
          ],
        },
        {
          id: ACTION_TYPE_COACH,
          actions: [
            { id: 'open', title: ru.reminders.actions.openChat, foreground: true },
          ],
        },
      ],
    })
    actionTypesRegistered = true
  } catch {
    /* Системные ограничения категорий не должны ломать уведомления */
  }
}

export async function enableNativeNotifications(): Promise<NotificationStatus> {
  if (!isNativeRemindersPlatform()) return 'unsupported'
  try {
    const res = await LocalNotifications.requestPermissions()
    const mapped = persistPermission(mapPermission(res.display))
    if (mapped === 'granted') {
      await registerNativeNotificationActions()
      void syncNativeReminderSchedule()
    }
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
  return (Math.abs(h) % 89_000) + 1
}

function formatLocalDay(dt: Date): DateString {
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Вычисляет локальную дату ближайшего срабатывания триггера — чтобы действие после полуночи знало день пуша. */
export function resolveReminderScheduledDate(trigger: ReminderTrigger, baseDate: DateString, nowMs: number): DateString {
  if (trigger.type === 'once') return formatLocalDay(trigger.at)
  if (trigger.type === 'daily') {
    const todayAt = localDateTime(baseDate, trigger.hour, trigger.minute)
    return todayAt && todayAt.getTime() > nowMs ? baseDate : addDays(baseDate, 1)
  }
  const currentWd = weekday(baseDate)
  let delta = (trigger.weekday - currentWd + 7) % 7
  const candidateAt = localDateTime(baseDate, trigger.hour, trigger.minute, delta)
  if (delta === 0 && (!candidateAt || candidateAt.getTime() <= nowMs)) delta = 7
  return addDays(baseDate, delta)
}

export async function showNativeInstantNotification(title: string, body: string, tag: string): Promise<void> {
  if (!isNativeRemindersPlatform()) return
  const status = await refreshNativeNotificationStatus()
  if (status !== 'granted') return
  const { habits, checkins } = useHabitStore.getState()
  const date = today()
  const openCount = countOpenTodayHabits(habits, checkins, date)
  await LocalNotifications.schedule({
    notifications: [
      {
        id: hashTag(tag),
        title,
        body,
        sound: 'default',
        badge: openCount,
        extra: { kind: 'daily', route: '/today', scheduledDate: date },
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

function reminderMeta(
  item: PlannedReminder,
  baseDate: DateString,
  nowMs: number,
): Pick<LocalNotificationSchema, 'actionTypeId' | 'extra'> {
  const scheduledDate = resolveReminderScheduledDate(item.trigger, baseDate, nowMs)
  if (item.kind === 'habit') {
    const isCounter = Boolean(item.habit.targetCount && item.habit.targetCount >= 2)
    return {
      actionTypeId: isCounter ? ACTION_TYPE_HABIT_COUNTER : ACTION_TYPE_HABIT,
      extra: {
        kind: 'habit', id: item.habit.id, route: '/today', scheduledDate,
        ...(item.trigger.type === 'once' ? {} : { recurrence: item.trigger }),
      },
    }
  }
  if (item.kind === 'task') {
    return {
      actionTypeId: ACTION_TYPE_TASK,
      extra: { kind: 'task', id: item.task.id, route: `/plan?task=${encodeURIComponent(item.task.id)}`, scheduledDate },
    }
  }
  return {
    extra: { kind: 'daily', route: '/today', scheduledDate },
  }
}

/** Без поля sound iOS показывает напоминание беззвучно; badge честно отражает число незакрытых привычек (0 гасит бейдж). */
export function toNotification(
  item: PlannedReminder,
  id: number,
  badgeCount: number,
  baseDate: DateString,
  nowMs: number,
): LocalNotificationSchema {
  return {
    id,
    ...reminderText(item),
    ...reminderMeta(item, baseDate, nowMs),
    sound: 'default',
    badge: Math.max(0, Math.floor(badgeCount)),
    schedule: toSchedule(item.trigger),
  }
}

/** Пересобирает автономное расписание локальных уведомлений iOS (в пределах лимита 64 pending). */
export async function syncNativeReminderSchedule(): Promise<void> {
  if (!isNativeRemindersPlatform()) return
  const status = await refreshNativeNotificationStatus()
  if (status !== 'granted') return

  try {
    await registerNativeNotificationActions()
    const pending = await LocalNotifications.getPending()
    const ours = pending.notifications.filter((n) => n.id >= SCHEDULE_ID_MIN)
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
    }

    const { habits, checkins } = useHabitStore.getState()
    const date = today()
    const nowMs = Date.now()
    const openCount = countOpenTodayHabits(habits, checkins, date)
    void setNativeAppBadge(openCount)

    const items = planReminders({
      habits,
      checkins,
      tasks: useTaskStore.getState().tasks,
      reminderTime: useProfileStore.getState().profile.settings.reminderTime,
      date,
      nowMs,
      limit: MAX_PENDING_IOS,
    }).map((item, index) => toNotification(item, SCHEDULE_ID_MIN + index, openCount, date, nowMs))
    if (items.length > 0) {
      await LocalNotifications.schedule({ notifications: items })
    }
  } catch {
    /* системные ошибки планирования не должны ломать приложение */
  }
}

interface NotificationExtra {
  kind?: string
  id?: string
  route?: string
  scheduledDate?: string
  recurrence?: Exclude<ReminderTrigger, { type: 'once' }>
}

/** iOS повторяет статичный extra. До следующего сигнала действие относится к предыдущему. */
export function reminderActionDate(extra: NotificationExtra, nowMs: number): string {
  const current = formatLocalDay(new Date(nowMs))
  const { scheduledDate, recurrence } = extra
  if (!scheduledDate || !isValidDate(scheduledDate)) return current
  if (!recurrence || scheduledDate >= current) return scheduledDate
  const interval = recurrence.type === 'weekly' ? 7 : 1
  const days = diffDays(scheduledDate, current)
  const candidate = addDays(current, -(days % interval))
  const at = localDateTime(candidate, recurrence.hour, recurrence.minute)
  return at && at.getTime() > nowMs ? addDays(candidate, -interval) : candidate
}

/** Обрабатывает кнопки уведомлений iOS («Выполнить», «+1 шаг», «Через 30 мин») и переход по нажатию. */
export async function handleNativeNotificationAction(
  event: ActionPerformed,
  onNavigate: (route: string) => void,
  nowMs = Date.now(),
): Promise<void> {
  const extra = (event.notification?.extra ?? {}) as NotificationExtra
  const actionId = event.actionId

  if (actionId === 'done') {
    if (extra.kind === 'habit' && extra.id) {
      const currentToday = today()
      const targetDate = reminderActionDate(extra, nowMs)
      if (targetDate > currentToday) return
      const habitStore = useHabitStore.getState()
      const habit = habitStore.habits.find((h) => h.id === extra.id)
      const isCounter = Boolean(habit?.targetCount && habit.targetCount >= 2)
      const checkin = habitStore.checkins.find((c) => c.habitId === extra.id && c.date === targetDate)
      const alreadyDone = isCounter
        ? Boolean(
            checkin &&
              (checkin.status === 'done' ||
                checkin.status === 'mini' ||
                (checkin.count ?? 0) >= (habit?.targetCount ?? 0)),
          )
        : Boolean(checkin && (checkin.status === 'done' || checkin.status === 'mini'))
      if (!alreadyDone) {
        if (isCounter) await habitStore.bumpCount(extra.id, targetDate)
        else await habitStore.mark(extra.id, 'done', targetDate)
      }
      const next = useHabitStore.getState()
      await setNativeAppBadge(countOpenTodayHabits(next.habits, next.checkins, currentToday))
      return
    }
    if (extra.kind === 'task' && extra.id) {
      const taskStore = useTaskStore.getState()
      const task = taskStore.tasks.find((t) => t.id === extra.id)
      if (task?.status === 'open') {
        await taskStore.toggle(extra.id)
      }
      return
    }
  }

  if (actionId === 'snooze30') {
    const title = event.notification?.title || ru.reminders.dailyTitle
    const body = event.notification?.body || ru.reminders.dailyNativeBody
    const { habits, checkins } = useHabitStore.getState()
    const currentToday = today()
    const openCount = countOpenTodayHabits(habits, checkins, currentToday)
    const snoozeId = SNOOZE_ID_MIN + (Math.abs(event.notification?.id ?? 1) % 8_000)
    const scheduledDate = reminderActionDate(extra, nowMs)
    await LocalNotifications.schedule({
      notifications: [
        {
          id: snoozeId,
          title,
          body,
          sound: 'default',
          badge: openCount,
          actionTypeId: event.notification?.actionTypeId,
          extra: { kind: extra.kind, id: extra.id, route: extra.route, scheduledDate },
          schedule: { at: new Date(nowMs + SNOOZE_DELAY_MS), allowWhileIdle: true },
        },
      ],
    })
    return
  }

  const route = sanitizeNativeRoute(extra.route)
  if (route) onNavigate(route)
}

export function useNativeNotificationActions(onNavigate: (route: string) => void): void {
  useEffect(() => {
    if (!isNativeRemindersPlatform()) return
    void registerNativeNotificationActions()
    let active = true
    let handle: PluginListenerHandle | null = null

    void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      void handleNativeNotificationAction(event, onNavigate).catch(() => undefined)
    })
      .then((listener) => {
        if (!active) void listener.remove().catch(() => undefined)
        else handle = listener
      })
      .catch(() => undefined)

    return () => {
      active = false
      if (handle) {
        const current = handle
        handle = null
        void current.remove().catch(() => undefined)
      }
    }
  }, [onNavigate])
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
