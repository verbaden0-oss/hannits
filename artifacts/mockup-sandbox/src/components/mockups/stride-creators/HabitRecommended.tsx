import './_group.css'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronLeft, Compass, Plus, RefreshCw } from 'lucide-react'
import { Button, CatalogPicker, Chip, HabitIcon, Icon } from './_primitives'

type HabitItem = { id: string; title: string; mini: string; icon: string }

const focusOptions = [
  { id: 'movement', label: 'Больше двигаться' },
  { id: 'reading', label: 'Читать чаще' },
  { id: 'calm', label: 'Больше пауз' },
]

const suggestions: Record<string, HabitItem[]> = {
  movement: [
    { id: 'walk-after-lunch', title: 'Немного пройтись', mini: '5 минут после обеда', icon: 'dumbbell' },
    { id: 'stretch-break', title: 'Размяться', mini: '2 минуты после работы за столом', icon: 'dumbbell' },
    { id: 'stairs', title: 'Выбрать лестницу', mini: 'На один пролёт по пути домой', icon: 'circle-check' },
  ],
  reading: [
    { id: 'one-page', title: 'Прочитать страницу', mini: 'Перед тем как лечь спать', icon: 'book-open' },
    { id: 'book-break', title: 'Открыть книгу', mini: 'На 5 минут во время перерыва', icon: 'book-open' },
    { id: 'read-note', title: 'Записать одну мысль', mini: 'После чтения вечером', icon: 'circle-check' },
  ],
  calm: [
    { id: 'quiet-minute', title: 'Сделать паузу', mini: 'На одну минуту между делами', icon: 'heart' },
    { id: 'three-breaths', title: 'Перевести дыхание', mini: 'Три спокойных вдоха после звонка', icon: 'heart' },
    { id: 'look-away', title: 'Отвести взгляд от экрана', mini: 'На минуту после рабочего блока', icon: 'circle-check' },
  ],
}

