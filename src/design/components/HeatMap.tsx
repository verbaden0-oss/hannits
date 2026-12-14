import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { formatDate, ru } from '../../content/ru'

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
  const [selected, setSelected] = useState<HeatDay | null>(null)
  const statusId = useId()
  const dateId = useId()
  const selectedDay = days.find((day) => day.date === selected?.date) ?? null
  const availableDays = days.filter((day) => !day.future)

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [days.length])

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
    if (day && !day.future) setSelected(day)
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
                <span className="h-[var(--stride-text-tab-label-line)] w-0 whitespace-nowrap text-tab-label text-label-secondary" aria-hidden="true">
                  {showMonth ? ru.months[Number(first.date.slice(5, 7)) - 1] : ''}
                </span>
                {week.map((day) => (
                  <span
                    key={day.date}
                    data-day={day.date}
                    className={[
                      stretch
                        ? 'aspect-square w-full rounded-[calc(var(--stride-heat-radius)*2)]'
                        : 'size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)]',
                      selected?.date === day.date ? 'ring-2 ring-label' : '',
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

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <p id={statusId} className="flex min-w-0 items-center gap-1 text-caption" aria-live="polite">
          {selectedDay && (
            <span
              className="size-[var(--stride-heat-cell)] shrink-0 rounded-[var(--stride-heat-radius)]"
              style={{ backgroundColor: cellColor(selectedDay.value) }}
              aria-hidden="true"
            />
          )}
          <span className={selectedDay ? 'font-medium' : 'text-label-secondary'}>
            {selectedDay
              ? selectedDay.value === null
                ? ru.progress.heatSelectedNone(formatDate(selectedDay.date))
                : ru.progress.heatSelected(formatDate(selectedDay.date), `${Math.round(selectedDay.value * 100)}%`)
              : ru.progress.heatHint}
          </span>
        </p>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 text-caption text-label-secondary" aria-hidden="true">
          <span className="mr-0.5">{ru.progress.heatLegendLess}</span>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <span key={v} className="size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)]" style={{ backgroundColor: cellColor(v) }} />
          ))}
          <span className="ml-0.5">{ru.progress.heatLegendMore}</span>
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <label htmlFor={dateId} className="px-0.5 text-caption text-label-secondary">
          {ru.progress.heatDate}
        </label>
        {/* Поле и кнопка одной высоты; крупному шрифту не хватило ширины — кнопка уходит ниже */}
        <div className="flex flex-wrap items-stretch gap-1">
          <input
            id={dateId}
            type="date"
            className="field min-w-1/2 flex-1"
            min={availableDays[0]?.date}
            max={availableDays.at(-1)?.date}
            value={selectedDay?.date ?? ''}
            disabled={availableDays.length === 0}
            aria-describedby={statusId}
            onChange={(event) => setSelected(availableDays.find((day) => day.date === event.target.value) ?? null)}
          />
          {action}
        </div>
      </div>
    </div>
  )
}
