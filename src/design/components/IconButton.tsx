import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { Icon } from './Icon'

type Tone = 'accent' | 'muted' | 'danger'

export interface IconButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onAnimationEnd' | 'onTransitionEnd' | 'onDragStart' | 'onDrag' | 'onDragEnd' | 'aria-label' | 'children'
  > {
  icon: LucideIcon
  /** Подпись для скринридера: текста на кнопке нет. */
  label: string
  tone?: Tone
  iconSize?: number
  iconClassName?: string
  /** Поверх круга: точка-индикатор. */
  badge?: ReactNode
}

const tones: Record<Tone, string> = {
  accent: 'bg-accent-soft text-accent',
  muted: 'bg-fill text-label-secondary',
  danger: 'bg-danger/12 text-danger',
}

/** Круглая кнопка-иконка «Орбиты»: видимый круг 36, зона касания 44. Шапки экранов, действия карточек. */
export function IconButton({ icon, label, tone = 'accent', iconSize = 19, iconClassName, badge, className = '', onClick, type = 'button', ...rest }: IconButtonProps) {
  const m = useMotion()
  return (
    <motion.button
      type={type}
      whileTap={rest.disabled ? undefined : m.pressIcon.whileTap}
      transition={m.spring}
      aria-label={label}
      onClick={(event) => {
        haptic()
        onClick?.(event)
      }}
      className={['touch relative flex shrink-0 items-center justify-center', className].join(' ')}
      {...rest}
    >
      <span className={['control-soft flex size-[var(--stride-icon-button)] items-center justify-center rounded-full', tones[tone]].join(' ')}>
        <Icon icon={icon} size={iconSize} className={iconClassName} />
      </span>
      {badge}
    </motion.button>
  )
}
