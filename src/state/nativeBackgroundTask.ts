/**
 * Фоновая задача iOS для ИИ-Наставника: если пользователь свернул приложение
 * во время генерации ответа, запрашивает у iOS ~30 секунд фоновой работы,
 * чтобы ответ успел дойти и сохраниться, и показывает локальное уведомление.
 */

import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { ru } from '../content/ru'

/** Ниже 100 000: номера выше принадлежат расписанию напоминаний, и его пересборка отменила бы уведомление. */
const BACKGROUND_COACH_NOTIFICATION_ID = 99_500
const MAX_PREVIEW_LENGTH = 120

export interface BackgroundWorkHandle {
  isInBackground(): boolean
  finish(): void
}

const NOOP_HANDLE: BackgroundWorkHandle = {
  isInBackground: () => false,
  finish: () => {},
}

export function startNativeBackgroundWork(): BackgroundWorkHandle {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
    return NOOP_HANDLE
  }

  let inBackground = false
  let finished = false
  let taskStarted = false
  let listenerHandle: PluginListenerHandle | null = null

  let resolveDone!: () => void
  const donePromise = new Promise<void>((resolve) => {
    resolveDone = resolve
  })

  const beginBackgroundTask = () => {
    if (finished || taskStarted) return
    taskStarted = true
    void import('@capawesome/capacitor-background-task')
      .then(({ BackgroundTask }) => {
        let taskFinished = false
        const finishTaskOnce = (id: string) => {
          if (taskFinished || !id) return
          taskFinished = true
          BackgroundTask.finish({ taskId: id })
        }
        let resolveTaskId!: (id: string) => void
        const taskIdPromise = new Promise<string>((resolve) => {
          resolveTaskId = resolve
        })
        void BackgroundTask.beforeExit(async () => {
          await donePromise
          const id = await taskIdPromise
          finishTaskOnce(id)
        })
          .then((taskId) => {
            resolveTaskId(taskId)
            if (finished) {
              finishTaskOnce(taskId)
            }
          })
          .catch(() => {
            resolveTaskId('')
          })
      })
      .catch(() => undefined)
  }

  void import('@capacitor/app')
    .then(({ App }) =>
      App.addListener('appStateChange', ({ isActive }) => {
        inBackground = !isActive
        if (!isActive) {
          beginBackgroundTask()
        }
      }),
    )
    .then((handle) => {
      if (finished) {
        void handle.remove().catch(() => undefined)
      } else {
        listenerHandle = handle
      }
    })
    .catch(() => undefined)

  return {
    isInBackground: () => inBackground,
    finish: () => {
      if (finished) return
      finished = true
      resolveDone()
      if (listenerHandle) {
        const handle = listenerHandle
        listenerHandle = null
        void handle.remove().catch(() => undefined)
      }
    },
  }
}

function formatPreviewBody(previewText: string): string {
  const cleaned = previewText.replace(/\s+/g, ' ').trim()
  if (!cleaned) return ru.coachAi.chat.answerReady
  if (cleaned.length <= MAX_PREVIEW_LENGTH) return cleaned
  return `${cleaned.slice(0, MAX_PREVIEW_LENGTH - 1).trimEnd()}…`
}

export async function notifyBackgroundCoachReply(previewText: string): Promise<void> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perms = await LocalNotifications.checkPermissions()
    if (perms.display !== 'granted') return
    await LocalNotifications.schedule({
      notifications: [
        {
          id: BACKGROUND_COACH_NOTIFICATION_ID,
          title: ru.coachAi.chat.answerReady,
          body: formatPreviewBody(previewText),
          badge: 1,
          actionTypeId: 'STRIDE_COACH',
          extra: { kind: 'coach', route: '/chat' },
          schedule: { at: new Date(Date.now() + 250) },
          sound: 'default',
        },
      ],
    })
  } catch {
    /* Игнорируем ошибку локального уведомления в фоне */
  }
}
