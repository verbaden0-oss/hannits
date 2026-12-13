import { useCallback, useEffect, useRef, useState } from 'react'
import './splash.css'
import { ru } from '../../content/ru'

const SPLASH_MS = 2400
const REDUCED_SPLASH_MS = 400
/** Длительность исчезновения; то же значение — в токене --stride-splash-leave. */
const LEAVE_MS = 280

/** Заставка с выбранными открытыми дугами; касание пропускает показ. */
export function Splash({ onDone }: { onDone: () => void }) {
  const done = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const [leaving, setLeaving] = useState(false)

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    setLeaving(true)
  }, [])

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const timer = window.setTimeout(finish, reducedMotion ? REDUCED_SPLASH_MS : SPLASH_MS)
    return () => clearTimeout(timer)
  }, [finish])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => onDoneRef.current(), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  return (
    <div className={leaving ? 'splash splash--leaving' : 'splash'} onPointerDown={finish}>
      <svg className="splash-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="splash-arc splash-arc--coral"
          d="M17.1 44.6A21.8 21.8 0 1 1 47.6 15.8"
          pathLength="1"
        />
        <path
          className="splash-arc splash-arc--green"
          d="M13.4 31.4A18.7 18.7 0 0 1 48.7 24"
          pathLength="1"
        />
        <path
          className="splash-arc splash-arc--cyan"
          d="M21.1 48.1A18.7 18.7 0 0 0 50 34.5"
          pathLength="1"
        />
        <circle className="splash-dot" cx="49.1" cy="14.7" r="4.2" />
      </svg>
      <div className="splash-title">{ru.appName}</div>
      <div className="splash-slogan">{ru.slogan}</div>
    </div>
  )
}