export function HabitRecommended() {
  const [focus, setFocus] = useState('movement')
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<HabitItem | null>(null)
  const [showCatalog, setShowCatalog] = useState(false)
  const [customTitle, setCustomTitle] = useState('')
  const [customMode, setCustomMode] = useState(false)
  const [done, setDone] = useState(false)
  const currentOptions = useMemo(() => suggestions[focus], [focus])
  const recommendation = currentOptions[index % currentOptions.length]
  const chooseFocus = (value: string) => {
    setFocus(value)
    setIndex(0)
    setPicked(null)
    setCustomMode(false)
    setDone(false)
  }
  const selectItem = (item: HabitItem) => {
    setPicked(item)
    setCustomTitle('')
    setCustomMode(false)
    setDone(false)
  }
  const active = picked ?? recommendation

  return (
    <div className="stride-creators">
      <div className="flex h-full flex-col">
        <header className="shrink-0 px-2 pt-[env(safe-area-inset-top)]">
          <div className="flex h-[var(--stride-touch)] items-center gap-1">
            <button type="button" onClick={() => setDone(false)} aria-label="Назад" className="touch flex items-center text-accent"><Icon icon={ChevronLeft} size={27} /></button>
            <div className="h-[var(--stride-progress-height)] flex-1 overflow-hidden rounded-full bg-fill"><div className="h-full w-1/5 rounded-full bg-accent" /></div>
            <span className="w-5 text-center text-caption text-label-secondary">1/5</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          <div className="mb-2 mt-1">
            <p className="mb-0.5 text-caption font-semibold uppercase tracking-wide text-accent">Привычка</p>
            <h1 className="text-large-title font-bold leading-tight">Начнём с малого</h1>
            <p className="mt-0.5 text-body text-label-secondary">Выберите направление — подберём несколько идей.</p>
          </div>

          <section aria-label="Выбранный фокус" className="mb-2">
            <div className="mb-0.5 flex items-center gap-1 text-caption font-semibold text-label-secondary"><Icon icon={Compass} size={15} /> Ваш фокус в Stride</div>
            <div className="no-scrollbar -mx-1 flex gap-0.5 overflow-x-auto">
              {focusOptions.map((item) => <Chip key={item.id} selected={focus === item.id} onClick={() => chooseFocus(item.id)} className="shrink-0 text-caption">{item.label}</Chip>)}
            </div>
          </section>

          <section className="surface mb-2 rounded-card p-2" aria-label="Рекомендация">
            <div className="mb-1 flex items-center justify-between gap-1">
              <span className="text-caption font-semibold text-label-secondary">Идея для старта</span>
              <button type="button" onClick={() => { setIndex((value) => (value + 1) % currentOptions.length); setPicked(null); setDone(false) }} className="touch inline-flex items-center gap-0.5 rounded-full px-1 text-caption font-semibold text-accent">
                <Icon icon={RefreshCw} size={15} /> Другой вариант
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <HabitIcon name={active.icon} color="green" size={48} />
              <div className="flex-1">
                <p className="text-title font-bold">{active.title}</p>
                <p className="text-caption text-label-secondary">{active.mini}</p>
              </div>
              <button type="button" aria-label="Выбрать рекомендацию" aria-pressed={!picked} onClick={() => { setPicked(null); setCustomTitle('') }} className={['touch flex items-center justify-center rounded-full', !picked ? 'text-accent' : 'text-label-secondary'].join(' ')}>
                <Icon icon={Check} size={22} />
              </button>
            </div>
            <p className="mt-1.5 border-t border-separator pt-1 text-caption text-label-secondary">Подсказка основана на выбранном вами фокусе «{focusOptions.find((item) => item.id === focus)?.label.toLowerCase()}». Это только идея — её можно изменить.</p>
          </section>

          <label className="mb-1 flex flex-col gap-0.5">
            <span className="px-0.5 text-caption font-semibold text-label-secondary">Название привычки</span>
            <input className="field" value={customMode ? customTitle : customTitle || (picked ? picked.title : recommendation.title)} onChange={(event) => { setCustomTitle(event.target.value); setPicked(null); setCustomMode(true); setDone(false) }} placeholder={customMode ? 'Например, рисовать 5 минут' : undefined} aria-label="Название привычки" />
          </label>

          <button type="button" aria-expanded={showCatalog} onClick={() => setShowCatalog((value) => !value)} className="touch flex w-full items-center justify-between rounded-card bg-card px-1.5 text-left text-body font-semibold">
            <span>Или выбрать из каталога</span>
            <Icon icon={ChevronDown} size={18} className={showCatalog ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
          {showCatalog && <div className="mt-1"><CatalogPicker selectedId={picked?.id} onSelect={(item) => selectItem(item)} onCustom={(title) => { setPicked(null); setCustomTitle(title); setDone(false) }} /></div>}

          {!showCatalog && <button type="button" onClick={() => { setCustomMode(true); setCustomTitle(''); setPicked(null); setDone(false) }} className="touch mt-0.5 inline-flex items-center gap-0.5 text-caption font-medium text-accent"><Icon icon={Plus} size={16} /> {customMode ? 'Редактировать свою привычку' : 'Создать свою привычку'}</button>}

          {done && <p role="status" className="mt-1 rounded-button bg-[color-mix(in_srgb,var(--stride-color-success)_12%,transparent)] px-1.5 py-1 text-caption font-semibold text-success">Привычка готова к следующему шагу.</p>}
        </main>
        <footer className="shrink-0 px-2 pb-[calc(env(safe-area-inset-bottom)+var(--stride-space-2))] pt-1">
          <Button className="w-full" disabled={!(customMode ? customTitle.trim() : (customTitle || picked?.title || recommendation.title).trim())} onClick={() => setDone(true)}>{done ? 'Продолжить' : 'Далее'} <Icon icon={ArrowRight} size={18} /></Button>
          <button type="button" onClick={() => { setPicked(null); setCustomTitle(''); setDone(true) }} className="touch mt-0.5 w-full text-caption font-medium text-label-secondary">Пропустить рекомендации</button>
        </footer>
      </div>
    </div>
  )
}
