/**
 * Синхронизация с аккаунтом: вход, статус и автоматический запуск.
 * Данные по-прежнему живут на устройстве; сервер — копия для других устройств и восстановления.
 */

import { useEffect } from 'react'
import { create } from 'zustand'
import { db } from '../db/schema'
import { onLocalChange } from '../db/changeTracking'
import { SyncError, createPocketBaseApi, type Session, type SyncErrorCode } from '../db/sync/api'
import { dataOwner, forgetUser, hasLocalData, hasUnsyncedData, setDataOwner, syncOnce, wipeLocal, wipePrivate } from '../db/sync/run'
import { ru } from '../content/ru'
import { clearDeviceData, readJSON, writeJSON } from './local'
import { useCoachAiStore } from './coachAi'
import { dropPrivateMemory } from './coachMemory'
import { reloadAllStores } from './reload'
import { releasePushSubscription, syncPushSubscriptionToServer } from './pushSubscription'

const SESSION_KEY = 'stride:sync-session'
/** Пауза после локального изменения перед отправкой: десяток отметок подряд уйдёт одним проходом. */
const DEBOUNCE_MS = 3000
const PERIOD_MS = 5 * 60 * 1000

export type SyncStatus = 'signed-out' | 'idle' | 'syncing' | 'error' | 'offline'

/** Итог входа: готово или нужно решить, что делать с данными другого аккаунта на устройстве. */
export type LoginOutcome = 'done' | 'choose'

/** Итог выхода: `unsynced` — стирание остановлено, на устройстве есть то, чего нет на сервере. */
export type LogoutOutcome = 'done' | 'unsynced'

interface SyncState {
  session: Session | null
  status: SyncStatus
  lastSyncAt: number | null
  error: SyncErrorCode | null
  /** Вход выполнен, но на устройстве данные другого аккаунта — ждём выбора «заменить / объединить». */
  pending: Session | null
  login(email: string, password: string): Promise<LoginOutcome>
  register(email: string, password: string): Promise<LoginOutcome>
  /** Ответ на выбор: заменить данные устройства данными аккаунта или объединить (личное — только по согласию). */
  resolvePending(mode: 'replace' | 'merge', options?: { includePrivate?: boolean }): Promise<void>
  cancelPending(): void
  /** Выход: оставить данные на устройстве или стереть их (на сервере они остаются). `force` — стереть и неотправленное. */
  logout(mode: 'keep' | 'erase', options?: { force?: boolean }): Promise<LogoutOutcome>
  /** Удалить аккаунт и данные на сервере; на устройстве данные остаются. */
  deleteAccount(): Promise<void>
  syncNow(): Promise<void>
}

const api = createPocketBaseApi()

function isSession(v: unknown): v is Session {
  if (typeof v !== 'object' || v === null) return false
  const { token, userId, email } = v as Record<string, unknown>
  return typeof token === 'string' && typeof userId === 'string' && typeof email === 'string'
}

function readSession(): Session | null {
  return readJSON(SESSION_KEY, isSession)
}

function saveSession(session: Session | null): void {
  writeJSON(SESSION_KEY, session)
}

/** Текст ошибки входа или синхронизации. */
export function syncErrorText(code: SyncErrorCode): string {
  return ru.sync.errors[code]
}

/** Текст для любой ошибки входа (экран не знает классов ошибок слоя данных). */
export function describeSyncError(error: unknown): string {
  return syncErrorText(error instanceof SyncError ? error.code : 'server')
}

let running: Promise<void> | null = null
let refreshed = false
/** AbortController для прерывания текущей синхронизации при logout/deleteAccount. */
let abortController: AbortController | null = null

/**
 * После входа: если на устройстве данные ДРУГОГО аккаунта — не смешиваем молча, а спрашиваем.
 * Данные, созданные до любого входа (владельца нет), уходят в аккаунт: это данные этого человека.
 */
async function begin(session: Session): Promise<LoginOutcome> {
  const owner = await dataOwner(db)
  if (owner !== null && owner !== session.userId && (await hasLocalData(db))) {
    useSyncStore.setState({ pending: session })
    return 'choose'
  }
  await finish(session)
  return 'done'
}

/** Аккаунта больше нет: курсоры и очередь сброшены, но владелец остаётся — чужому аккаунту данные молча не достанутся. */
async function wipeSyncMeta(userId: string): Promise<void> {
  await db.transaction('rw', db._sync, db._outbox, async () => {
    const owner = (await dataOwner(db)) ?? userId
    await db._sync.clear()
    await db._outbox.clear()
    await setDataOwner(db, owner)
  })
}

/** Прервать текущую синхронизацию и дождаться её завершения. */
async function stopSync(): Promise<void> {
  abortController?.abort()
  if (running) await running
}

async function finish(session: Session): Promise<void> {
  await stopSync()
  await setDataOwner(db, session.userId)
  saveSession(session)
  refreshed = true
  useSyncStore.setState({ session, pending: null, status: 'idle', error: null, lastSyncAt: null })
  void useCoachAiStore.getState().loadSettings(session.token)
  void syncPushSubscriptionToServer().catch(() => undefined)
  await useSyncStore.getState().syncNow()
}

