/**
 * Не даём экрану гаснуть во время таймера практики или дыхания.
 * В нативном приложении iOS (Capacitor) использует @capacitor-community/keep-awake
 * с подсчётом ссылок, в вебе — Screen Wake Lock API.
 */

import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'

let nativeLockCount = 0

function syncNativeWakeLock(): void {
  const shouldKeepAwake = nativeLockCount > 0
  void import('@capacitor-community/keep-awake')
    .then(({ KeepAwake }) => (shouldKeepAwake && nativeLockCount > 0 ? KeepAwake.keepAwake() : KeepAwake.allowSleep()))
    .catch(() => undefined)
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return

    if (Capacitor.isNativePlatform()) {
      nativeLockCount += 1
      if (nativeLockCount === 1) syncNativeWakeLock()
      return () => {
        nativeLockCount = Math.max(0, nativeLockCount - 1)
        if (nativeLockCount === 0) syncNativeWakeLock()
      }
    }

    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = () => {
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release()
          else lock = l
        })
        .catch(() => undefined)
    }
    request()
    const onVisible = () => {
      if (document.visibilityState === 'visible') request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [active])
}
