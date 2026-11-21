import { useRef, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useGoBack, SwipeBackProvider, type SwipeBackHandler } from '../navigation'
import { spring } from '../motion'

/** Ширина зоны у левого края, откуда начинается свайп назад. */
const EDGE = 24
/** Сдвиг (px) или скорость (px/с), после которых свайп считается «назад». */
const DISTANCE = 96
const VELOCITY = 600

export interface EdgeSwipeProps {
  /** Куда вести, если в истории нет предыдущего экрана. */
  fallback: string
  children: ReactNode
}

/**
 * В Safari на iPhone/iPad вне установленного PWA у браузера свой жест «назад» от края —
 * наш сработал бы вместе с ним (двойной шаг назад). Там свайп отдаём системе.
 */
function systemOwnsEdgeSwipe(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !standalone
}

const SYSTEM_BACK = systemOwnsEdgeSwipe()

/** Свайп назад от левого края, как в iOS: экран тянется за пальцем. */
export function EdgeSwipe({ fallback, children }: EdgeSwipeProps) {
  const goBack = useGoBack(fallback)
  const handler = useRef<SwipeBackHandler>(undefined)
  const x = useMotionValue(0)
  const shadow = useTransform(x, [0, 200], [0, 0.25])
  const track = useRef<{ id: number; startX: number; startY: number; lastX: number; lastT: number; v: number; active: boolean } | null>(null)

  const reset = () => void animate(x, 0, spring)

  return (
    <SwipeBackProvider handler={handler}>
      <motion.div
        className="relative h-full touch-pan-y"
        style={{ x, boxShadow: useTransform(shadow, (o) => `calc(var(--stride-space-1) * -1) 0 var(--stride-space-3) color-mix(in srgb, var(--stride-color-shadow) ${Math.round(o * 100)}%, transparent)`) }}
        onPointerDown={(e) => {
          if (SYSTEM_BACK || handler.current === null || e.clientX > EDGE) return
          track.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastT: e.timeStamp, v: 0, active: false }
        }}
        onPointerMove={(e) => {
          const t = track.current
          if (!t || t.id !== e.pointerId) return
          const dx = e.clientX - t.startX
          const dy = e.clientY - t.startY
          if (!t.active) {
            if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
              track.current = null
              return
            }
            if (dx < 8) return
            t.active = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }
          const dt = Math.max(1, e.timeStamp - t.lastT)
          t.v = ((e.clientX - t.lastX) / dt) * 1000
          t.lastX = e.clientX
          t.lastT = e.timeStamp
          x.set(Math.max(0, dx))
        }}
        onPointerUp={() => {
          const t = track.current
          track.current = null
          if (!t?.active) return
          const back = x.get() > DISTANCE || t.v > VELOCITY
          if (!back) return reset()
          const custom = handler.current
          if (typeof custom === 'function') {
            reset()
            custom()
          } else {
            goBack()
          }
        }}
        onPointerCancel={() => {
          track.current = null
          reset()
        }}
      >
        {children}
      </motion.div>
    </SwipeBackProvider>
  )
}
