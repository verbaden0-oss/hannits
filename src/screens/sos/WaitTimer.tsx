import { useEffect, useRef, useState } from 'react'
import { ru } from '../../content/ru'
import { OrbitDial } from '../../design/components'
import { hapticSuccess, playCompletionChime } from '../../design/haptics'
import { BreathWord, BreathingOrb, OrbSpace } from './BreathingOrb'

/** Таймер ожидания спада волны: шар дышит внутри циферблата, дуга тает вместе со временем. */
export function WaitTimer({ minutes, onDone }: { minutes: number; onDone: () => void }) {
  const total = minutes * 60
  const [left, setLeft] = useState(total)
  const done = useRef(false)
  useEffect(() => {
    done.current = false
    setLeft(total)
    const started = Date.now()
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000)
      const rest = Math.max(0, total - elapsed)
      setLeft(rest)
      if (rest === 0 && !done.current) {
        done.current = true
        clearInterval(id)
        hapticSuccess()
        playCompletionChime()
        onDone()
      }
    }, 250)
    return () => clearInterval(id)
  }, [total, onDone])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  const time = `${mm}:${ss}`
  return (
    <OrbSpace size="var(--stride-timer-size)">
      {/* Шар сжимается слабее, чем на шаге дыхания: белые цифры всегда остаются на нём. */}
      <BreathingOrb low={0.82} orbit={false} />
      <div className="absolute inset-0" role="timer" aria-live="off">
        <OrbitDial
          size="100%"
          main={{ ratio: left / total, hasPlan: true, color: 'var(--color-accent)' }}
          label={ru.sos.timeLeft(time)}
          center={
            <span className="flex flex-col items-center gap-0.5 text-highlight">
              <BreathWord className="text-[length:min(var(--stride-text-body),calc(var(--stride-timer-size)*0.085))] font-semibold leading-none" />
              <span className="text-[length:min(var(--stride-text-large-title),calc(var(--stride-timer-size)*0.16))] font-bold leading-none tabular-nums">{time}</span>
            </span>
          }
        />
      </div>
    </OrbSpace>
  )
}
