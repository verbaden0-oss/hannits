import { useEffect, useRef } from 'react'
import './splash.css'
import { ru } from '../../content/ru'
import { today } from '../../engine/dates'
import { readRaw, writeRaw } from '../../state/local'

const SPLASH_KEY = 'stride:splash-day'
const SPLASH_MS = 1200

export function splashSeenToday(): boolean {
  return readRaw(SPLASH_KEY) === today()
}

export function rememberSplash(): void {
  writeRaw(SPLASH_KEY, today())
}

/** Сплэш: три концентрических кольца замыкаются по очереди, логотип «вдыхает». Касание пропускает анимацию. */
export function Splash({ onDone }: { onDone: () => void }) {
  const done = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!done.current) {
        done.current = true
        rememberSplash()
        onDone()
      }
    }, SPLASH_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      className="splash"
      onPointerDown={() => {
        if (!done.current) {
          done.current = true
          rememberSplash()
          onDone()
        }
      }}
    >
      {/* Три концентрических кольца, как на иконке и на «Сегодня»: дорожка + дуга, замыкаются по очереди. */}
      <svg className="splash-rings" viewBox="0 0 120 120" aria-hidden="true">
        {(['red', 'green', 'blue'] as const).map((color, i) => (
          <g key={color} className={`ring-${color}`}>
            <circle className="splash-track" cx="60" cy="60" r={52 - i * 15} />
            <circle className="splash-ring" cx="60" cy="60" r={52 - i * 15} pathLength="1" />
          </g>
        ))}
      </svg>
      <div className="splash-title">{ru.appName}</div>
      <div className="splash-slogan">{ru.slogan}</div>
    </div>
  )
}
