import { useId, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import type { RingValue } from './Ring'

export interface OrbitDialProps {
  /** Внешнее кольцо с делениями и маркером (привычки дня). */
  main: RingValue
  /** Тонкие внутренние дуги (практика, рефлексия) — снаружи внутрь. */
  inner?: RingValue[]
  /** Что стоит в центре: число, подпись. */
  center: ReactNode
  /** Текст для скринридера: всё, что видно на кольце. */
  label: string
  /** Размер: число px или CSS-длина. По умолчанию --stride-dial-size. */
  size?: number | string
}

const VIEW = 100
const C = VIEW / 2
const MAIN_R = 41
const MAIN_STROKE = 6
const TICKS = 60
const TICK_OUTER = 49.5
const TICK_INNER = 46.5
const INNER_R = 32
const INNER_STEP = 6.5
const INNER_STROKE = 3.2

const clamp = (ratio: number) => Math.max(0, Math.min(1, ratio))

/** Точка на внешнем кольце для доли 0..1: ноль — сверху, дальше по часовой стрелке. */
export function dialMarker(ratio: number): { x: number; y: number } {
  const angle = clamp(ratio) * Math.PI * 2
  return { x: C + MAIN_R * Math.sin(angle), y: C - MAIN_R * Math.cos(angle) }
}

/**
 * Кольцо-циферблат «Орбиты»: деления по кругу, светящаяся дуга с маркером на конце
 * и тонкие внутренние дуги. Центр — обычная разметка поверх SVG.
 */
export function OrbitDial({ main, inner = [], center, label, size }: OrbitDialProps) {
  const m = useMotion()
  const gradientId = `dial-${useId().replace(/:/g, '')}`
  const ratio = clamp(main.ratio)
  const mainColor = main.hasPlan ? main.color : 'var(--color-separator)'
  const marker = dialMarker(ratio)
  const dimension = size ?? 'var(--stride-dial-size)'
  const filledTicks = main.hasPlan ? Math.round(ratio * TICKS) : 0

  return (
    <div className="relative shrink-0" style={{ width: dimension, height: dimension }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: `color-mix(in srgb, ${mainColor} 70%, var(--color-highlight))` }} />
            <stop offset="100%" style={{ stopColor: `color-mix(in oklab, ${mainColor} 75%, var(--stride-color-ai))` }} />
          </linearGradient>
        </defs>

        {Array.from({ length: TICKS }, (_, i) => {
          const a = (i / TICKS) * Math.PI * 2
          const major = i % 5 === 0
          const r1 = major ? TICK_INNER - 0.8 : TICK_INNER
          return (
            <line
              key={i}
              data-tick={i}
              x1={C + r1 * Math.sin(a)}
              y1={C - r1 * Math.cos(a)}
              x2={C + TICK_OUTER * Math.sin(a)}
              y2={C - TICK_OUTER * Math.cos(a)}
              strokeWidth={major ? 0.9 : 0.6}
              strokeLinecap="round"
              style={{
                stroke: i < filledTicks ? mainColor : 'var(--color-label-secondary)',
                opacity: i < filledTicks ? 0.85 : 0.28,
              }}
            />
          )
        })}

        <g transform={`rotate(-90 ${C} ${C})`}>
          <circle cx={C} cy={C} r={MAIN_R} fill="none" strokeWidth={MAIN_STROKE} style={{ stroke: `color-mix(in srgb, ${mainColor} 18%, transparent)` }} />
          <motion.circle
            cx={C}
            cy={C}
            r={MAIN_R}
            fill="none"
            strokeWidth={MAIN_STROKE}
            strokeLinecap="round"
            stroke={`url(#${gradientId})`}
            style={{ filter: `drop-shadow(0 0 2.5px color-mix(in srgb, ${mainColor} 55%, transparent))` }}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: main.hasPlan ? ratio : 0, opacity: main.hasPlan && ratio > 0 ? 1 : 0 }}
            transition={m.springGentle}
          />
          {inner.map((ring, i) => {
            const r = INNER_R - i * INNER_STEP
            const color = ring.hasPlan ? ring.color : 'var(--color-separator)'
            const value = clamp(ring.ratio)
            return (
              <g key={i} data-inner-arc={i}>
                <circle cx={C} cy={C} r={r} fill="none" strokeWidth={INNER_STROKE} style={{ stroke: `color-mix(in srgb, ${color} 16%, transparent)` }} />
                <motion.circle
                  cx={C}
                  cy={C}
                  r={r}
                  fill="none"
                  strokeWidth={INNER_STROKE}
                  strokeLinecap="round"
                  style={{ stroke: color }}
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: value, opacity: ring.hasPlan && value > 0 ? 1 : 0 }}
                  transition={m.reduced ? m.springGentle : { ...m.springGentle, delay: 0.06 * (i + 1) }}
                />
              </g>
            )
          })}
        </g>

        {main.hasPlan && (
          <motion.circle
            data-marker
            cx={marker.x}
            cy={marker.y}
            r={3.4}
            strokeWidth={1.6}
            style={{ fill: 'var(--color-highlight)', stroke: mainColor }}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={m.reduced ? m.springBounce : { ...m.springBounce, delay: 0.25 }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
        {center}
      </div>
    </div>
  )
}
