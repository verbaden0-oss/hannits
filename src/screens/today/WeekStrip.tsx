import { ru } from '../../content/ru'
import { Ring } from '../../design/components'
import type { WeekDay } from '../../engine/history'

/** Полоса недели: как прошёл каждый день с понедельника — маленькое кольцо привычек под днём. */
export function WeekStrip({ days }: { days: WeekDay[] }) {
  return (
    <ul className="grid grid-cols-7 gap-0.5" aria-label={ru.today.weekLabel}>
      {days.map((d) => {
        const label = ru.weekdaysShort[d.weekday - 1]
        return (
          <li key={d.date} className="flex flex-col items-center gap-0.5" aria-label={ru.today.weekDay(label, d.future ? null : d.ratio)}>
            <span
              className={[
                'text-caption tabular-nums',
                d.isToday ? 'font-bold text-accent' : 'font-medium text-label-secondary',
              ].join(' ')}
              aria-hidden="true"
            >
              {label}
            </span>
            <span className={d.future ? 'opacity-40' : ''} aria-hidden="true">
              <Ring
                value={{ ratio: d.future ? 0 : (d.ratio ?? 0), hasPlan: d.ratio !== null, color: 'var(--color-ring-red)' }}
                size="var(--stride-week-ring)"
                stroke={26}
              />
            </span>
          </li>
        )
      })}
    </ul>
  )
}
