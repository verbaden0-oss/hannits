import { motion } from 'framer-motion'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { Icon } from './Icon'

export interface ListRowProps {
  icon: LucideIcon
  /** Классы цвета плашки иконки, например `bg-accent/15 text-accent`. */
  iconTone: string
  title: string
  value?: string
  onPress: () => void
  /** Разделитель сверху — для всех строк, кроме первой. */
  divider?: boolean
}

/** Строка списка в стиле iOS Settings: иконка, название, значение и стрелка. */
export function ListRow({ icon, iconTone, title, value, onPress, divider = false }: ListRowProps) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      whileTap={m.press.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onPress()
      }}
      aria-label={value ? `${title}. ${value}` : title}
      className={['touch flex w-full items-center gap-1.5 py-1.5 text-left', divider ? 'row-separator' : ''].join(' ')}
    >
      <span className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', iconTone].join(' ')}>
        <Icon icon={icon} size={19} />
      </span>
      <span className={['min-w-0 line-clamp-2 text-body font-medium leading-snug', value ? 'max-w-[62%] shrink-0' : 'flex-1'].join(' ')}>{title}</span>
      {value && <span className="min-w-0 flex-1 truncate text-right text-caption text-label-secondary tabular-nums">{value}</span>}
      <Icon icon={ChevronRight} size={17} className="shrink-0 text-label-secondary/70" />
    </motion.button>
  )
}