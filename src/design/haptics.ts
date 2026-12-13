/**
 * Тактильный отклик.
 * Android/Chrome — Vibration API. iPhone (Safari) его не поддерживает, поэтому там используем
 * системный отклик встроенного переключателя (атрибут switch, Safari 17.4+): клик по скрытому
 * <input type="checkbox" switch> даёт ощутимый «щелчок». При prefers-reduced-motion — тихо.
 */

import { Capacitor } from '@capacitor/core'

let switchEl: HTMLInputElement | null = null

/** Скрытый переключатель для тактильного отклика на iOS. Создаётся один раз при первом вызове (в жесте пользователя). */
function iosHapticSwitch(): HTMLInputElement | null {
  if (typeof document === 'undefined') return null
  if (switchEl) return switchEl
  const el = document.createElement('input')
  el.type = 'checkbox'
  el.setAttribute('switch', '') // системный тактильный отклик Safari 17.4+
  el.setAttribute('aria-hidden', 'true')
  el.tabIndex = -1
  el.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;pointer-events:none;opacity:0'
  document.body.appendChild(el)
  switchEl = el
  return el
}

function triggerNativeHaptic(pattern: number | number[]): void {
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle, NotificationType }) => {
      if (Array.isArray(pattern)) {
        return Haptics.notification({ type: NotificationType.Success })
      }
      return Haptics.impact({
        style: pattern >= 15 ? ImpactStyle.Medium : ImpactStyle.Light,
      })
    })
    .catch(() => undefined)
}

export function haptic(pattern: number | number[] = 10): void {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    triggerNativeHaptic(pattern)
    return
  }
  // Android/Chrome
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
      return
    } catch {
      /* некоторые браузеры бросают без жеста пользователя */
    }
  }
  // iPhone: щелчок скрытого переключателя
  try {
    iosHapticSwitch()?.click()
  } catch {
    /* switch не поддерживается — остаётся только анимация */
  }
}

/** Успех: отметка, закрытое кольцо. */
export const HAPTIC_SUCCESS = [12, 40, 18]

/** Мягкий двухтональный звуковой сигнал окончания таймера (Web Audio API, офлайн без файлов). */
export function playCompletionChime(): void {
  if (typeof window === 'undefined') return
  try {
    const w: { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext } = window
    const AudioCtx = w.AudioContext ?? w.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, now)
    osc.frequency.setValueAtTime(880, now + 0.15)
    gain.gain.setValueAtTime(0.15, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.75)
    setTimeout(() => void ctx.close(), 1000)
  } catch {
    /* AudioContext заблокирован или не поддерживается */
  }
}
