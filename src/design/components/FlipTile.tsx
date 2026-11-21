import type { CSSProperties, ReactNode } from 'react'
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
  const resolvedSize = size ?? (tall ? 'tall' : 'default')
  const heightClass =
    resolvedSize === 'mini'
      ? 'h-[var(--stride-tile-mini)]'
      : resolvedSize === 'compact'
        ? 'h-[var(--stride-tile-compact)]'
        : resolvedSize === 'tall'
          ? 'h-[var(--stride-tile-tall)]'
          : 'h-[var(--stride-tile-height)]'
  const padClass =
    resolvedSize === 'mini'
      ? 'px-2 py-1.5'
      : resolvedSize === 'compact'
        ? 'p-1.5'
        : 'p-2'
  const style = (color ? { '--tile-color': color } : {}) as CSSProperties
  const face = `absolute inset-0 flex flex-col overflow-hidden rounded-tile ${padClass} backface-hidden`

  return (
    <motion.div layout="position" transition={m.spring} className={['relative', wide ? 'col-span-2' : '', muted ? 'opacity-60' : ''].join(' ')} style={style}>
      <motion.button
        type="button"
        aria-label={label}
        aria-pressed={toggle ? (pressed ?? flipped) : undefined}
        whileTap={m.press.whileTap}
        transition={m.spring}
        onClick={onPress}
        className={[
          'block w-full text-left perspective-[var(--stride-tile-perspective)]',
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
      </motion.button>
      {corner && <div className="absolute right-0 top-0 z-10">{corner}</div>}
    </motion.div>
  )
}
