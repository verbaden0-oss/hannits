import type { LucideIcon } from 'lucide-react'

export interface IconProps {
  icon: LucideIcon
  /** Размер в px, по умолчанию 24. */
  size?: number
  /** Толщина линии, по умолчанию 2. */
  strokeWidth?: number
  className?: string
}

/** Иконка в стиле SF Symbols: толщина линии 2 (SPEC). */
export function Icon({ icon: IconComponent, size = 24, strokeWidth = 2, className }: IconProps) {
  return <IconComponent size={size} strokeWidth={strokeWidth} className={['shrink-0', className].filter(Boolean).join(' ')} aria-hidden="true" />
}
