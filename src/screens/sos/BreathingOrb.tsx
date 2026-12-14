import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { motion, type Transition } from 'framer-motion'
import { ru } from '../../content/ru'
import { haptic, hapticSelection } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { breathingPhase } from '../../engine/breathing'

/** Круг дыхания: 4 с вдох / 4 с задержка / 6 с выдох — те же границы, что в engine/breathing. */
const BREATH: Transition = { duration: 14, times: [0, 4 / 14, 8 / 14, 1], repeat: Infinity, ease: 'easeInOut' }

const tint = (color: string, share: number) => `color-mix(in srgb, ${color} ${share}%, transparent)`

/** Шар: глубокая середина под белое слово, светлый край, блик сверху и голубой отсвет снизу. */
const SPHERE: CSSProperties = {
  backgroundImage: [
    `radial-gradient(circle at 34% 16%, ${tint('var(--color-highlight)', 42)}, transparent 32%)`,
    `radial-gradient(circle at 70% 100%, ${tint('var(--stride-color-ring-blue)', 75)}, transparent 46%)`,
    'radial-gradient(circle closest-side, var(--stride-color-orb-to) 56%, var(--stride-color-orb-from))',
  ].join(', '),
  boxShadow: [
    `0 0 var(--stride-space-4) ${tint('var(--stride-color-orb-from)', 45)}`,
    `inset 0 0 var(--stride-space-3) ${tint('var(--color-highlight)', 20)}`,
  ].join(', '),
}

/** Сияние вокруг шара: плавно тает к краю. */
const AURA: CSSProperties = {
  backgroundImage: `radial-gradient(circle closest-side, ${tint('var(--color-accent)', 34)} 70%, transparent)`,
}

/** Место под шар: забирает всю свободную высоту шага. */
export function OrbSpace({ size = 'var(--stride-timer-size)', className = '', children }: { size?: string; className?: string; children: ReactNode }) {
  return (
    <div className={['flex flex-1 items-center justify-center py-1', className].join(' ')}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        {children}
      </div>
    </div>
  )
}

function OrbLayer({ low, still, fade = false, className, style }: {
  low: number
  still?: number
  /** На выдохе слой ещё и бледнеет. */
  fade?: boolean
  className: string
  style?: CSSProperties
}) {
  const m = useMotion()
  const shape = ['absolute rounded-full', className].join(' ')
  if (m.reduced) return <span className={shape} style={style} />
  if (still !== undefined) {
    return <motion.span className={shape} style={style} initial={false} animate={{ scale: still }} transition={m.springGentle} />
  }
  const dim = fade ? 0.35 : 1
  return (
    <motion.span
      className={[shape, 'will-change-transform'].join(' ')}
      style={style}
      initial={{ scale: low, opacity: dim }}
      animate={{ scale: [low, 1, 1, low], opacity: [dim, 1, 1, dim] }}
      transition={BREATH}
    />
  )
}

export interface BreathingOrbProps {
  /** Размер шара на выдохе, на вдохе — 1. */
  low?: number
  /** Постоянный размер вместо дыхания. */
  still?: number
  /** Тонкая орбита вокруг шара; внутри циферблата не нужна. */
  orbit?: boolean
  /** Что стоит в центре: слово фазы или значок. Не сжимается вместе с шаром. */
  children?: ReactNode
}

/** Дышащий шар «Серфинга тяги»: мягкая сфера в ореоле. При prefers-reduced-motion стоит на месте. */
export function BreathingOrb({ low = 0.7, still, orbit = true, children }: BreathingOrbProps) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {orbit && (
          <OrbLayer low={(low + 1) / 2} still={still === undefined ? undefined : 1} fade className="inset-0 border border-ring-blue/30 bg-ring-blue/5" />
        )}
        <OrbLayer low={low} still={still} fade className="inset-0" style={AURA} />
        <OrbLayer low={low} still={still} className="inset-[7%] bg-accent/10" />
        <OrbLayer low={low} still={still} className="inset-[14%]" style={SPHERE} />
      </div>
      {children !== undefined && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-highlight">{children}</div>
      )}
    </>
  )
}

/** Слово фазы: меняется вместе с шаром, каждая смена отдаётся лёгкой вибрацией. */
export function BreathWord({ className }: { className: string }) {
  const m = useMotion()
  const [phase, setPhase] = useState(0)
  const prevPhaseRef = useRef<number | null>(null)
  useEffect(() => {
    const started = Date.now()
    const tick = () => {
      const next = breathingPhase(Date.now() - started)
      if (prevPhaseRef.current === null) {
        prevPhaseRef.current = next
      } else if (prevPhaseRef.current !== next) {
        prevPhaseRef.current = next
        if (next === 0) haptic('light')
        else if (next === 1) hapticSelection()
        else haptic('medium')
      }
      setPhase(next)
    }
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [])
  return (
    <span className={className} aria-live="off">
      <motion.span key={phase} className="block" variants={m.fade} initial="initial" animate="animate" transition={m.springGentle}>
        {ru.sos.breathePhases[phase]}
      </motion.span>
    </span>
  )
}
