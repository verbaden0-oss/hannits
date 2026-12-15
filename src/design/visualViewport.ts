import { useEffect } from 'react'

export interface ViewportMetrics {
  vvhPx: number
  keyboardOffsetPx: number
  keyboardOpen: boolean
}

export function computeViewportMetrics(
  innerHeight: number,
  viewportHeight: number,
  offsetTop = 0,
): ViewportMetrics {
  const safeInner = Math.max(120, Math.round(innerHeight))
  const vvhPx = Math.max(120, Math.round(viewportHeight))
  const keyboardOffsetPx = Math.max(0, Math.round(safeInner - viewportHeight - offsetTop))
  return {
    vvhPx,
    keyboardOffsetPx,
    keyboardOpen: keyboardOffsetPx > 24,
  }
}

/**
 * Синхронизирует CSS-переменные `--stride-vvh`, `--stride-kb-offset` и `--stride-safe-bottom-kb`
 * с `window.visualViewport` (для экранной клавиатуры iOS в WKWebView и Safari)
 * и прокручивает активное текстовое поле в видимую область при фокусе.
 */
export function useVisualViewportCssVars(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    const root = document.documentElement
    const vv = window.visualViewport
    let focusTimer: number | null = null

    const sync = () => {
      if (!vv) {
        root.style.setProperty('--stride-vvh', '100dvh')
        root.style.setProperty('--stride-kb-offset', '0px')
        root.style.setProperty('--stride-safe-bottom-kb', 'env(safe-area-inset-bottom)')
        return
      }
      const { vvhPx, keyboardOffsetPx, keyboardOpen } = computeViewportMetrics(
        window.innerHeight,
        vv.height,
        vv.offsetTop,
      )
      root.style.setProperty('--stride-vvh', `${vvhPx}px`)
      root.style.setProperty('--stride-kb-offset', `${keyboardOffsetPx}px`)
      root.style.setProperty('--stride-safe-bottom-kb', keyboardOpen ? '0px' : 'env(safe-area-inset-bottom)')
    }

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement)) return
      if (target.type === 'checkbox' || target.type === 'radio' || target.type === 'file') return
      if (focusTimer !== null) window.clearTimeout(focusTimer)
      focusTimer = window.setTimeout(() => {
        focusTimer = null
        sync()
        if (document.activeElement === target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ block: 'nearest' })
        }
      }, 180)
    }

    sync()
    window.addEventListener('resize', sync)
    vv?.addEventListener('resize', sync)
    vv?.addEventListener('scroll', sync)
    document.addEventListener('focusin', onFocusIn)

    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer)
      window.removeEventListener('resize', sync)
      vv?.removeEventListener('resize', sync)
      vv?.removeEventListener('scroll', sync)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [])
}
