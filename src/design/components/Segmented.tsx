import { useId } from 'react'
import { motion } from 'framer-motion'
import { useMotion } from '../motion'
import { hapticSelection } from '../haptics'
import './Segmented.css'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  /** Для четырёх разделов плана — два ряда, если подписи не помещаются в один. */
  wrapAtLarge?: boolean
}

/** Сегментированный переключатель iOS: подложка переезжает пружиной. */
export function Segmented<T extends string>({ options, value, onChange, label, wrapAtLarge }: SegmentedProps<T>) {
  const m = useMotion()
  const id = useId()
  const responsive = wrapAtLarge && options.length === 4
  const group = (
    <div
      role="radiogroup"
      aria-label={label}
      className={['control-track rounded-full bg-fill p-0.5', responsive ? 'grid grid-cols-4' : 'flex'].join(' ')}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <motion.button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.label}
            tabIndex={active ? 0 : -1}
            whileTap={m.pressSoft.whileTap}
            transition={m.spring}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const index = options.findIndex((item) => item.value === option.value)
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                  ? (index - 1 + options.length) % options.length
                  : (index + 1) % options.length
              const selected = options[next]
              if (!selected) return
              onChange(selected.value)
              const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
              buttons?.[next]?.focus()
            }}
            onClick={() => {
              if (!active) hapticSelection()
              onChange(option.value)
            }}
            className={[
              'touch relative min-w-0 flex-1 rounded-full px-0.5 py-0.5 text-caption font-semibold transition-colors duration-200',
              responsive ? 'whitespace-nowrap' : 'whitespace-normal break-words',
              active ? 'text-segment-label' : 'text-label-secondary',
            ].join(' ')}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={m.springSnappy}
                className="absolute inset-0 rounded-full bg-segment-active control-segment"
              />
            )}
            <span className="relative">{option.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
  return responsive ? <div className="stride-sections text-caption">{group}</div> : group
}
