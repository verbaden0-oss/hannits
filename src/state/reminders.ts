import { useEffect } from 'react'
import { apiUrl } from '../db/apiBase'
import { currentTime, today, weekday } from '../engine/dates'
import { ru } from '../content/ru'
import { readJSON, readRaw, writeJSON } from './local'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useProfileStore } from './profile'
import { useUiStore } from './ui'
import { hasMatchingTaskNotification, taskNotificationTag } from './notificationTags'
import { PUSH_SUBSCRIPTION_KEY, subscribeBrowser, syncPushSubscriptionToServer } from './pushSubscription'
import {
  enableNativeNotifications,
  getNativeNotificationStatus,
  isNativeRemindersPlatform,
  showNativeInstantNotification,
  useNativeReminderSync,
} from './nativeReminders'

/**
 * Напоминания, клиентская часть (PLAN §8, задача 44): разрешение, подписка, выбор времени.
 * Отправку с сервера подключит отдельный агент после этапа 5. До тех пор:
 * — подписка Web Push создаётся, только если задан VITE_VAPID_PUBLIC_KEY, и хранится локально;
 * — пока приложение открыто или свёрнуто, напоминания показывает само приложение.
 */

export type NotificationStatus = 'unsupported' | 'needs-install' | 'default' | 'granted' | 'denied'


const NOTIFIED_KEY = 'stride:notified'
const CHECK_MS = 30_000

export function isIos(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}

export function notificationStatus(): NotificationStatus {
  if (isNativeRemindersPlatform()) return getNativeNotificationStatus()
  // На iPhone уведомления веб-приложению доступны только после установки на экран «Домой».
  if (isIos() && !isStandalone()) return 'needs-install'
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported'
  return Notification.permission
}


/** Подписка Web Push — только если есть публичный ключ сервера; сохраняется локально и отправляется на сервер. */
async function subscribePush(): Promise<void> {
  if (!('PushManager' in window)) return
  try {
    const registration = await navigator.serviceWorker.ready
    const subscription = (await registration.pushManager.getSubscription()) ?? (await subscribeBrowser(registration))
    if (!subscription) return
    writeJSON(PUSH_SUBSCRIPTION_KEY, subscription)
    await syncPushSubscriptionToServer(subscription)
  } catch {
    /* подписка не обязательна: локальные напоминания работают и без неё */
  }
}

/** Сохранённая подписка (для сервера напоминаний). */
export function storedSubscription(): string | null {
  return readRaw(PUSH_SUBSCRIPTION_KEY)
}

