import { Capacitor } from '@capacitor/core'
import { registerSW } from 'virtual:pwa-register'

/**
 * Автообновление (PLAN §8, изменено по просьбе владельца): новая версия ставится сама,
 * без кнопки «Обновить». Чтобы перезагрузка не стёрла недозаполненный мастер или
 * идущую сессию, она ждёт «безопасного» экрана — одной из вкладок.
 */

/** Как часто спрашивать сервер о новой версии, пока приложение открыто. */
const UPDATE_CHECK_MS = 15 * 60 * 1000

let pending = false
let isSafe: () => boolean = () => false

const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform()

const applyUpdate = isNative
  ? () => Promise.resolve()
  : registerSW({
  immediate: true,
  onNeedRefresh() {
    pending = true
    maybeApplyUpdate()
  },
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (navigator.onLine) void registration.update().catch(() => undefined)
    }
    setInterval(check, UPDATE_CHECK_MS)
    // Вернулся в приложение (свернул и открыл снова) — сразу проверяем обновление.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  },
})

/** Кто решает, можно ли сейчас перезагрузить страницу (App: открыта вкладка, а не мастер). */
export function setUpdateGuard(guard: () => boolean): void {
  isSafe = guard
}

/** Если обновление скачано и экран безопасный — новый сервис-воркер берёт управление, страница перезагружается. */
export function maybeApplyUpdate(): void {
  if (pending && isSafe()) {
    pending = false
    void applyUpdate(true)
  }
}
