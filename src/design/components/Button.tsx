import type { ButtonHTMLAttributes } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { haptic } from '../haptics'

export interface ButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onAnimationEnd' | 'onTransitionEnd' | 'onDragStart' | 'onDrag' | 'onDragEnd'
  > {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive'
  /** small — действие внутри карточки или строки: мельче текст, высота 44. */
  size?: 'default' | 'small'
}

const styles: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-accent text-on-accent control-primary',
  secondary: 'bg-accent-soft text-accent control-soft disabled:opacity-40',
  ghost: 'text-accent disabled:opacity-40',
  danger: 'bg-danger/12 text-danger control-soft disabled:opacity-40',
  destructive: 'bg-danger text-on-accent disabled:opacity-40',
}

const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
  default: 'min-h-[var(--stride-button-height)] px-3 py-1 text-body',
  small: 'min-h-[var(--stride-touch)] px-2 py-0.5 text-caption',
}

/** Кнопка «Орбиты»: пилюля, главная — акцентная со свечением; минимум 50, растёт под текст, зона касания ≥ 44. */
export function Button({ variant = 'primary', size = 'default', className = '', type = 'button', ...rest }: ButtonProps) {
  const m = useMotion()
  return (
    <motion.button
      type={type}
      whileTap={rest.disabled ? undefined : m.press.whileTap}
      onTapStart={() => {
        if (!rest.disabled) haptic()
      }}
      transition={m.spring}
      className={[
        'touch inline-flex shrink-0 items-center justify-center gap-1 rounded-full',
        'select-none text-center font-semibold whitespace-normal break-words active:opacity-80 disabled:pointer-events-none [&>svg]:shrink-0',
        sizes[size],
        styles[variant],
        className,
      ].join(' ')}
      {...rest}
    />
  )
}
