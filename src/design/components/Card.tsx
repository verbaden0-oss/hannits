import type { HTMLAttributes } from 'react'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Отступ внутри карточки (шаг 8: 16 / 24 / 32). */
  padding?: 1 | 2 | 3 | 4
}

const paddingClass: Record<NonNullable<CardProps['padding']>, string> = {
  1: 'p-1',
  2: 'p-2',
  3: 'p-3',
  4: 'p-4',
}

/** Карточка: скругление 20, материал surface (цвет card, волосок-граница, мягкая тень) — в обеих темах из токенов. */
export function Card({ padding = 2, className = '', children, ...rest }: CardProps) {
  return (
    <div className={['surface rounded-card', paddingClass[padding], className].join(' ')} {...rest}>
      {children}
    </div>
  )
}
