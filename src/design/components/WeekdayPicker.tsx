import type { Weekday } from '../../db/types'
import { ru } from '../../content/ru'
import { Chip } from './Chip'

const ALL: Weekday[] = [1, 2, 3, 4, 5, 6, 7]

export interface WeekdayPickerProps {
  value: Weekday[]
  onChange: (days: Weekday[]) => void
}

function same(a: readonly Weekday[], b: readonly Weekday[]): boolean {
  return a.length === b.length && a.every((d) => b.includes(d))
}

/** Дни недели: семь кружков и быстрые пресеты. */
export function WeekdayPicker({ value, onChange }: WeekdayPickerProps) {
  const toggle = (day: Weekday) => {
    const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day]
    onChange(next.sort((a, b) => a - b))
  }
  const presets: { label: string; days: Weekday[] }[] = [
    { label: ru.weekdaysPresets.every, days: ALL },
    { label: ru.weekdaysPresets.weekdays, days: [1, 2, 3, 4, 5] },
    { label: ru.weekdaysPresets.weekend, days: [6, 7] },
  ]
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-0.5">
        {ALL.map((day) => {
          const on = value.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={ru.weekdaysLong[day - 1]}
              onClick={() => toggle(day)}
              className={[
                'touch flex size-[var(--stride-touch)] items-center justify-center rounded-full text-caption font-semibold transition-colors',
                on ? 'bg-accent text-on-accent control-primary' : 'bg-fill text-label-secondary control-soft',
              ].join(' ')}
            >
              {ru.weekdaysShort[day - 1]}
            </button>
          )
        })}
      </div>
      <div className="no-scrollbar flex gap-1 overflow-x-auto">
        {presets.map((p) => (
          <Chip
            key={p.label}
            selected={same(value, p.days)}
            onClick={() => onChange(p.days)}
            className="shrink-0 whitespace-nowrap text-caption"
          >
            {p.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
