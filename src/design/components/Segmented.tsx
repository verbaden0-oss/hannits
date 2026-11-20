import { useId } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { haptic } from '../haptics'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
}

/** Сегментированный переключатель iOS: подложка переезжает пружиной. */
export function Segmented<T extends string>({ options, value, onChange, label }: SegmentedProps<T>) {
  const m = useMotion()
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-button bg-fill p-[var(--stride-control-inset)]">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.label}
            onClick={() => {
              if (!active) haptic()
              onChange(option.value)
            }}
            className="touch relative flex-1 rounded-[var(--stride-radius-segment)] px-1 text-caption font-semibold"
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={m.spring}
                className="absolute inset-0 rounded-[var(--stride-radius-segment)] bg-card shadow-sm"
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
