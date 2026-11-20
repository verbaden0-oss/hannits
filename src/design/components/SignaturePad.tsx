import { useEffect, useRef, useState } from 'react'
import { ru } from '../../content/ru'

export interface SignaturePadProps {
  /** Подпись как data URL (PNG) или null, если холст пуст. */
  onChange: (dataUrl: string | null) => void
  label: string
}

/** Подпись пальцем: холст с указателем, цвет линии — из темы. */
export function SignaturePad({ onChange, label }: SignaturePadProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(true)

  const initCanvas = () => {
    const el = canvas.current
    if (!el) return
    const ratio = window.devicePixelRatio || 1
    const w = el.clientWidth || 300
    const h = el.clientHeight || 160
    el.width = w * ratio
    el.height = h * ratio
    const ctx = el.getContext('2d')
    if (!ctx) return
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = getComputedStyle(el).color
  }

  useEffect(() => {
    initCanvas()
  }, [])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const clear = () => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    ctx.clearRect(0, 0, el.width, el.height)
    setEmpty(true)
    onChange(null)
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <canvas
          ref={canvas}
          aria-label={label}
          className="block h-[var(--stride-signature-height)] w-full touch-none rounded-card border border-dashed border-separator bg-card text-label"
          onPointerDown={(e) => {
            const el = e.currentTarget
            if (el.width === 0 || el.height === 0) initCanvas()
            const ctx = el.getContext('2d')
            if (!ctx) return
            el.setPointerCapture(e.pointerId)
            drawing.current = true
            const p = point(e)
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + 0.1, p.y + 0.1)
            ctx.stroke()
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return
            const ctx = e.currentTarget.getContext('2d')
            if (!ctx) return
            const p = point(e)
            ctx.lineTo(p.x, p.y)
            ctx.stroke()
          }}
          onPointerUp={(e) => {
            if (!drawing.current) return
            drawing.current = false
            setEmpty(false)
            onChange(e.currentTarget.toDataURL('image/png'))
          }}
          onPointerCancel={() => {
            drawing.current = false
          }}
        />
        {empty && (
          <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-caption text-label-secondary">
            {label}
          </span>
        )}
      </div>
      {!empty && (
        <button type="button" onClick={clear} className="touch self-end text-body text-accent">
          {ru.common.clear}
        </button>
      )}
    </div>
  )
}
