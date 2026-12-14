import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { hapticSelection } from '../haptics'

export interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
  /** id пояснения под строкой — его прочитает скринридер. */
  describedBy?: string
  /** Текст строки слева от тумблера — тогда вся строка становится одной кнопкой (как в iOS Settings). */
  children?: ReactNode
}

/** Тумблер iOS (UISwitch 51×31): бегунок переезжает пружиной, зона касания ≥ 44. С текстом — строка-тумблер целиком. */
export function Toggle({ checked, onChange, label, disabled, describedBy, children }: ToggleProps) {
  const m = useMotion()
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      whileTap={m.pressSoft.whileTap}
      transition={m.spring}
      onClick={() => {
        hapticSelection()
        onChange(!checked)
      }}
      className={children !== undefined ? 'touch flex w-full items-center justify-between gap-2' : 'touch flex shrink-0 items-center justify-end'}
    >
      {children !== undefined && <span className="text-body">{children}</span>}
      <span
        className={[
          'relative flex shrink-0 h-[var(--stride-toggle-height)] w-[var(--stride-toggle-width)] items-center rounded-full p-[var(--stride-control-inset)] transition-colors duration-200',
          checked ? 'justify-end bg-accent control-toggle-on' : 'justify-start bg-toggle-off control-track',
        ].join(' ')}
      >
        <motion.span layout transition={m.springSnappy} className="size-[var(--stride-toggle-knob)] rounded-full bg-knob shadow-md" />
      </span>
    </motion.button>
  )
}