/** Запросить отправку тестового системного Web Push с сервера. */
export async function sendTestPushNotification(): Promise<boolean> {
  const sessionData = readJSON<{ token?: string }>('stride:sync-session', (v): v is { token?: string } => typeof v === 'object' && v !== null)
  if (!sessionData?.token) return false
  try {
    const res = await fetch(apiUrl('/api/telegram/test-push'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sessionData.token}`,
      },
    })
    return res.ok
  } catch {
    return false
  }
}

/** Запросить разрешение (вызывать из обработчика касания). Совместимо со старыми версиями WebKit/Safari. */
export async function enableNotifications(): Promise<NotificationStatus> {
  if (isNativeRemindersPlatform()) return enableNativeNotifications()
  const status = notificationStatus()
  if (status === 'unsupported' || status === 'needs-install' || status === 'denied') return status
  let result: NotificationPermission = status
  if (status !== 'granted') {
    try {
      const p = Notification.requestPermission()
      if (p && typeof p.then === 'function') {
        result = await p
      } else {
        result = await new Promise<NotificationPermission>((resolve) => Notification.requestPermission(resolve))
      }
    } catch {
      result = 'denied'
    }
  }
  if (result === 'granted') await subscribePush()
  return result
}

export async function showNotification(title: string, body: string, tag: string): Promise<void> {
  if (isNativeRemindersPlatform()) {
    await showNativeInstantNotification(title, body, tag)
    return
  }
  if (notificationStatus() !== 'granted') return
  const options: NotificationOptions = { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: '/today' } }
  try {
    const registration = await navigator.serviceWorker.ready
    if (tag.startsWith('task-') && typeof registration.getNotifications === 'function') {
      try {
        if (hasMatchingTaskNotification(tag, await registration.getNotifications({ tag }))) return
      } catch {
        // If notification lookup is unsupported, show the reminder normally.
      }
    }
    await registration.showNotification(title, options)
  } catch {
    new Notification(title, options)
  }
}

interface NotifiedLog {
  date?: string
  ids?: string[]
}

function notifiedToday(date: string): Set<string> {
  const parsed = readJSON<NotifiedLog>(NOTIFIED_KEY, (v): v is NotifiedLog => typeof v === 'object' && v !== null)
  return new Set(parsed?.date === date ? (parsed.ids ?? []) : [])
}

function saveNotified(date: string, ids: Set<string>): void {
  writeJSON(NOTIFIED_KEY, { date, ids: [...ids] })
}

/** Напоминание о привычке живёт 2 часа после её времени — утреннее не всплывает вечером. */
const HABIT_WINDOW_MIN = 120

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function inWindow(time: string, now: string): boolean {
  const diff = toMinutes(now) - toMinutes(time)
  return diff >= 0 && diff < HABIT_WINDOW_MIN
}

/** Что пора напомнить сейчас: привычки со своим временем, открытые задачи со временем и общее время из профиля. */
function checkReminders(): void {
  const date = today()
  const now = currentTime()
  const wd = weekday(date)
  const { habits, checkins } = useHabitStore.getState()
  const { tasks } = useTaskStore.getState()
  const reminderTime = useProfileStore.getState().profile.settings.reminderTime
  const sent = notifiedToday(date)
  const marked = new Set(checkins.filter((c) => c.date === date && c.status !== 'progress').map((c) => c.habitId))
  const openHabits = habits.filter((h) => !h.archived && h.days.includes(wd) && !marked.has(h.id))
  const openTasks = tasks.filter((t) => t.status === 'open' && t.date === date)
  const visible = document.visibilityState === 'visible'
  let changed = false

  const notify = (id: string, title: string, body: string, tag = `stride-${id}`) => {
    sent.add(id)
    changed = true
    if (visible) useUiStore.getState().toast(`${title}: ${body}`)
    else void showNotification(title, body, tag)
  }

  for (const habit of openHabits) {
    if (habit.time && inWindow(habit.time, now) && !sent.has(habit.id) && !sent.has(`habit-${habit.id}`)) {
      sent.add(habit.id)
      // Серия на паузе (вчера пропуск) — мягкий текст: хватит мини-версии, главное не пропустить дважды.
      const paused = useHabitStore.getState().streaks[habit.id]?.paused === true
      const body = paused ? ru.reminders.habitBodyPaused(habit.mini) : ru.reminders.habitBody(habit.progression[habit.level] ?? habit.mini, habit.anchor, habit.allowance)
      notify(`habit-${habit.id}`, ru.reminders.habitTitle(habit.title), body)
    }
  }

  for (const task of openTasks) {
    const reminderEnabled = task.remindConfigured === true ? task.remind : Boolean(task.time)
    if (task.time && reminderEnabled && inWindow(task.time, now) && !sent.has(task.id) && !sent.has(`task-${task.id}`)) {
      sent.add(task.id)
      notify(`task-${task.id}`, ru.reminders.taskTitle(task.time), ru.reminders.taskBody(task.title), taskNotificationTag(task.id, date))
    }
  }

  // Общее напоминание — про всё, что ждёт сегодня: привычки, задачи, практику навыков и карточки (аудит 2, F3).
  const { skills, sessions, cards } = useSkillStore.getState()
  const practiced = new Set(sessions.filter((s) => s.date === date).map((s) => s.skillId))
  const practice = skills.filter((s) => s.stages[s.currentStage] && s.days.includes(wd) && !practiced.has(s.id)).length
  const dueCards = cards.filter((c) => c.dueDate <= date).length
  if (reminderTime && reminderTime <= now && openHabits.length + openTasks.length + practice + dueCards > 0 && !sent.has('daily')) {
    notify('daily', ru.reminders.dailyTitle, ru.reminders.dailyBody(openHabits.length, practice, dueCards, openTasks.length))
  }
  if (changed) saveNotified(date, sent)
}

/** Пока приложение открыто или свёрнуто — раз в 30 секунд и при возвращении проверяем напоминания. */
export function useReminderScheduler(ready: boolean): void {
  useNativeReminderSync(ready)
  useEffect(() => {
    if (!ready) return
    const run = () => {
      const status = notificationStatus()
      // В приложении для iPhone всё покажет системное расписание: второе напоминание не нужно.
      if (isNativeRemindersPlatform() && status === 'granted') return
      // Тост в открытом приложении показываем всегда; системное уведомление — только с разрешением.
      if (document.visibilityState === 'visible' || status === 'granted') checkReminders()
    }
    run()
    const timer = setInterval(run, CHECK_MS)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [ready])
}
