import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { motion, useMotionValue, useTransform } from 'framer-motion'
import {
  BarChart3, CalendarCheck, ChevronLeft, Route, Sun, User,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { HeatDay } from './fixtures'
import { formatDate, ru } from './ru'

export function Icon({ icon: IconComponent, size = 24, strokeWidth = 2, className }: {
  icon: LucideIcon
  size?: number
  strokeWidth?: number
  className?: string
}) {
  return <IconComponent size={size} strokeWidth={strokeWidth} className={['shrink-0', className].filter(Boolean).join(' ')} aria-hidden="true" />
}

export function Card({ padding = 2, className = '', children }: { padding?: 1 | 2 | 3 | 4; className?: string; children: ReactNode }) {
  const paddingClass = { 1: 'p-1', 2: 'p-2', 3: 'p-3', 4: 'p-4' }[padding]
  return <div className={['surface rounded-card', paddingClass, className].join(' ')}>{children}</div>
}

export function SectionTitle({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-1 px-1">
      <h2 className="min-w-0 text-title font-bold">{children}</h2>
      {trailing}
    </div>
  )
}

const buttonStyles = {
  primary: 'bg-accent text-on-accent',
  secondary: 'bg-card text-accent',
  ghost: 'text-accent',
}

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      type={type}
      className={[
        'touch inline-flex min-h-[var(--stride-button-height)] shrink-0 items-center justify-center gap-1 rounded-button px-3 py-1',
        'select-none text-center text-body font-semibold whitespace-normal break-words active:opacity-80 disabled:opacity-40 disabled:pointer-events-none [&>svg]:shrink-0',
        buttonStyles[variant],
        className,
      ].join(' ')}
      {...rest}
    />
  )
}

export function Screen({ title, subtitle, back, trailing, tabbed = false, children }: {
  title: string
  subtitle?: string
  back?: string
  trailing?: ReactNode
  tabbed?: boolean
  children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)
  const scrollY = useMotionValue(0)
  const largeOpacity = useTransform(scrollY, [0, 36], [1, 0])
  const largeScale = useTransform(scrollY, [-80, 0, 36], [1.06, 1, 0.96])
  const smallOpacity = useTransform(scrollY, [21.6, 36], [0, 1])

  return (
    <div className="relative h-full">
      <header
        className={[
          'absolute inset-x-0 top-0 z-30 flex items-center gap-1 px-1 pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-200',
          collapsed ? 'glass border-b border-separator' : 'border-b border-transparent',
        ].join(' ')}
      >
        <div className="flex h-[var(--stride-touch)] w-full items-center">
          <div className="flex min-w-[var(--stride-touch)] flex-1 justify-start">
            {back && (
              <button type="button" className="touch flex items-center text-accent" aria-label={ru.screens.back}>
                <Icon icon={ChevronLeft} size={28} />
              </button>
            )}
          </div>
          <motion.span className="truncate text-body font-semibold" style={{ opacity: smallOpacity }} aria-hidden={!collapsed}>
            {title}
          </motion.span>
          <div className="flex min-w-[var(--stride-touch)] flex-1 justify-end">{trailing}</div>
        </div>
      </header>
      <div
        className={['h-full overflow-y-auto overflow-x-hidden overscroll-contain', tabbed ? 'pb-tabbar' : 'pb-4'].join(' ')}
        onScroll={(event) => {
          const top = event.currentTarget.scrollTop
          scrollY.set(top)
          const next = top > 36
          if (next !== collapsed) setCollapsed(next)
        }}
      >
        <motion.div className="origin-left px-2 pt-[calc(env(safe-area-inset-top)+var(--stride-touch))]" style={{ opacity: largeOpacity, scale: largeScale }}>
          <h1 className="text-large-title font-bold">{title}</h1>
          {subtitle && <p className="text-body text-label-secondary">{subtitle}</p>}
        </motion.div>
        <div className="mt-2 flex flex-col gap-3 px-2">{children}</div>
      </div>
    </div>
  )
}

const tabItems: { label: string; icon: LucideIcon; id: keyof typeof ru.tabs }[] = [
  { label: ru.tabs.today, icon: Sun, id: 'today' },
  { label: ru.tabs.path, icon: Route, id: 'path' },
  { label: ru.tabs.plan, icon: CalendarCheck, id: 'plan' },
  { label: ru.tabs.progress, icon: BarChart3, id: 'progress' },
  { label: ru.tabs.profile, icon: User, id: 'profile' },
]

