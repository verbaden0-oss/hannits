import { useMemo, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronUp, Circle, Dumbbell, Heart, Lightbulb, Search, Smile, X, type LucideIcon } from 'lucide-react'
import { ru } from './_ru'

export function Icon({ icon: Glyph, size = 24, className = '', strokeWidth = 2 }: { icon: LucideIcon; size?: number; className?: string; strokeWidth?: number }) {
  return <Glyph width={size} height={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />
}

export function Card({ padding = 2, className = '', children, ...rest }: HTMLAttributes<HTMLDivElement> & { padding?: 1 | 2 | 3 | 4 }) {
  return <div className={['surface rounded-card', `p-${padding}`, className].join(' ')} {...rest}>{children}</div>
}

export function Button({ className = '', type = 'button', variant = 'primary', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' }) {
  return <button type={type} className={['touch inline-flex min-h-[var(--stride-button-height)] shrink-0 items-center justify-center gap-1 rounded-button px-3 py-1 text-center text-body font-semibold active:opacity-80 disabled:pointer-events-none disabled:opacity-40', variant === 'primary' ? 'bg-accent text-on-accent' : 'bg-card text-accent', className].join(' ')} {...rest} />
}

export function Chip({ selected = false, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button type="button" aria-pressed={selected} className={['touch inline-flex shrink-0 items-center justify-center font-medium', className].join(' ')} {...rest}>
      <span className={['inline-flex h-[var(--stride-chip-height)] items-center rounded-full px-2 transition-colors duration-200', selected ? 'bg-accent text-on-accent' : 'bg-card text-label'].join(' ')}>{children}</span>
    </button>
  )
}

export function Wizard({ step, total, title, hint, onBack, onNext, nextDisabled, children }: {
  step: number; total: number; title: string; hint?: string; onBack?: () => void; onNext: () => void; nextDisabled?: boolean; children: ReactNode
}) {
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="px-1 pt-[env(safe-area-inset-top)]">
        <div className="flex h-[var(--stride-touch)] items-center gap-1">
          {onBack ? (
            <button type="button" onClick={onBack} className="touch flex items-center text-accent" aria-label={ru.back}>
              <Icon icon={ChevronLeft} size={28} />
            </button>
          ) : <span className="w-[var(--stride-touch)]" />}
          <div className="h-[var(--stride-progress-height)] flex-1 overflow-hidden rounded-full bg-fill">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(step / total) * 100}%` }} />
          </div>
          <span className="w-[var(--stride-touch)] text-center text-caption text-label-secondary">{step}/{total}</span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="flex flex-col gap-3 px-2 pb-3 pt-2">
          <div className="flex flex-col gap-1">
            <h1 className="text-large-title font-bold">{title}</h1>
            {hint && <p className="text-body text-label-secondary">{hint}</p>}
          </div>
          {children}
        </div>
      </div>
      <div className="px-2 pb-[calc(env(safe-area-inset-bottom)+var(--stride-space-2))] pt-1">
        <Button className="w-full" onClick={onNext} disabled={nextDisabled}>{ru.next}</Button>
      </div>
    </div>
  )
}

type CatalogCategory = 'all' | 'health' | 'sleep' | 'mind' | 'learning' | 'creativity' | 'productivity' | 'finance' | 'relationships' | 'calm' | 'home'
type CatalogItem = { id: string; title: string; mini: string; category: Exclude<CatalogCategory, 'all'>; icon: string }
const categories: CatalogCategory[] = ['all', 'health', 'sleep', 'mind', 'learning', 'creativity', 'productivity', 'finance', 'relationships', 'calm', 'home']
const iconByName: Record<string, LucideIcon> = { 'book-open': BookOpen, dumbbell: Dumbbell, heart: Heart, 'circle-check': Check, smile: Smile }
const catalog: CatalogItem[] = [
  { id: 'habit-water', title: 'Пить воду', mini: 'Стакан воды после пробуждения', category: 'health', icon: 'circle-check' },
  { id: 'habit-reading', title: 'Читать', mini: 'Одна страница в день', category: 'learning', icon: 'book-open' },
  { id: 'habit-walk', title: 'Гулять', mini: 'Пройтись 5 минут', category: 'health', icon: 'dumbbell' },
  { id: 'habit-breath', title: 'Дышать осознанно', mini: 'Три спокойных вдоха', category: 'calm', icon: 'heart' },
  { id: 'habit-stretch', title: 'Делать растяжку', mini: 'Потянуться 2 минуты', category: 'health', icon: 'dumbbell' },
]
const categoryLabels: Record<CatalogCategory, string> = {
  all: 'Все', health: 'Здоровье', sleep: 'Сон', mind: 'Ум и фокус', learning: 'Обучение',
  creativity: 'Творчество', productivity: 'Продуктивность', finance: 'Финансы',
  relationships: 'Отношения', calm: 'Спокойствие', home: 'Дом',
}
const categoryColors: Record<Exclude<CatalogCategory, 'all'>, string> = {
  health: 'green', sleep: 'indigo', learning: 'blue', mind: 'purple', calm: 'teal',
  creativity: 'orange', productivity: 'teal', finance: 'yellow', relationships: 'red', home: 'orange',
}

export function HabitIcon({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const Glyph = iconByName[name] ?? Circle
  const colorVar = `var(--stride-color-habit-${color})`
  return <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, color: colorVar, backgroundColor: `color-mix(in srgb, ${colorVar} 16%, transparent)` }}><Icon icon={Glyph} size={Math.round(size * 0.55)} /></span>
}

export function CatalogPicker({ onSelect, selectedId = null, onCustom }: { onSelect: (item: CatalogItem) => void; selectedId?: string | null; onCustom?: (title: string) => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CatalogCategory>('all')
  const items = useMemo(() => catalog.filter((item) => (category === 'all' || item.category === category) && (!query.trim() || `${item.title} ${item.mini}`.toLowerCase().includes(query.trim().toLowerCase()))), [category, query])
  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-label-secondary"><Icon icon={Search} size={18} /></span>
        <input className="field pl-5" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск: вода, сон, чтение…" aria-label="Поиск" enterKeyHint="search" />
      </label>
      <div className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2">
        {categories.map((item) => <Chip key={item} selected={category === item} onClick={() => setCategory(item)} className="shrink-0 text-caption">{categoryLabels[item]}</Chip>)}
      </div>
      {onCustom && query.trim().length > 1 && <button type="button" onClick={() => onCustom(query.trim())} className="touch rounded-card border border-dashed border-accent p-2 text-left text-body text-accent">Своя привычка: «{query.trim()}»</button>}
      <ul className={['flex flex-col overflow-hidden rounded-card bg-card', items.length === 0 ? 'hidden' : ''].join(' ')}>
        {items.map((item, index) => (
          <li key={item.id} className={index > 0 ? 'row-separator-icon' : ''}>
            <button type="button" onClick={() => onSelect(item)} aria-pressed={item.id === selectedId} aria-label={`${item.title}. ${item.mini}`} className="touch flex w-full items-center gap-2 px-2 py-1.5 text-left">
              <HabitIcon name={item.icon} color={categoryColors[item.category]} size={36} />
              <span className="flex flex-1 flex-col"><span className="text-body font-medium">{item.title}</span><span className="text-caption text-label-secondary">{item.mini}</span></span>
              {item.id === selectedId && <Icon icon={Check} className="text-accent" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (value: T) => void; options: { value: T; label: string }[] }) {
  return <div role="radiogroup" aria-label={label} className="flex rounded-button bg-fill p-[var(--stride-control-inset)]">
    {options.map((option) => <button key={option.value} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)} className={['touch relative min-w-0 flex-1 rounded-[var(--stride-radius-segment)] px-1 py-0.5 text-caption font-semibold whitespace-normal break-words', value === option.value ? 'bg-card shadow-sm' : ''].join(' ')}>{option.label}</button>)}
  </div>
}

export function Slider({ value, min, max, onChange, label, minLabel, maxLabel }: { value: number; min: number; max: number; onChange: (value: number) => void; label: string; minLabel?: string; maxLabel?: string }) {
  return <label className="flex flex-col gap-0.5"><span className="text-body">{label}</span><input type="range" className="slider" style={{ ['--fill' as string]: `${((value - min) / (max - min)) * 100}%` }} min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} />{(minLabel || maxLabel) && <span className="flex justify-between text-caption text-label-secondary"><span>{minLabel}</span><span>{maxLabel}</span></span>}</label>
}

const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (value: number[]) => void }) {
  return <div className="flex flex-col gap-1"><div className="flex justify-between gap-0.5">{days.map((day, index) => <button key={day} type="button" aria-label={day} aria-pressed={value.includes(index + 1)} onClick={() => onChange(value.includes(index + 1) ? value.filter((item) => item !== index + 1) : [...value, index + 1].sort())} className={['touch flex size-[var(--stride-touch)] items-center justify-center rounded-full text-caption font-semibold transition-colors', value.includes(index + 1) ? 'bg-accent text-on-accent' : 'bg-card text-label-secondary'].join(' ')}>{day}</button>)}</div><div className="no-scrollbar flex gap-1 overflow-x-auto">{[['Каждый день', [1, 2, 3, 4, 5, 6, 7]], ['Будни', [1, 2, 3, 4, 5]], ['Выходные', [6, 7]]].map(([label, selection]) => <Chip key={String(label)} onClick={() => onChange(selection as number[])} className="shrink-0 whitespace-nowrap text-caption">{String(label)}</Chip>)}</div></div>
}

export function SimpleSheet({ children, footer, label }: { children: ReactNode; footer?: ReactNode; label: string }) {
  return <div className="fixed inset-0 z-50">
    <div className="absolute inset-0 bg-scrim" />
    <div role="dialog" aria-modal="true" aria-label={label} className="absolute inset-x-0 bottom-0 flex max-h-[88%] flex-col rounded-t-card bg-card pb-[env(safe-area-inset-bottom)] shadow-2xl">
      <div className="relative flex h-[var(--stride-touch)] shrink-0 items-start justify-center pt-1"><div className="h-[var(--stride-sheet-handle-height)] w-[var(--stride-sheet-handle-width)] rounded-full bg-separator" /><button type="button" aria-label="Закрыть" className="touch absolute right-1 top-0 flex items-center justify-center rounded-full text-label-secondary"><X size={20} /></button></div>
      <div className="flex min-h-0 flex-1 flex-col"><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>{footer && <div className="shrink-0 px-2 pb-2 pt-1">{footer}</div>}</div>
    </div>
  </div>
}

export function FieldIconButton({ expanded }: { expanded: boolean }) {
  return <Icon icon={expanded ? ChevronUp : ChevronDown} size={18} />
}

export function EmptyHint() {
  return <span className="sr-only"><Icon icon={Lightbulb} /></span>
}