export const useSyncStore = create<SyncState>()((set, get) => ({
  session: readSession(),
  status: readSession() ? 'idle' : 'signed-out',
  lastSyncAt: null,
  error: null,
  pending: null,

  async login(email, password) {
    return begin(await api.login(email.trim(), password))
  },

  async register(email, password) {
    return begin(await api.register(email.trim(), password))
  },

  async resolvePending(mode, options) {
    const session = get().pending
    if (!session) return
    await stopSync()
    if (mode === 'replace') {
      await wipeLocal(db)
      clearDeviceData()
      useCoachAiStore.getState().reset()
      await reloadAllStores()
    } else {
      if (!options?.includePrivate) {
        await wipePrivate(db)
        await dropPrivateMemory()
        await reloadAllStores()
      }
      await forgetUser(db, session.userId)
    }
    await finish(session)
  },

  cancelPending() {
    set({ pending: null })
  },

  async logout(mode, options) {
    const session = get().session
    await stopSync()
    if (mode === 'erase' && !options?.force && (await hasUnsyncedData(db, session?.userId))) return 'unsynced'
    saveSession(null)
    await releasePushSubscription(session)
    if (session && mode === 'keep' && (await dataOwner(db)) === null) await setDataOwner(db, session.userId)
    useCoachAiStore.getState().reset({ keepMemory: mode === 'keep' })
    set({ session: null, status: 'signed-out', lastSyncAt: null, error: null })
    if (mode === 'erase') {
      // На сервере данные остаются; устройство — как новое (онбординг или вход).
      await wipeLocal(db)
      // Хвост в localStorage (таймеры сессий, отправленные напоминания) тоже стираем; тему оставляем.
      clearDeviceData()
      await reloadAllStores()
    }
    return 'done'
  },

  async deleteAccount() {
    const session = get().session
    if (!session) return
    await stopSync()
    saveSession(null)
    try {
      await releasePushSubscription(session)
      await api.deleteAccount(session)
    } catch (e) {
      // Аккаунт не удалён — человек остаётся в нём.
      if (get().session === session) saveSession(session)
      throw e
    }
    await wipeSyncMeta(session.userId)
    useCoachAiStore.getState().reset({ keepMemory: true })
    set({ session: null, status: 'signed-out', lastSyncAt: null, error: null })
  },

  syncNow() {
    // Один проход за раз: повторные вызовы ждут текущий.
    if (running) return running
    const controller = new AbortController()
    abortController = controller
    running = (async () => {
      const signal = controller.signal
      let session = get().session
      if (!session) return
      set({ status: 'syncing', error: null })
      let partial = false
      try {
        if (!refreshed) {
          const previous = session
          const fresh = await api.refresh(previous)
          if (signal.aborted) return
          if (fresh.userId !== previous.userId) throw new SyncError('auth')
          session = fresh
          saveSession(session)
          refreshed = true
          if (session.token !== previous.token) useCoachAiStore.getState().adoptToken(previous.token, session.token)
          set({ session })
          if (session.token !== previous.token) void useCoachAiStore.getState().loadSettings(session.token)
        }
        const result = await syncOnce(db, api, session, () => Date.now(), signal, () => { partial = true })
        partial = false
        if (signal.aborted) return
        // Данные на устройстве теперь связаны с этим аккаунтом (и у тех, кто вошёл до появления метки).
        if ((await dataOwner(db)) === null) await setDataOwner(db, session.userId)
        // Пришли изменения с других устройств — перечитываем экранные хранилища.
        if (result.applied > 0) await reloadAllStores()
        if (signal.aborted) return
        set({ status: 'idle', lastSyncAt: Date.now() })
      } catch (e) {
        if (signal.aborted) return
        const code: SyncErrorCode = e instanceof SyncError ? e.code : 'server'
        // Earlier pages may already be committed when a later network request fails.
        if (partial) {
          try {
            if ((await dataOwner(db)) === null) await setDataOwner(db, session.userId)
            if (!signal.aborted) await reloadAllStores()
          } catch {
            // Preserve the original sync error. The next pull replays uncheckpointed pages.
          }
          if (signal.aborted) return
        }
        if (code === 'auth') {
          // Сессия истекла — нужно войти снова; данные на устройстве остаются и помнят владельца.
          if ((await dataOwner(db)) === null) await setDataOwner(db, session.userId)
          saveSession(null)
          await releasePushSubscription(session)
          useCoachAiStore.getState().reset({ keepMemory: true })
          set({ session: null, status: 'signed-out', error: code })
        } else {
          set({ status: code === 'offline' ? 'offline' : 'error', error: code })
        }
      }
    })().finally(() => {
      running = null
      abortController = null
    })
    return running
  },
}))

/** Отправить последние изменения: идущий проход мог собрать очередь раньше них, тогда нужен ещё один. */
export async function syncLatest(): Promise<void> {
  if (running) await running
  await useSyncStore.getState().syncNow()
}

/** Автосинхронизация: при старте, после изменений (с паузой), при уходе и возвращении, в сети и раз в 5 минут. */
export function useSyncScheduler(ready: boolean): void {
  const signedIn = useSyncStore((s) => s.session !== null)
  useEffect(() => {
    if (!ready || !signedIn) return
    const sync = () => void useSyncStore.getState().syncNow()
    let timer: ReturnType<typeof setTimeout> | null = null
    const later = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(flush, DEBOUNCE_MS)
    }
    const flush = () => {
      if (timer) clearTimeout(timer)
      timer = null
      void syncLatest()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
      // Приложение сворачивают сразу после отметки: не ждём паузу, иначе система его заморозит.
      else if (timer) flush()
    }
    const tok = useSyncStore.getState().session?.token ?? null
    if (tok) void useCoachAiStore.getState().loadSettings(tok)
    const syncWithPush = () => {
      void useSyncStore
        .getState()
        .syncNow()
        .then(() => syncPushSubscriptionToServer())
        .catch(() => undefined)
    }
    syncWithPush()
    const unsubscribe = onLocalChange(later)
    const interval = setInterval(sync, PERIOD_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', syncWithPush)
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', syncWithPush)
    }
  }, [ready, signedIn])
}
