import { useRef, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'

export interface FlipTileProps {
  /** Какая сторона видна: false — лицо, true — оборот. */
  flipped: boolean
  front: ReactNode
  back: ReactNode
  /** Подпись для экранного диктора (вся плитка — одна кнопка). */
  label: string
  onPress?: () => void
  /** Долгое нажатие (удержание 500–600 мс) для вызова совета Наставника или быстрого действия. */
  onLongPress?: () => void
  /** Плитка-переключатель (отметка привычки): aria-pressed = pressed ?? flipped. */
  toggle?: boolean
  /** Явное состояние aria-pressed, если отметка не переворачивает плитку на оборот. */
  pressed?: boolean
  /** CSS-цвет: оттенок оборота и акцентов внутри. */
  color?: string
  /** На всю ширину сетки (две колонки). */
  wide?: boolean
  /** Выше обычной — для плитки с текстом. */
  tall?: boolean
  /** Размер плитки: default (156px), tall (184px), compact (120px), mini (76px). */
  size?: 'default' | 'tall' | 'compact' | 'mini'
  /** Приглушённая плитка (не по плану). */
  muted?: boolean
  /** Кнопка в правом верхнем углу поверх плитки (например, «ещё»); вне основной кнопки — без вложенных кнопок. */
  corner?: ReactNode
}

/**
 * Плитка, которая переворачивается в 3D при нажатии: лицо — что сделать, оборот — что сделано.
 * При reduced-motion поворот заменяется сменой прозрачности.
 */
export function FlipTile({
  flipped,
  front,
  back,
  label,
  onPress,
  onLongPress,
  toggle = false,
  pressed,
  color,
  wide = false,
  tall = false,
  size,
  muted = false,
  corner,
}: FlipTileProps) {
  const m = useMotion()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isLongPressRef = useRef(false)
  const startPosRef = useRef<{ x: number; y: number } | null>(null)

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!onLongPress) return
    isLongPressRef.current = false
    startPosRef.current = { x: e.clientX, y: e.clientY }
    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true
      onLongPress()
    }, 550)
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!timerRef.current || !startPosRef.current) return
    const dx = Math.abs(e.clientX - startPosRef.current.x)
    const dy = Math.abs(e.clientY - startPosRef.current.y)
    if (dx > 8 || dy > 8) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const handlePointerUp = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const handleClick = (e: React.MouseEvent) => {
    if (isLongPressRef.current) {
      e.preventDefault()
      e.stopPropagation()
      isLongPressRef.current = false
      return
    }
    onPress?.()
  }

  const resolvedSize = size ?? (tall ? 'tall' : 'default')
  const heightClass =
    resolvedSize === 'mini'
      ? 'h-[max(var(--stride-tile-mini),calc(var(--stride-text-body-line)+var(--stride-text-caption-line)+var(--stride-space-4)))]'
      : resolvedSize === 'compact'
        ? 'h-[max(var(--stride-tile-compact),calc(var(--stride-text-body-line)*4.8))]'
        : resolvedSize === 'tall'
          ? 'h-[max(var(--stride-tile-tall),calc(var(--stride-text-body-line)*6.5))]'
          : 'h-[max(var(--stride-tile-height),calc(var(--stride-list-icon)+var(--stride-text-body-line)*2+var(--stride-text-caption-line)+var(--stride-space-4)+var(--stride-space-3)))]'
  const padClass =
    resolvedSize === 'mini'
      ? 'px-2 py-1.5'
      : resolvedSize === 'compact'
        ? 'p-1.5'
        : 'p-2'
  const style = (color ? { '--tile-color': color } : {}) as CSSProperties
  const face = `absolute inset-0 flex flex-col overflow-hidden rounded-tile ${padClass} backface-hidden`

  return (
    <motion.div layout="position" transition={m.spring} className={['relative', wide ? 'col-span-2' : '', muted ? 'saturate-50 [color:var(--stride-color-tile-caption)]' : ''].join(' ')} style={style}>
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={toggle ? (pressed ?? flipped) : undefined}
        whileTap={m.press.whileTap}
        transition={m.spring}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => {
          if (onLongPress) e.preventDefault()
        }}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onPress?.()
          }
        }}
        className={[
          'block w-full text-left perspective-[var(--stride-tile-perspective)] select-none',
          'cursor-pointer',
          heightClass,
        ].join(' ')}
      >
        <motion.div
          className="relative size-full transform-3d"
          initial={false}
          animate={{ rotateY: !m.reduced && flipped ? 180 : 0 }}
          transition={m.flip}
        >
          <motion.div
            className={[face, 'surface'].join(' ')}
            initial={false}
            animate={{ opacity: m.reduced && flipped ? 0 : 1 }}
            transition={m.flip}
            aria-hidden={flipped}
          >
            {front}
          </motion.div>
          <motion.div
            className={[face, 'tile-tint', m.reduced ? '' : 'rotate-y-180'].join(' ')}
            initial={false}
            animate={{ opacity: m.reduced && !flipped ? 0 : 1 }}
            transition={m.flip}
            aria-hidden={!flipped}
          >
            {back}
          </motion.div>
        </motion.div>
      </motion.div>
      {corner && <div className="absolute right-0 top-0 z-10">{corner}</div>}
    </motion.div>
  )
}
