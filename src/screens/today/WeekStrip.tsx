import { useId, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon } from '../../design/components'
import type { WeekDay } from '../../engine/history'

/**
 * Полоса недели «Орбиты»: дни-пилюли с понедельника, сегодня залито акцентом.
 * Под числом — тонкая полоска: какая доля привычек дня сделана.
 */
export function WeekStrip({ days }: { days: WeekDay[] }) {
  const [expanded, setExpanded] = useState(false)
  const weekId = useId()
  return (
    <div className="row-separator">
      <Button
        size="small"
        variant="ghost"
        className="w-full"
        aria-expanded={expanded}
        aria-controls={weekId}
        onClick={() => setExpanded((open) => !open)}
      >
        {ru.today.weekLabel}
        <Icon icon={expanded ? ChevronUp : ChevronDown} size={16} />
      </Button>
      <ul id={weekId} hidden={!expanded} className={expanded ? 'grid grid-cols-7 gap-0.5' : undefined} aria-label={ru.today.weekLabel}>
        {days.map((d) => {
          const label = ru.weekdaysShort[d.weekday - 1]
          const date = `${ru.weekdaysLong[d.weekday - 1]}, ${Number(d.date.slice(8))}`
          const ratio = d.future ? 0 : Math.max(0, Math.min(1, d.ratio ?? 0))
          return (
            <li
              key={d.date}
              className={[
                'flex flex-col items-center gap-0.5 rounded-button px-0.5 py-1',
                d.isToday ? 'bg-accent text-on-accent accent-glow' : '',
                d.future ? 'opacity-50' : '',
              ].join(' ')}
              aria-current={d.isToday ? 'date' : undefined}
              aria-label={d.future ? date : ru.today.weekDay(date, d.ratio)}
            >
              <span className={['text-caption font-medium', d.isToday ? '' : 'text-label-secondary'].join(' ')} aria-hidden="true">
                {label}
              </span>
              <span className="text-caption font-bold tabular-nums" aria-hidden="true">
                {Number(d.date.slice(8))}
              </span>
              <span
                className={['h-[var(--stride-progress-height)] w-3/5 overflow-hidden rounded-full', d.isToday ? 'bg-on-accent/25' : 'bg-fill'].join(' ')}
                aria-hidden="true"
              >
                {d.ratio !== null && (
                  <span
                    className={['block h-full rounded-full', d.isToday ? 'bg-on-accent' : 'bg-accent'].join(' ')}
                    style={{ width: `${ratio * 100}%` }}
                  />
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
