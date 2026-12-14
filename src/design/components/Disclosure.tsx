import { motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { haptic } from '../haptics'
import { useMotion } from '../motion'
import { Icon } from './Icon'

export interface DisclosureProps {
  open: boolean
  onToggle: () => void
  /** Текст кнопки; у compact — только подпись для скринридера. */
  label: string
  /** id раскрываемого блока. */
  controls?: string
  /** Круглая стрелка справа от заголовка секции вместо строки во всю ширину. */
  compact?: boolean
}

/** Раскрытие блока: строка во всю ширину или круглая стрелка у заголовка. Стрелка поворачивается пружиной. */
export function Disclosure({ open, onToggle, label, controls, compact = false }: DisclosureProps) {
  const m = useMotion()
  const chevron = (
    <span className="control-soft flex size-[var(--stride-step-dot)] shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
      <motion.span className="flex" initial={false} animate={{ rotate: open ? 180 : 0 }} transition={m.springSnappy}>
        <Icon icon={ChevronDown} size={17} />
      </motion.span>
    </span>
  )
  return (
    <motion.button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={compact ? label : undefined}
      whileTap={compact ? m.pressIcon.whileTap : m.pressSoft.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        onToggle()
      }}
      className={
        compact
          ? 'touch flex shrink-0 items-center justify-center'
          : 'touch surface flex min-h-[var(--stride-button-height)] w-full items-center justify-between gap-1 rounded-card px-2 py-1 text-left text-body font-semibold'
      }
    >
      {!compact && <span className="min-w-0 break-words">{label}</span>}
      {chevron}
    </motion.button>
  )
}
