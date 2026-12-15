import { useCallback, useEffect, useRef, useState } from 'react'
import './splash.css'
import { ru } from '../../content/ru'

const SPLASH_MS = 2500
const REDUCED_SPLASH_MS = 400
/** Длительность исчезновения; то же значение — в токене --stride-splash-leave. */
const LEAVE_MS = 280

/** Заставка OpenEyes: глаз смотрит по сторонам и фокусируется в центр; касание пропускает показ. */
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
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        event.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finish])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => onDoneRef.current(), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  return (
    <div
      className={leaving ? 'splash splash--leaving' : 'splash'}
      onPointerDown={finish}
    >
      <div className="splash-eye" aria-hidden="true">
        <span className="splash-orbit-ring" />
        <img className="splash-eye-iris" src="/icons/splash-eye-iris.png" alt="" decoding="sync" />
        <img className="splash-eye-frame" src="/icons/splash-eye-frame.png" alt="" decoding="sync" />
      </div>
      <div className="splash-title">{ru.appName}</div>
      <div className="splash-slogan">{ru.slogan}</div>
      <button
        type="button"
        className="splash-skip touch"
        aria-label={ru.common.skipSplash}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={finish}
      >
        {ru.common.skip}
      </button>
    </div>
  )
}
