/**
 * Привязка подписки Web Push к аккаунту.
 * Одна подписка браузера принадлежит одному аккаунту: номер привязки (`bindingId`) хранится в `_sync`
 * и сверяется с сервером, чтобы после выхода или смены аккаунта не приходили чужие напоминания.
 */

import { Capacitor } from '@capacitor/core'
import { apiUrl } from '../db/apiBase'
import { db } from '../db/schema'
import { readJSON, writeJSON } from './local'

export const PUSH_SUBSCRIPTION_KEY = 'stride:push-subscription'
const SESSION_KEY = 'stride:sync-session'
const BINDING_KEY = 'push:binding'
const SEND_TIMEOUT_MS = 4000
const REMOVE_TIMEOUT_MS = 2500
const RELEASE_LIMIT_MS = 3000

interface PushOwner {
  userId: string
  token: string
}

interface StoredSubscription {
  endpoint: string
  keys: { auth: string; p256dh: string }
}

interface PushBinding {
  ownerId: string
  bindingId: string
  active: boolean
  subscription: StoredSubscription
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isOwner(value: unknown): value is PushOwner {
  return isRecord(value) && typeof value.userId === 'string' && typeof value.token === 'string'
}

function isSubscription(value: unknown): value is StoredSubscription {
  return isRecord(value) && Boolean(value.endpoint) && isRecord(value.keys) && Boolean(value.keys.auth) && Boolean(value.keys.p256dh)
}

function isBinding(value: unknown): value is PushBinding {
  return isRecord(value) && typeof value.ownerId === 'string' && typeof value.bindingId === 'string' && isSubscription(value.subscription)
}

function sameSubscription(a: StoredSubscription, b: StoredSubscription): boolean {
  return a.endpoint === b.endpoint && a.keys.auth === b.keys.auth && a.keys.p256dh === b.keys.p256dh
}

/** Сессию читаем каждый раз заново: за время запроса человек мог выйти или сменить аккаунт. */
function currentOwner(): PushOwner | null {
  return readJSON(SESSION_KEY, isOwner)
}

async function readBinding(): Promise<PushBinding | null> {
  const raw = (await db._sync.get(BINDING_KEY))?.value
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    return isBinding(value) ? value : null
  } catch {
    return null
  }
}

async function deviceOwner(): Promise<string | undefined> {
  return (await db._sync.get('owner'))?.value
}

function decodeKey(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Создать подписку браузера; null — нет публичного ключа сервера. */
export async function subscribeBrowser(registration: ServiceWorkerRegistration): Promise<PushSubscription | null> {
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) return null
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
  if (!key) return null
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(key) })
}

/**
 * Отправить текущую подписку на сервер. `expected` — подписка, которую только что создали:
 * если браузер уже держит другую, ничего не отправляем.
 */
export async function syncPushSubscriptionToServer(expected?: PushSubscription, retry = true): Promise<boolean> {
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) return false
  const owner = currentOwner()
  if (!owner) return false
  const stillOwner = () => currentOwner()?.userId === owner.userId
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    let browserSubscription = (await registration?.pushManager.getSubscription()) ?? null
    if (!browserSubscription && registration?.pushManager && globalThis.Notification?.permission === 'granted' && stillOwner()) {
      browserSubscription = await subscribeBrowser(registration)
    }
    const subscription: unknown = browserSubscription?.toJSON()
    if (!isSubscription(subscription)) return false
    if (expected) {
      const wanted: unknown = expected.toJSON()
      if (!isSubscription(wanted) || !sameSubscription(wanted, subscription)) return false
    }

    const binding = await db.transaction('rw', db._sync, async (): Promise<PushBinding | null> => {
      if (!stillOwner() || (await deviceOwner()) !== owner.userId) return null
      const saved = await readBinding()
      if (saved?.ownerId === owner.userId && sameSubscription(saved.subscription, subscription)) return saved
      const created: PushBinding = { ownerId: owner.userId, bindingId: crypto.randomUUID(), active: false, subscription }
      await db._sync.put({ key: BINDING_KEY, value: JSON.stringify(created) })
      return created
    })
    if (!binding) return false

    const response = await fetch(apiUrl('/api/telegram/push-subscription'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      body: JSON.stringify({ subscription, bindingId: binding.bindingId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    })
    if (response.status === 409) {
      // Подписка занята другим аккаунтом: снимаем её и один раз заводим новую.
      const released = await db.transaction('rw', db._sync, async () => {
        if (!stillOwner() || (await readBinding())?.bindingId !== binding.bindingId) return false
        await db._sync.delete(BINDING_KEY)
        return true
      })
      if (!released || !retry || !browserSubscription) return false
      if (!(await browserSubscription.unsubscribe()) || !stillOwner()) return false
      return syncPushSubscriptionToServer(undefined, false)
    }
    if (!response.ok) return false

    const answer: unknown = await response.json()
    if (!isRecord(answer) || answer.ownerId !== owner.userId || answer.bindingId !== binding.bindingId) return false
    return await db.transaction('rw', db._sync, async () => {
      if (!stillOwner() || (await readBinding())?.bindingId !== binding.bindingId || (await deviceOwner()) !== owner.userId) return false
      await db._sync.put({ key: BINDING_KEY, value: JSON.stringify({ ...binding, active: true }) })
      writeJSON(PUSH_SUBSCRIPTION_KEY, subscription)
      return true
    })
  } catch {
    return false
  }
}

/** Выход из аккаунта: отвязать подписку на сервере и на устройстве. Не дольше трёх секунд — выход не должен зависать. */
export async function releasePushSubscription(session: PushOwner | null): Promise<void> {
  const released = await db.transaction('rw', db._sync, async () => {
    const binding = await readBinding()
    if (binding && session && binding.ownerId !== session.userId) return { foreign: true, binding: null }
    await db._sync.delete(BINDING_KEY)
    return { foreign: false, binding }
  })
  if (released.foreign) return
  const { binding } = released
  const subscription = binding?.subscription ?? readJSON(PUSH_SUBSCRIPTION_KEY, isSubscription)
  writeJSON(PUSH_SUBSCRIPTION_KEY, null)

  const remove =
    session && subscription
      ? fetch(apiUrl('/api/telegram/push-subscription'), {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(REMOVE_TIMEOUT_MS),
          body: JSON.stringify({ subscription, bindingId: binding?.bindingId ?? null }),
        })
      : null

  /** Пока шла очистка, мог войти другой аккаунт — его подписку не трогаем. */
  const takenOver = async () => {
    const owner = currentOwner()
    return (await readBinding()) !== null || (owner !== null && owner.userId !== session?.userId)
  }
  const cleanBrowser = async () => {
    const registration = await globalThis.navigator?.serviceWorker?.getRegistration()
    if (!registration || (await takenOver())) return
    await Promise.allSettled([
      registration.getNotifications().then(async (shown) => {
        const next = await readBinding()
        for (const notification of shown) {
          const data: unknown = notification.data
          if (!next || (binding && isRecord(data) && data.bindingId === binding.bindingId)) notification.close()
        }
      }),
      registration.pushManager?.getSubscription().then(async (current) => {
        if (!current || (await takenOver())) return
        const json: unknown = current.toJSON()
        if (subscription && !(isSubscription(json) && sameSubscription(json, subscription))) return
        await current.unsubscribe()
      }),
    ])
    void globalThis.navigator?.clearAppBadge?.().catch(() => undefined)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.allSettled([cleanBrowser(), remove]),
      new Promise((resolve) => {
        timer = setTimeout(resolve, RELEASE_LIMIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
