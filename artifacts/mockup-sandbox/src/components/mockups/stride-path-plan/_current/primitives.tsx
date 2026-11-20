import { useState, type CSSProperties, type ReactNode } from 'react'
import { motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'
import {
  BarChart3, CalendarCheck, Check, Circle, Footprints, BookOpen, Plus, Route, Sun, User, Ellipsis,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { DayMark } from './fixtures'
import { ru } from './ru'

const spring = { type: 'spring' as const, stiffness: 400, damping: 30 }
const flipSpring = { type: 'spring' as const, stiffness: 260, damping: 22 }

function useMotion() {
  const reduced = useReducedMotion() ?? false
  return {
    reduced,
    spring: reduced ? { duration: 0 } : spring,
    flip: reduced ? { duration: 0.2 } : flipSpring,
    press: { whileTap: reduced ? {} : { scale: 0.96 } },
  }
}

export function useFlipSet(): [Set<string>, (id: string) => void] {
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set())
  const flip = (id: string) => setFlipped((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  return [flipped, flip]
}

export function Icon({ icon: IconComponent, size = 24, strokeWidth = 2, className }: {
  icon: LucideIcon
  size?: number
  strokeWidth?: number
  className?: string
}) {
  return <IconComponent size={size} strokeWidth={strokeWidth} className={['shrink-0', className].filter(Boolean).join(' ')} aria-hidden="true" />
}

export function Ring({ value, size, stroke = 18 }: {
  value: { ratio: number; hasPlan: boolean; color: string }
  size?: number | string
  stroke?: number
}) {
  const m = useMotion()
  const dimension = size ?? 'var(--stride-ring-size)'
  const sw = stroke * (100 / 132)
  const r = 50 - sw / 2
  const color = value.hasPlan ? value.color : 'var(--color-separator)'
  const ratio = Math.max(0, Math.min(1, value.ratio))
  return (
    <svg viewBox="0 0 100 100" className="shrink-0 -rotate-90" style={{ width: dimension, height: dimension }} role="img">
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth={sw} style={{ stroke: `color-mix(in srgb, ${color} 22%, transparent)` }} />
      <motion.circle
        cx="50" cy="50" r={r} fill="none" strokeWidth={sw} strokeLinecap="round" style={{ stroke: color }}
        initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: ratio, opacity: ratio > 0 ? 1 : 0 }} transition={m.spring}
      />
    </svg>
  )
}

export function HabitIcon({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const IconComponent = name === 'book-open' ? BookOpen : name === 'footprints' ? Footprints : Circle
  const c = `var(--stride-color-habit-${color})`
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, color: c, backgroundColor: `color-mix(in srgb, ${c} 16%, transparent)` }}
    >
      <Icon icon={IconComponent} size={Math.round(size * 0.55)} />
    </span>
  )
}

const DOT_CLASS: Record<DayMark, string> = {
  done: 'bg-current',
  freeze: 'bg-ring-blue',
  miss: 'bg-fill',
  pending: 'border border-current',
  off: 'bg-fill opacity-40',
  none: 'opacity-0',
}

