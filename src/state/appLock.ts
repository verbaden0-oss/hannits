import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { BiometricAuth, BiometryType } from '@aparajita/capacitor-biometric-auth'
import { create } from 'zustand'
import { ru } from '../content/ru'
import { readRaw, writeRaw } from './local'
import { setNativePrivacyBlur } from './nativeIos'

export const BIOMETRIC_LOCK_KEY = 'stride:biometric-lock'
/** Пауза перед повторной блокировкой после ухода в фон: чтобы системные диалоги iOS не зацикливали экран входа. */
export const RELOCK_AFTER_MS = 15_000

export type BiometryKind = 'faceId' | 'touchId' | 'passcode'
export type ToggleLockOutcome = 'ok' | 'unavailable' | 'failed'

function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform()
}

function resolveKind(type: BiometryType): BiometryKind {
  if (type === BiometryType.faceId) return 'faceId'
  if (type === BiometryType.touchId) return 'touchId'
  return 'passcode'
}

interface AppLockState {
  supported: boolean
  biometryKind: BiometryKind
  enabled: boolean
  locked: boolean
  authenticating: boolean
  backgroundedAt: number | null
  init(): Promise<void>
  unlock(): Promise<boolean>
  setEnabled(next: boolean): Promise<ToggleLockOutcome>
  noteBackground(nowMs?: number): void
  noteForeground(nowMs?: number): void
}

const initialEnabled = isNativeApp() && readRaw(BIOMETRIC_LOCK_KEY) === 'true'

export const useAppLockStore = create<AppLockState>()((set, get) => ({
  supported: false,
  biometryKind: 'faceId',
  enabled: initialEnabled,
  locked: initialEnabled,
  authenticating: false,
  backgroundedAt: null,

  async init() {
    if (!isNativeApp()) return
    try {
      const info = await BiometricAuth.checkBiometry()
      const supported = Boolean(info.isAvailable || info.deviceIsSecure)
      const biometryKind = resolveKind(info.biometryType)
      set((state) => ({
        supported,
        biometryKind,
        locked: supported ? state.locked : false,
      }))
      void setNativePrivacyBlur(supported && get().enabled)
    } catch {
      set({ supported: false, locked: false })
    }
  },

  async unlock() {
    const state = get()
    if (!state.locked) return true
    if (state.authenticating) return false
    set({ authenticating: true })
    try {
      await BiometricAuth.authenticate({
        reason: ru.profile.biometrics.promptReason,
        cancelTitle: ru.profile.biometrics.cancelTitle,
        allowDeviceCredential: true,
      })
      set({ locked: false, authenticating: false, backgroundedAt: null })
      return true
    } catch {
      set({ locked: true, authenticating: false })
      return false
    }
  },

  async setEnabled(next) {
    if (!get().supported) return 'unavailable'
    if (get().authenticating) return 'failed'
    set({ authenticating: true })
    try {
      await BiometricAuth.authenticate({
        reason: ru.profile.biometrics.promptReason,
        cancelTitle: ru.profile.biometrics.cancelTitle,
        allowDeviceCredential: true,
      })
      writeRaw(BIOMETRIC_LOCK_KEY, next ? 'true' : 'false')
      void setNativePrivacyBlur(next)
      set({ enabled: next, locked: false, authenticating: false, backgroundedAt: null })
      return 'ok'
    } catch {
      set({ authenticating: false })
      return 'failed'
    }
  },

  noteBackground(nowMs = Date.now()) {
    const { enabled, authenticating, backgroundedAt } = get()
    if (!enabled || authenticating || backgroundedAt !== null) return
    set({ backgroundedAt: nowMs })
  },

  noteForeground(nowMs = Date.now()) {
    const { enabled, authenticating, backgroundedAt } = get()
    if (!enabled || authenticating) {
      set({ backgroundedAt: null })
      return
    }
    if (backgroundedAt !== null && nowMs - backgroundedAt >= RELOCK_AFTER_MS) {
      set({ locked: true, backgroundedAt: null })
      return
    }
    set({ backgroundedAt: null })
  },
}))

/** Инициализация проверки Face ID / Touch ID и автоблокировка при возврате из фона (только нативный .ipa). */
export function useAppLockLifecycle(): void {
  useEffect(() => {
    if (!isNativeApp()) return
    void useAppLockStore.getState().init()

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') useAppLockStore.getState().noteBackground()
      else if (document.visibilityState === 'visible') useAppLockStore.getState().noteForeground()
    }
    document.addEventListener('visibilitychange', onVisibility)

    let removeAppListener: (() => void) | null = null
    let active = true
    void import('@capacitor/app')
      .then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) useAppLockStore.getState().noteForeground()
          else useAppLockStore.getState().noteBackground()
        }),
      )
      .then((handle) => {
        if (!active) void handle.remove()
        else removeAppListener = () => void handle.remove()
      })
      .catch(() => undefined)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisibility)
      removeAppListener?.()
    }
  }, [])
}
