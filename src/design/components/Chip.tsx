import type { ButtonHTMLAttributes } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { hapticSelection } from '../haptics'

export interface ChipProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onAnimationEnd' | 'onTransitionEnd' | 'onDragStart' | 'onDrag' | 'onDragEnd'
  > {
  selected?: boolean
}

/**
 * Чип — полностью круглый (SPEC): выбор якоря, вариантов, категорий.
 * Как в iOS: видимая «таблетка» компактная (--stride-chip-height), а зона касания вокруг неё — 44 px.
 */
export function Chip({ selected = false, className = '', children, ...rest }: ChipProps) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.press.whileTap}
      onTapStart={() => hapticSelection()}
      aria-pressed={selected}
      transition={m.spring}
      className={['touch inline-flex shrink-0 items-center justify-center font-medium', className].join(' ')}
      {...rest}
    >
      <span
        className={[
          'inline-flex h-[var(--stride-chip-height)] items-center rounded-full px-2 transition-colors duration-200',
          selected ? 'bg-accent text-on-accent control-primary' : 'bg-fill text-label control-soft',
        ].join(' ')}
      >
        {children}
      </span>
    </motion.button>
  )
}
