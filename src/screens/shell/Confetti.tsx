import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useUiStore } from '../../state/ui'

const COLORS = ['var(--color-ring-red)', 'var(--color-ring-green)', 'var(--color-ring-blue)', 'var(--color-accent)', 'var(--color-warning)']
const PIECES = 28
const DURATION_MS = 1400

interface Piece {
  x: number
  y: number
  rotate: number
  color: string
  delay: number
}

function makePieces(): Piece[] {
  return Array.from({ length: PIECES }, (_, i) => ({
    x: (Math.random() - 0.5) * 320,
    y: -(160 + Math.random() * 260),
    rotate: Math.random() * 720 - 360,
    color: COLORS[i % COLORS.length],
    delay: Math.random() * 0.1,
  }))
}

/** Конфетти по сигналу ui.celebrate(); при prefers-reduced-motion не показывается. */
export function Confetti() {
  const count = useUiStore((s) => s.confetti)
  const reduced = useReducedMotion()
  const [burst, setBurst] = useState<{ id: number; pieces: Piece[] } | null>(null)

  useEffect(() => {
    if (count === 0 || reduced) return
    setBurst({ id: count, pieces: makePieces() })
    const timer = setTimeout(() => setBurst(null), DURATION_MS)
    return () => clearTimeout(timer)
  }, [count, reduced])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[30%] z-[75] flex justify-center" aria-hidden="true">
      <AnimatePresence>
        {burst?.pieces.map((p, i) => (
          <motion.span
            key={`${burst.id}-${i}`}
            className="absolute h-[var(--stride-confetti-h)] w-[var(--stride-confetti-w)] rounded-[var(--stride-confetti-radius)]"
            style={{ backgroundColor: p.color }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.5 }}
            animate={{
              x: p.x,
              y: [0, p.y, p.y + 420],
              opacity: [1, 1, 0],
              rotate: p.rotate,
              scale: [0.5, 1.15, 0.85],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION_MS / 1000, delay: p.delay, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}
