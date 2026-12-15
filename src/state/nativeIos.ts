/**
 * Мост к нативным возможностям iOS (Swift-плагин StrideNative в SceneDelegate.swift):
 * бейдж на иконке приложения, быстрые действия по удержанию иконки,
 * размытие экрана в списке недавних приложений, переход в системные настройки iOS
 * и синхронизация системной темы.
 */

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface StrideNativePlugin {
  setBadge(options: { count: number }): Promise<void>
  setPrivacyBlur(options: { enabled: boolean }): Promise<void>
  setAppearance(options: { theme: 'light' | 'dark' }): Promise<void>
  consumePendingRoute(): Promise<{ route: string | null }>
  openAppSettings(): Promise<{ opened?: boolean }>
  addListener(
    eventName: 'shortcut',
    listenerFunc: (event: { route?: string }) => void,
  ): Promise<PluginListenerHandle>
}

let cachedPlugin: StrideNativePlugin | null = null
let bufferedPendingRoute: string | null = null
let pendingRouteFetched = false
let pendingFetchPromise: Promise<string | null> | null = null

function getPlugin(): StrideNativePlugin | null {
  if (!isNativeIos() || typeof registerPlugin !== 'function') return null
  if (!cachedPlugin) cachedPlugin = registerPlugin<StrideNativePlugin>('StrideNative')
  return cachedPlugin
}

const SAFE_ROUTE_PATTERNS = [
  /^\/today$/,
  /^\/plan(?:\?(?:task=[A-Za-z0-9_-]+|tab=(?:tasks|habits|skills|goals)))?$/,
  /^\/chat$/,
  /^\/journal(?:\?new=(?:1|day|evening|thought|thanks|trigger))?$/,
  /^\/sos$/,
  /^\/recovery$/,
]

export function isNativeIos(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform()
}

export function sanitizeNativeRoute(route: unknown): string | null {
  if (typeof route !== 'string') return null
  const trimmed = route.trim()
  return SAFE_ROUTE_PATTERNS.some((pattern) => pattern.test(trimmed)) ? trimmed : null
}

export async function setNativeAppBadge(count: number): Promise<void> {
  const plugin = getPlugin()
  if (!plugin) return
  try {
    await plugin.setBadge({ count: Math.max(0, Math.floor(count)) })
  } catch {
    /* На неподдерживаемой сборке или без разрешений игнорируем тихо */
  }
}

export async function setNativePrivacyBlur(enabled: boolean): Promise<void> {
  const plugin = getPlugin()
  if (!plugin) return
  try {
    await plugin.setPrivacyBlur({ enabled })
  } catch {
    /* Игнорируем в веб-сборке и тестовой среде */
  }
}

export async function setNativeAppearance(theme: 'light' | 'dark'): Promise<void> {
  const plugin = getPlugin()
  if (!plugin) return
  try {
    await plugin.setAppearance({ theme })
  } catch {
    /* Игнорируем в веб-сборке и тестовой среде */
  }
}

export async function openNativeAppSettings(): Promise<boolean> {
  const plugin = getPlugin()
  if (!plugin) return false
  try {
    const res = await plugin.openAppSettings()
    return res?.opened !== false
  } catch {
    return false
  }
}

/**
 * Проверяет входящий маршрут ярлыка iOS при старте приложения (для пропуска Splash и открытия SOS),
 * сохраняя его в буфере до монтирования роутера.
 */
export async function peekPendingNativeRoute(): Promise<string | null> {
  if (bufferedPendingRoute !== null) return bufferedPendingRoute
  if (pendingRouteFetched) return null
  if (pendingFetchPromise) return pendingFetchPromise
  const plugin = getPlugin()
  if (!plugin) return null
  pendingFetchPromise = plugin
    .consumePendingRoute()
    .then((res) => {
      bufferedPendingRoute = sanitizeNativeRoute(res?.route)
      pendingRouteFetched = true
      pendingFetchPromise = null
      return bufferedPendingRoute
    })
    .catch(() => {
      pendingRouteFetched = true
      pendingFetchPromise = null
      return null
    })
  return pendingFetchPromise
}

export async function consumePendingNativeRoute(): Promise<string | null> {
  if (bufferedPendingRoute !== null) {
    const route = bufferedPendingRoute
    bufferedPendingRoute = null
    return route
  }
  pendingRouteFetched = false
  const fetched = await peekPendingNativeRoute()
  bufferedPendingRoute = null
  return fetched
}

export function subscribeNativeShortcuts(onRoute: (route: string) => void): () => void {
  const plugin = getPlugin()
  if (!plugin) return () => {}
  let active = true
  let handle: PluginListenerHandle | null = null

  void plugin
    .addListener('shortcut', (event) => {
      const safe = sanitizeNativeRoute(event?.route)
      if (safe) onRoute(safe)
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
}

export function resetNativeIosForTests(): void {
  cachedPlugin = null
  bufferedPendingRoute = null
  pendingRouteFetched = false
  pendingFetchPromise = null
}
