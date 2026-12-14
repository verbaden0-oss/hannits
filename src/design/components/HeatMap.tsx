import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import { IconButton } from './IconButton'

export interface HeatDay {
  date: string
  /** 0..1 — доля выполненного; null — ничего не было запланировано (или день ещё не наступил). */
  value: number | null
  /** День в будущем — не выбирается. */
  future?: boolean
}

export interface HeatMapProps {
  /** Дни подряд, первый — понедельник. */
  days: HeatDay[]
  label: string
  /** Растянуть недели на всю ширину (крупные клетки); без него — мелкие клетки и прокрутка вбок. */
  stretch?: boolean
  /** Кнопка рядом с выбором даты, например «Весь год». */
  action?: ReactNode
}

/** Соседи определяются по календарю карты, включая дни без плана. Даты в будущем не участвуют. */
export function heatSelection(days: readonly HeatDay[], selection?: string) {
  const available = days.filter((day) => !day.future)
  const max = available.at(-1)?.date
  // До первого выбора показываем сегодняшний день. Пустая строка — поле очищено вручную.
  const date = selection ?? max
  const index = available.findIndex((day) => day.date === date)
  const selectedDay = index < 0 ? undefined : available[index]
  const formatted = date && max ? formatDate(date, Number(max.slice(0, 4))) : ''
  const status = selectedDay
    ? selectedDay.value === null
      ? ru.progress.heatSelectedNone(formatted)
      : ru.progress.heatSelected(formatted, `${Math.round(selectedDay.value * 100)}%`)
    : date && max ? ru.progress.heatOutside(formatted) : ru.progress.heatHint
  return {
    min: available[0]?.date,
    max,
    selectedDay,
    previous: index > 0 ? available[index - 1].date : undefined,
    next: index >= 0 ? available[index + 1]?.date : undefined,
    status,
  }
}

function cellColor(value: number | null): string {
  if (value === null) return 'var(--color-fill)'
  if (value <= 0) return 'color-mix(in srgb, var(--color-accent) 12%, var(--color-fill))'
  const pct = Math.round(25 + value * 75)
  return `color-mix(in srgb, var(--color-accent) ${pct}%, transparent)`
}

/**
 * Календарная тепловая карта: колонки — недели, строки — дни (пн сверху).
 * Ячейки — не кнопки: касание в любом месте сетки выбирает ближайший день
 * (у пальца нет точности 12 px, а 371 кнопка мешала экранному чтецу).
 */
export function HeatMap({ days, label, stretch = false, action }: HeatMapProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const selectedCell = useRef<HTMLSpanElement>(null)
  const [date, setDate] = useState<string>()
  const statusId = useId()
  const dateId = useId()
  const { min, max, selectedDay, previous, next, status } = heatSelection(days, date)

  // Двигаем только горизонтальную ленту, сохраняя позицию экрана и фокус на кнопке.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || stretch) return
    const cell = selectedCell.current
    if (!cell) {
      el.scrollLeft = el.scrollWidth
      return
    }
    const view = el.getBoundingClientRect()
    const rect = cell.getBoundingClientRect()
    if (rect.left < view.left + rect.width || rect.right > view.right - rect.width) {
      el.scrollLeft += rect.left - view.left - (view.width - rect.width) / 2
    }
  }, [stretch, days.length, selectedDay?.date])

  const weeks: HeatDay[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))

  const pick = (e: MouseEvent<HTMLDivElement>) => {
    const cells = grid.current?.querySelectorAll<HTMLElement>('[data-day]')
    if (!cells || cells.length === 0) return
    let best: HTMLElement | null = null
    let bestDist = Infinity
    for (const cell of cells) {
      const r = cell.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const dist = dx * dx + dy * dy
      if (dist < bestDist) {
        bestDist = dist
        best = cell
      }
    }
    const day = days.find((d) => d.date === best?.dataset.day)
    if (day && !day.future) setDate(day.date)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div ref={scroller} className={stretch ? 'mx-auto w-full max-w-lg' : 'no-scrollbar overflow-x-auto p-[var(--stride-control-inset)]'}>
        <div
          ref={grid}
          className={['flex cursor-pointer', stretch ? 'gap-0.5' : 'w-max gap-[var(--stride-heat-gap)]'].join(' ')}
          onClick={pick}
          role="img"
          aria-label={label}
        >
          {weeks.map((week, wi) => {
            const first = week[0]
            const showMonth = first && Number(first.date.slice(8)) <= 7
            return (
              <div
                key={first?.date ?? wi}
                className={['flex flex-col', stretch ? 'flex-1 gap-0.5' : 'w-[var(--stride-heat-cell)] gap-[var(--stride-heat-gap)]'].join(' ')}
              >
                {/* Название месяца шире клетки: оно не должно раздвигать колонку */}
                <span
                  className={[
                    'h-[var(--stride-text-tab-label-line)] w-0 whitespace-nowrap text-tab-label text-label-secondary',
                    stretch && wi >= weeks.length - 2 ? 'flex justify-end self-end' : '',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  {showMonth ? ru.months[Number(first.date.slice(5, 7)) - 1] : ''}
                </span>
                {week.map((day) => (
                  <span
                    key={day.date}
                    ref={selectedDay === day ? selectedCell : undefined}
                    data-day={day.date}
                    className={[
                      stretch
                        ? 'aspect-square w-full rounded-[calc(var(--stride-heat-radius)*2)]'
                        : 'size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)]',
                      selectedDay === day ? 'ring-2 ring-label' : '',
                      day.future ? 'opacity-40' : '',
                    ].join(' ')}
                    style={{ backgroundColor: cellColor(day.value) }}
                  />
                ))}
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label htmlFor={dateId} className="flex-1 px-0.5 text-caption text-label-secondary">
            {ru.progress.heatDate}
          </label>
          {action}
        </div>
        <div className="flex items-center gap-1">
          <IconButton
            icon={ChevronLeft}
            label={ru.progress.heatPrevious}
            disabled={!previous}
            onClick={() => previous && setDate(previous)}
          />
          <input
            id={dateId}
            type="date"
            className="field min-w-0 flex-1 px-1 text-center"
            min={min}
            max={max}
            value={selectedDay?.date ?? ''}
            disabled={!max}
            aria-describedby={statusId}
            onChange={(event) => {
              const value = event.currentTarget.value
              if (!value || days.some((day) => !day.future && day.date === value)) setDate(value)
            }}
          />
          <IconButton
            icon={ChevronRight}
            label={ru.progress.heatNext}
            disabled={!next}
            onClick={() => next && setDate(next)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <p id={statusId} className="flex min-w-0 items-center gap-1 text-caption" role="status" aria-live="polite" aria-atomic="true">
          {selectedDay && (
            <span
              className="size-[var(--stride-heat-cell)] shrink-0 rounded-[var(--stride-heat-radius)]"
              style={{ backgroundColor: cellColor(selectedDay.value) }}
              aria-hidden="true"
            />
          )}
          <span className={selectedDay ? 'font-medium' : 'text-label-secondary'}>
            {status}
          </span>
        </p>

        <div className="ml-auto flex max-w-full items-center gap-0.5 text-caption text-label-secondary" aria-hidden="true">
          <span className="mr-0.5">{ru.progress.heatLegendLess}</span>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <span key={v} className="size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)]" style={{ backgroundColor: cellColor(v) }} />
          ))}
          <span className="ml-0.5">{ru.progress.heatLegendMore}</span>
        </div>
      </div>
    </div>
  )
}
