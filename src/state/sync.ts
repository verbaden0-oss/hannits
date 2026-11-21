/**
 * Синхронизация с аккаунтом: вход, статус и автоматический запуск.
 * Данные по-прежнему живут на устройстве; сервер — копия для других устройств и восстановления.
 */

import { useEffect } from 'react'
import { create } from 'zustand'
import { db } from '../db/schema'
import { onLocalChange } from '../db/changeTracking'
import { SyncError, createPocketBaseApi, type Session, type SyncErrorCode } from '../db/sync/api'
import { dataOwner, forgetUser, hasLocalData, setDataOwner, syncOnce, wipeLocal } from '../db/sync/run'
import { ru } from '../content/ru'
import { clearDeviceData, readJSON, writeJSON } from './local'
import { useCoachAiStore } from './coachAi'
import { reloadSyncedStores } from './reload'
import { syncPushSubscriptionToServer } from './reminders'

const SESSION_KEY = 'stride:sync-session'
/** Пауза после локального изменения перед отправкой: десяток отметок подряд уйдёт одним проходом. */
const DEBOUNCE_MS = 3000
const PERIOD_MS = 5 * 60 * 1000

export type SyncStatus = 'signed-out' | 'idle' | 'syncing' | 'error' | 'offline'

/** Итог входа: готово или нужно решить, что делать с данными другого аккаунта на устройстве. */
export type LoginOutcome = 'done' | 'choose'

interface SyncState {
  session: Session | null
  status: SyncStatus
  lastSyncAt: number | null
  error: SyncErrorCode | null
  /** Вход выполнен, но на устройстве данные другого аккаунта — ждём выбора «заменить / объединить». */
  pending: Session | null
  login(email: string, password: string): Promise<LoginOutcome>
  register(email: string, password: string): Promise<LoginOutcome>
  /** Ответ на выбор: заменить данные устройства данными аккаунта или объединить. */
  resolvePending(mode: 'replace' | 'merge'): Promise<void>
  cancelPending(): void
  /** Выход: оставить данные на устройстве или стереть их (на сервере они остаются). */
  logout(mode: 'keep' | 'erase'): Promise<void>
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

/** Аккаунта больше нет: данные устройства снова «ничьи» (курсоры, владелец, очередь — сброшены). */
async function wipeSyncMeta(): Promise<void> {
  await db._sync.clear()
  await db._outbox.clear()
}

async function finish(session: Session): Promise<void> {
  saveSession(session)
  refreshed = true
  await setDataOwner(db, session.userId)
  useSyncStore.setState({ session, pending: null, status: 'idle', error: null })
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

  async resolvePending(mode) {
    const session = get().pending
    if (!session) return
    if (mode === 'replace') {
      await wipeLocal(db)
      clearDeviceData()
      useCoachAiStore.getState().reset()
      await reloadSyncedStores()
    }
    await finish(session)
  },

  cancelPending() {
    set({ pending: null })
  },

  async logout(mode) {
    const session = get().session
    // Прерываем текущую синхронизацию и ждём её завершения.
    if (abortController) abortController.abort()
    if (running) await running
    saveSession(null)
    if (session) await forgetUser(db, session.userId)
    useCoachAiStore.getState().reset()
    set({ session: null, status: 'signed-out', lastSyncAt: null, error: null })
    if (mode === 'erase') {
      // На сервере данные остаются; устройство — как новое (онбординг или вход).
      await wipeLocal(db)
      // Хвост в localStorage (таймеры сессий, отправленные напоминания) тоже стираем; тему оставляем.
      clearDeviceData()
      await reloadSyncedStores()
    }
  },

  async deleteAccount() {
    const session = get().session
    if (!session) return
    // Прерываем текущую синхронизацию и ждём её завершения.
    if (abortController) abortController.abort()
    if (running) await running
    await api.deleteAccount(session)
    saveSession(null)
    await wipeSyncMeta()
    useCoachAiStore.getState().reset()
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
      try {
        if (!refreshed) {
          session = await api.refresh(session)
          if (signal.aborted) return
          saveSession(session)
          refreshed = true
          set({ session })
        }
        const result = await syncOnce(db, api, session, () => Date.now(), signal)
        if (signal.aborted) return
        // Данные на устройстве теперь связаны с этим аккаунтом (и у тех, кто вошёл до появления метки).
        if ((await dataOwner(db)) === null) await setDataOwner(db, session.userId)
        // Пришли изменения с других устройств — перечитываем экранные хранилища.
        if (result.applied > 0) await reloadSyncedStores()
        if (signal.aborted) return
        set({ status: 'idle', lastSyncAt: Date.now() })
      } catch (e) {
        if (signal.aborted) return
        const code: SyncErrorCode = e instanceof SyncError ? e.code : 'server'
        if (code === 'auth') {
          // Сессия истекла — нужно войти снова; данные на устройстве остаются.
          saveSession(null)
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

/** Автосинхронизация: при старте, после изменений (с паузой), при возвращении в приложение, в сети и раз в 5 минут. */
export function useSyncScheduler(ready: boolean): void {
  const signedIn = useSyncStore((s) => s.session !== null)
  useEffect(() => {
    if (!ready || !signedIn) return
    const sync = () => void useSyncStore.getState().syncNow()
    let timer: ReturnType<typeof setTimeout> | null = null
    const later = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(sync, DEBOUNCE_MS)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    const tok = useSyncStore.getState().session?.token ?? null
    if (tok) void useCoachAiStore.getState().loadSettings(tok)
    sync()
    const unsubscribe = onLocalChange(later)
    const interval = setInterval(sync, PERIOD_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', sync)
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', sync)
    }
  }, [ready, signedIn])
}