export function TabBar({ active }: { active: 'progress' }) {
  return (
    <nav aria-label="Основная навигация" className="pointer-events-none fixed inset-x-0 bottom-tabbar z-40 flex items-center px-2">
      <div className="glass pointer-events-auto flex h-[var(--stride-tabbar-height)] flex-1 items-stretch rounded-full border border-separator p-0.5 shadow-lg">
        {tabItems.map((tab) => {
          const isActive = tab.id === active
          return (
            <button key={tab.id} type="button" aria-current={isActive ? 'page' : undefined} className={['touch relative flex flex-1 flex-col items-center justify-center no-underline transition-colors duration-200', isActive ? 'text-accent' : 'text-label-secondary'].join(' ')}>
              {isActive && <span className="absolute inset-0 rounded-full bg-accent/15" aria-hidden="true" />}
              <span className="relative flex" style={{ transform: isActive ? 'translateY(-1px) scale(1.1)' : undefined }}>
                <Icon icon={tab.icon} size={22} strokeWidth={isActive ? 2.4 : 1.8} />
              </span>
              <span className={['relative text-tab-label', isActive ? 'font-semibold' : 'font-medium'].join(' ')}>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function cellColor(value: number | null): string {
  if (value === null) return 'var(--color-fill)'
  if (value <= 0) return 'color-mix(in srgb, var(--color-ring-red) 12%, var(--color-fill))'
  const pct = Math.round(25 + value * 75)
  return `color-mix(in srgb, var(--color-ring-red) ${pct}%, transparent)`
}

export function HeatMap({ days, label }: { days: HeatDay[]; label: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<HeatDay | null>(null)
  const statusId = useId()
  const selectedDay = days.find((day) => day.date === selected?.date) ?? null
  const availableDays = days.filter((day) => !day.future)

  useEffect(() => {
    const element = scroller.current
    if (element) element.scrollLeft = element.scrollWidth
  }, [days.length])

  const weeks: HeatDay[][] = []
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7))

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const cells = grid.current?.querySelectorAll<HTMLElement>('[data-day]')
    if (!cells?.length) return
    let best: HTMLElement | null = null
    let bestDistance = Infinity
    for (const cell of cells) {
      const rect = cell.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)
      const distance = dx * dx + dy * dy
      if (distance < bestDistance) {
        bestDistance = distance
        best = cell
      }
    }
    const day = days.find((item) => item.date === best?.dataset.day)
    if (day && !day.future) setSelected(day)
  }

  return (
    <div className="flex flex-col gap-1">
      <div ref={scroller} className="no-scrollbar overflow-x-auto">
        <div ref={grid} className="flex w-max cursor-pointer gap-[var(--stride-heat-gap)]" onClick={pick} role="img" aria-label={label}>
          {weeks.map((week, weekIndex) => {
            const first = week[0]
            const showMonth = first && Number(first.date.slice(8)) <= 7
            return (
              <div key={weekIndex} className="flex flex-col gap-[var(--stride-heat-gap)]">
                <span className="h-[var(--stride-text-caption-line)] text-tab-label text-label-secondary" aria-hidden="true">
                  {showMonth ? ru.months[Number(first.date.slice(5, 7)) - 1] : ''}
                </span>
                {week.map((day) => (
                  <span
                    key={day.date}
                    data-day={day.date}
                    className={[
                      'size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)] transition-transform',
                      selected?.date === day.date ? 'scale-125 ring-1 ring-accent' : '',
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
      <label className="flex flex-wrap items-center gap-1 text-caption text-label-secondary">
        <span>{ru.progress.heatDate}</span>
        <input
          type="date"
          className="field min-w-0 flex-1 text-body"
          min={availableDays[0]?.date}
          max={availableDays.at(-1)?.date}
          value={selectedDay?.date ?? ''}
          disabled={availableDays.length === 0}
          aria-describedby={statusId}
          onChange={(event) => setSelected(availableDays.find((day) => day.date === event.target.value) ?? null)}
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-1 text-caption text-label-secondary">
        <span id={statusId} className="font-medium text-label" aria-live="polite">
          {selectedDay
            ? selectedDay.value === null
              ? ru.progress.heatSelectedNone(formatDate(selectedDay.date))
              : ru.progress.heatSelected(formatDate(selectedDay.date), `${Math.round(selectedDay.value * 100)}%`)
            : ru.progress.heatHint}
        </span>
        <div className="flex shrink-0 items-center gap-0.5" aria-hidden="true">
          <span className="mr-0.5">{ru.progress.heatLegendLess}</span>
          {[0, 0.25, 0.5, 0.75, 1].map((value) => (
            <span key={value} className="size-[var(--stride-heat-cell)] rounded-[var(--stride-heat-radius)]" style={{ backgroundColor: cellColor(value) }} />
          ))}
          <span className="ml-0.5">{ru.progress.heatLegendMore}</span>
        </div>
      </div>
    </div>
  )
}

export function RecoverySheet({ title, description, onClose }: { title: string; description: string; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-2" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="recovery-sheet-title" className="surface w-full max-w-[430px] rounded-card p-2">
        <div className="mx-auto mb-2 h-[var(--stride-sheet-handle-height)] w-[var(--stride-sheet-handle-width)] rounded-full bg-fill" />
        <h2 id="recovery-sheet-title" className="text-title font-bold">{title}</h2>
        <p className="mt-1 text-body text-label-secondary">{description}</p>
        <Button variant="secondary" className="mt-2 w-full" onClick={onClose}>{ru.common.close}</Button>
      </section>
    </div>
  )
}

