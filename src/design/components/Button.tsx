import type { ButtonHTMLAttributes } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { haptic } from '../haptics'

export interface ButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onAnimationEnd' | 'onTransitionEnd' | 'onDragStart' | 'onDrag' | 'onDragEnd'
  > {
  variant?: 'primary' | 'secondary' | 'ghost'
}

const styles: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-accent text-on-accent accent-glow',
  secondary: 'bg-accent-soft text-accent',
  ghost: 'text-accent',
}

/** Кнопка «Орбиты»: пилюля, главная — акцентная со свечением; минимум 50, растёт под текст, зона касания ≥ 44. */
export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonProps) {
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
        'touch inline-flex min-h-[var(--stride-button-height)] shrink-0 items-center justify-center gap-1 rounded-full px-3 py-1',
        'select-none text-center text-body font-semibold whitespace-normal break-words active:opacity-80 disabled:opacity-40 disabled:pointer-events-none [&>svg]:shrink-0',
        styles[variant],
        className,
      ].join(' ')}
      {...rest}
    />
  )
}