export function HistoryDots({ marks, color }: { marks: DayMark[]; color: string }) {
  return (
    <span className="mt-0.5 flex items-center gap-0.5" style={{ color }} aria-hidden="true">
      {marks.map((mark, i) => <span key={i} className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', DOT_CLASS[mark]].join(' ')} />)}
    </span>
  )
}

export interface ActionMenuItem {
  id: string
  icon: LucideIcon
  label: string
  danger?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

export function ActionMenu({ label, items }: { label: string; items: readonly ActionMenuItem[] }) {
  const m = useMotion()
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} aria-label={label} className="touch flex items-center justify-center text-label-secondary">
        <Icon icon={Ellipsis} size={22} />
      </button>
      {open && (
        <>
          <button type="button" aria-label={ru.screens.back} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <motion.div
            role="menu" aria-label={label}
            initial={{ opacity: 0, scale: m.reduced ? 1 : 0.94 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="surface glass fixed left-1/2 top-1/2 z-50 w-[var(--stride-menu-width)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-card p-1 shadow-2xl"
          >
            <ul className="flex flex-col">
              {items.map((item) => (
                <li key={item.id} className={item.dividerBefore ? 'mt-0.5 border-t border-separator/40 pt-0.5' : ''}>
                  <motion.button
                    type="button" role="menuitem" whileTap={m.press.whileTap} transition={m.spring}
                    onClick={() => { setOpen(false); item.onSelect() }}
                    className={['touch flex w-full items-center gap-1.5 rounded-button px-1.5 py-1 text-left', item.danger ? 'text-danger' : 'text-label'].join(' ')}
                  >
                    <Icon icon={item.icon} size={18} className={item.danger ? 'shrink-0 text-danger' : 'shrink-0 text-accent'} />
                    <span className="truncate text-body font-medium">{item.label}</span>
                  </motion.button>
                </li>
              ))}
            </ul>
          </motion.div>
        </>
      )}
    </div>
  )
}

export function EntityTile({
  flipped, toggle = false, muted = false, wide = false, color, label, onPress, leading, title, meta, back, doneMeta, menu,
}: {
  flipped: boolean
  toggle?: boolean
  muted?: boolean
  wide?: boolean
  color?: string
  label: string
  onPress?: () => void
  leading: ReactNode
  title: string
  meta: ReactNode
  back?: ReactNode
  doneMeta?: ReactNode
  menu?: { label: string; items: ActionMenuItem[] }
}) {
  const frontFace = (
    <>
      <div className="flex items-start pr-5">{leading}</div>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{title}</span>
      <span className="flex items-center gap-1 text-caption text-label-secondary">{meta}</span>
    </>
  )
  const defaultBack = (
    <>
      <span className="flex size-[var(--stride-tile-check)] items-center justify-center rounded-full text-on-accent" style={{ backgroundColor: color ?? 'var(--color-accent)' }}>
        <Icon icon={Check} size={26} strokeWidth={3} />
      </span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{title}</span>
      {doneMeta && <span className="flex items-center gap-1 text-caption text-label-secondary">{doneMeta}</span>}
    </>
  )
  const m = useMotion()
  const style = (color ? { '--tile-color': color } : {}) as CSSProperties
  const face = 'absolute inset-0 flex flex-col overflow-hidden rounded-tile p-2 backface-hidden'
  return (
    <motion.div layout="position" transition={m.spring} className={['relative', wide ? 'col-span-2' : '', muted ? 'opacity-60' : ''].join(' ')} style={style}>
      <motion.button
        type="button" aria-label={label} aria-pressed={toggle ? flipped : undefined} whileTap={m.press.whileTap} transition={m.spring} onClick={onPress}
        className="block h-[var(--stride-tile-height)] w-full text-left perspective-[var(--stride-tile-perspective)]"
      >
        <motion.div className="relative size-full transform-3d" initial={false} animate={{ rotateY: !m.reduced && flipped ? 180 : 0 }} transition={m.flip}>
          <motion.div className={[face, 'surface'].join(' ')} initial={false} animate={{ opacity: m.reduced && flipped ? 0 : 1 }} transition={m.flip} aria-hidden={flipped}>{frontFace}</motion.div>
          <motion.div className={[face, 'tile-tint', m.reduced ? '' : 'rotate-y-180'].join(' ')} initial={false} animate={{ opacity: m.reduced && !flipped ? 0 : 1 }} transition={m.flip} aria-hidden={!flipped}>
            {back ?? defaultBack}
          </motion.div>
        </motion.div>
      </motion.button>
      {menu && <div className="absolute right-0 top-0 z-10"><ActionMenu {...menu} /></div>}
    </motion.div>
  )
}

export function Card({ padding = 2, className = '', children }: { padding?: 1 | 2 | 3 | 4; className?: string; children: ReactNode }) {
  const paddingClass = { 1: 'p-1', 2: 'p-2', 3: 'p-3', 4: 'p-4' }[padding]
  return <div className={['surface rounded-card', paddingClass, className].join(' ')}>{children}</div>
}

export function SectionTitle({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return <div className="-mb-2 flex items-center justify-between px-1"><h2 className="text-title font-bold">{children}</h2>{trailing}</div>
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={label} className="touch flex items-center justify-center text-accent"><Icon icon={Plus} size={24} /></button>
}

export function Screen({ title, subtitle, trailing, children }: { title: string; subtitle?: string; trailing?: ReactNode; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const scrollY = useMotionValue(0)
  const largeOpacity = useTransform(scrollY, [0, 36], [1, 0])
  const largeScale = useTransform(scrollY, [-80, 0, 36], [1.06, 1, 0.96])
  const smallOpacity = useTransform(scrollY, [21.6, 36], [0, 1])
  return (
    <div className="relative h-full">
      <header className={['absolute inset-x-0 top-0 z-30 flex items-center gap-1 px-1 pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-200', collapsed ? 'glass border-b border-separator' : 'border-b border-transparent'].join(' ')}>
        <div className="flex h-[var(--stride-touch)] w-full items-center">
          <div className="flex min-w-[var(--stride-touch)] flex-1 justify-start" />
          <motion.span className="truncate text-body font-semibold" style={{ opacity: smallOpacity }} aria-hidden={!collapsed}>{title}</motion.span>
          <div className="flex min-w-[var(--stride-touch)] flex-1 justify-end">{trailing}</div>
        </div>
      </header>
      <div
        className="h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-tabbar"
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

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  const m = useMotion()
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-button bg-fill p-[var(--stride-control-inset)]">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button key={option.value} type="button" role="radio" aria-checked={active} aria-label={option.label} onClick={() => onChange(option.value)} className="touch relative flex-1 rounded-[var(--stride-radius-segment)] px-1 text-caption font-semibold">
            {active && <motion.span layoutId="current-segment" transition={m.spring} className="absolute inset-0 rounded-[var(--stride-radius-segment)] bg-card shadow-sm" />}
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

const tabItems: { label: string; icon: LucideIcon; active: boolean }[] = [
  { label: ru.tabs.today, icon: Sun, active: false },
  { label: ru.tabs.path, icon: Route, active: false },
  { label: ru.tabs.plan, icon: CalendarCheck, active: false },
  { label: ru.tabs.progress, icon: BarChart3, active: false },
  { label: ru.tabs.profile, icon: User, active: false },
]

export function TabBar({ active }: { active: 'path' | 'plan' }) {
  const m = useMotion()
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-tabbar z-40 flex items-center px-2">
      <div className="glass pointer-events-auto flex h-[var(--stride-tabbar-height)] flex-1 items-stretch rounded-full border border-separator p-0.5 shadow-lg">
        {tabItems.map((tab) => {
          const isActive = tab.label === ru.tabs[active]
          return (
            <button key={tab.label} type="button" aria-current={isActive ? 'page' : undefined} className={['touch relative flex flex-1 flex-col items-center justify-center no-underline transition-colors duration-200', isActive ? 'text-accent' : 'text-label-secondary'].join(' ')}>
              {isActive && <motion.span layoutId="tabbar-capsule" transition={m.spring} className="absolute inset-0 rounded-full bg-accent/15" aria-hidden="true" />}
              <motion.span className="relative flex" animate={{ scale: isActive ? 1.1 : 1, y: isActive ? -1 : 0 }} transition={m.spring}>
                <Icon icon={tab.icon} size={22} strokeWidth={isActive ? 2.4 : 1.8} />
              </motion.span>
              <span className={['relative text-tab-label', isActive ? 'font-semibold' : 'font-medium'].join(' ')}>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function GroupLabel({ children }: { children: string }) {
  return <p className="px-1 pt-1 text-caption font-semibold uppercase text-label-secondary">{children}</p>
}

export function CurrentShell({ title, subtitle, active, trailing, children }: {
  title: string
  subtitle?: string
  active: 'path' | 'plan'
  trailing?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="stride-current ambient relative h-full min-h-screen overflow-hidden">
      <main className="h-full"><Screen title={title} subtitle={subtitle} trailing={trailing}>{children}</Screen></main>
      <TabBar active={active} />
    </div>
  )
}
