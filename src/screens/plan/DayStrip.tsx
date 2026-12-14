import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ru } from '../../content/ru'
import { hapticSelection } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { AgendaStripDay } from '../../engine/agenda'
import { today, weekday } from '../../engine/dates'

export interface DayStripProps {
  /** Понедельник выбранной недели: вокруг него построена лента. */
  start: string
  days: readonly AgendaStripDay[]
  selectedDate: string
  onSelect: (date: string) => void
}

/** Прокручиваемая лента дней «Плана»: выбранный день всегда приезжает в центр. */
export function DayStrip({ start, days, selectedDate, onSelect }: DayStripProps) {
  const m = useMotion()
  const stripRef = useRef<HTMLDivElement>(null)
  const shownStart = useRef<string | null>(null)
  const currentDay = today()

  useEffect(() => {
    const strip = stripRef.current
    const button = strip?.querySelector<HTMLElement>(`[data-date="${selectedDate}"]`)
    if (!strip || !button) return
    const left = Math.max(0, button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2)
    // При смене недели дни под пальцем уже другие — переезжаем сразу, без ложной прокрутки.
    const smooth = shownStart.current === start && !m.reduced
    strip.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' })
    shownStart.current = start
  }, [start, selectedDate, m.reduced])

  return (
    <div
      ref={stripRef}
      onWheel={(event) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY
      }}
      className="agenda-filter-scroll edge-fade relative flex snap-x gap-1 overflow-x-auto px-0.5 py-1"
    >
      {days.map(({ date, openCount }) => {
        const active = date === selectedDate
        const isToday = date === currentDay
        return (
          <motion.button
            key={date}
            type="button"
            data-date={date}
            whileTap={m.press.whileTap}
            transition={m.spring}
            onClick={() => {
              hapticSelection()
              onSelect(date)
            }}
            aria-pressed={active}
            aria-current={isToday ? 'date' : undefined}
            className={[
              'agenda-strip-day touch flex snap-center flex-col items-center justify-center gap-0.5 rounded-button py-1 transition-colors',
              active ? 'bg-accent text-on-accent accent-glow' : isToday ? 'bg-accent-soft text-accent' : 'text-label',
            ].join(' ')}
          >
            <span className={['text-tab-label font-medium', active || isToday ? '' : 'text-label-secondary'].join(' ')}>
              {ru.weekdaysShort[weekday(date) - 1]}
            </span>
            <span className="text-body font-semibold leading-tight tabular-nums">{Number(date.slice(-2))}</span>
            {openCount > 0 ? (
              <span
                className={[
                  'inline-flex min-h-2 min-w-2 items-center justify-center rounded-full px-0.5 text-tab-label font-bold tabular-nums',
                  active ? 'bg-on-accent/25 text-on-accent' : 'bg-accent/15 text-accent',
                ].join(' ')}
              >
                {openCount}
              </span>
            ) : (
              <span className="min-h-2" aria-hidden="true" />
            )}
          </motion.button>
        )
      })}
    </div>
  )
}
