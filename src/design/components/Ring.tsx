import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'

export interface RingValue {
  /** Заполненность 0..1. */
  ratio: number
  /** Нет плана — кольцо серое и закрытое (PLAN §5). */
  hasPlan: boolean
  /** CSS-цвет кольца (переменная токена). */
  color: string
}

export interface RingStackProps {
  rings: RingValue[]
  /** Размер: число px или CSS-длина (токен). По умолчанию — --stride-ring-size. */
  size?: number | string
  /** Толщина линии и зазор — в px относительно эталонного кольца 132 px (токены --stride-ring-*). */
  stroke?: number
  gap?: number
  label?: string
}

const VIEW = 100
/** Эталонный размер, к которому привязаны stroke и gap (= --stride-ring-size). */
const REFERENCE = 132

/** Концентрические кольца как в Apple Fitness. Внешнее — первое в массиве. */
export function RingStack({ rings, size, stroke = 13, gap = 3, label }: RingStackProps) {
  const m = useMotion()
  const scale = VIEW / REFERENCE
  const sw = stroke * scale
  const g = gap * scale
  const dimension = size ?? 'var(--stride-ring-size)'
  return (
    <svg
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      className="shrink-0 -rotate-90"
      style={{ width: dimension, height: dimension }}
      role="img"
      aria-label={label}
    >
      {rings.map((ring, i) => {
        const r = VIEW / 2 - sw / 2 - i * (sw + g)
        const color = ring.hasPlan ? ring.color : 'var(--color-separator)'
        const ratio = Math.max(0, Math.min(1, ring.ratio))
        return (
          <g key={i}>
            <circle cx={VIEW / 2} cy={VIEW / 2} r={r} fill="none" strokeWidth={sw} style={{ stroke: `color-mix(in srgb, ${color} 22%, transparent)` }} />
            {/* При нуле — без «точки» от скруглённого конца линии. */}
            <motion.circle
              cx={VIEW / 2}
              cy={VIEW / 2}
              r={r}
              fill="none"
              strokeWidth={sw}
              strokeLinecap="round"
              style={{ stroke: color }}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: ratio, opacity: ratio > 0 ? 1 : 0 }}
              transition={m.reduced ? m.springGentle : { ...m.springGentle, delay: i * 0.05 }}
            />
          </g>
        )
      })}
    </svg>
  )
}

/** Одно кольцо (таймер сессии, карточки навыков). */
export function Ring({ value, size, stroke, label }: { value: RingValue; size?: number | string; stroke?: number; label?: string }) {
  return <RingStack rings={[value]} size={size} stroke={stroke} label={label} />
}

export interface RingBadgeProps {
  value: RingValue
  /** Текст для скринридера: всё, что показывает кольцо. */
  label: string
  /** Процент, число или значок в центре. */
  children: ReactNode
  size?: number | string
}

/** Небольшое кольцо с подписью в центре: прогресс цели, этапа навыка, достижения. */
export function RingBadge({ value, label, children, size = 'var(--stride-ring-badge)' }: RingBadgeProps) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <span className="absolute inset-0" aria-hidden="true">
        <Ring value={value} size="100%" />
      </span>
      <span className="relative flex items-center justify-center text-caption font-bold tabular-nums" aria-hidden="true">{children}</span>
    </span>
  )
}
