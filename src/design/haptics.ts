/**
 * Тактильный отклик и мягкий звук.
 * В нативном приложении iOS (Capacitor) использует полноценный Taptic Engine:
 * selectionChanged, impact (light / medium / heavy) и notification (success / warning / error).
 * В веб-браузере Android/Chrome — Vibration API, в Safari 17.4+ — системный отклик <input type="checkbox" switch>.
 */

import { Capacitor } from '@capacitor/core'

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error'

let switchEl: HTMLInputElement | null = null
let hapticsModPromise: Promise<typeof import('@capacitor/haptics')> | null = null
let sharedAudioCtx: AudioContext | null = null

function loadHaptics() {
  if (!hapticsModPromise) {
    hapticsModPromise = import('@capacitor/haptics')
  }
  return hapticsModPromise
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') return sharedAudioCtx
  const w: { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext } = window
  const AudioCtx = w.AudioContext ?? w.webkitAudioContext
  if (!AudioCtx) return null
  sharedAudioCtx = new AudioCtx()
  return sharedAudioCtx
}

/** Прогревает и разблокирует AudioContext в жесте пользователя, чтобы сигнал таймера на iOS звучал надёжно. */
export function warmUpAudio(): void {
  try {
    const ctx = getAudioContext()
    if (ctx && ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined)
    }
  } catch {
    /* AudioContext недоступен */
  }
}

/** Скрытый переключатель для тактильного отклика на iOS Safari. Создаётся один раз при первом вызове. */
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

function resolveHapticStyle(pattern: HapticStyle | number | number[]): HapticStyle {
  if (typeof pattern === 'string') return pattern
  if (Array.isArray(pattern)) return 'success'
  return pattern >= 15 ? 'medium' : 'light'
}

function triggerNativeHaptic(style: HapticStyle): void {
  void loadHaptics()
    .then(({ Haptics, ImpactStyle, NotificationType }) => {
      switch (style) {
        case 'selection':
          return Haptics.selectionChanged()
        case 'light':
          return Haptics.impact({ style: ImpactStyle.Light })
        case 'medium':
          return Haptics.impact({ style: ImpactStyle.Medium })
        case 'heavy':
          return Haptics.impact({ style: ImpactStyle.Heavy })
        case 'success':
          return Haptics.notification({ type: NotificationType.Success })
        case 'warning':
          return Haptics.notification({ type: NotificationType.Warning })
        case 'error':
          return Haptics.notification({ type: NotificationType.Error })
      }
    })
    .catch(() => undefined)
}

export function haptic(pattern: HapticStyle | number | number[] = 'light'): void {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    triggerNativeHaptic(resolveHapticStyle(pattern))
    return
  }
  const webPattern: number | number[] =
    typeof pattern === 'string'
      ? pattern === 'success' || pattern === 'warning' || pattern === 'error'
        ? HAPTIC_SUCCESS
        : pattern === 'heavy'
          ? 22
          : pattern === 'medium'
            ? 15
            : pattern === 'selection'
              ? 6
              : 10
      : pattern
  // Android/Chrome
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(webPattern)
      return
    } catch {
      /* некоторые браузеры бросают без жеста пользователя */
    }
  }
  // iPhone Safari: щелчок скрытого переключателя
  try {
    iosHapticSwitch()?.click()
  } catch {
    /* switch не поддерживается — остаётся только анимация */
  }
}

export function hapticSelection(): void {
  haptic('selection')
}

export function hapticSuccess(): void {
  haptic('success')
}

export function hapticWarning(): void {
  haptic('warning')
}

export function hapticError(): void {
  haptic('error')
}

/** Успех: отметка, закрытое кольцо (обратная совместимость числового паттерна для веб). */
export const HAPTIC_SUCCESS = [12, 40, 18]

const CHIME_NOTES_HZ = [523.25, 659.25, 783.99] as const

/** Мягкий гармонический звуковой сигнал окончания таймера (Web Audio API, офлайн без файлов). */
export function playCompletionChime(): void {
  if (typeof window === 'undefined') return
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const play = () => {
      const now = ctx.currentTime
      CHIME_NOTES_HZ.forEach((freq, idx) => {
        const startAt = now + idx * 0.11
        const stopAt = startAt + (idx === CHIME_NOTES_HZ.length - 1 ? 0.72 : 0.42)
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, startAt)
        gain.gain.setValueAtTime(0.0001, startAt)
        gain.gain.exponentialRampToValueAtTime(0.11, startAt + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0008, stopAt)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(startAt)
        osc.stop(stopAt + 0.02)
      })
    }
    // iOS после звонка или блокировки экрана ставит состояние interrupted, а не suspended.
    if (ctx.state !== 'running') {
      void ctx.resume().then(play).catch(() => undefined)
      return
    }
    play()
  } catch {
    /* AudioContext заблокирован или не поддерживается */
  }
}
