import './_group.css'
import { useState } from 'react'
import { ArrowRight, BookOpen, Check, ChevronLeft, Clock3, Compass, Sparkles } from 'lucide-react'
import { Button, Chip, Icon, Segmented } from './_primitives'

type Kind = 'skill' | 'hobby'
const seeds = [
  { id: 'language', label: 'Увереннее говорить по-английски', kind: 'skill' as Kind, title: 'Разговорный английский', reason: 'Поддерживает выбранную цель — увереннее говорить в поездках.' },
  { id: 'creative', label: 'Больше творчества в неделе', kind: 'hobby' as Kind, title: 'Акварельный скетчинг', reason: 'Подходит к вашему интересу — пробовать творческие занятия.' },
  { id: 'music', label: 'Научиться играть музыку', kind: 'skill' as Kind, title: 'Гитара для начинающих', reason: 'Связано с выбранным направлением — освоить музыкальный инструмент.' },
]

export function SkillRecommended() {
  const [seed, setSeed] = useState(seeds[0])
  const [kind, setKind] = useState<Kind>(seed.kind)
  const [title, setTitle] = useState(seed.title)
  const [level, setLevel] = useState('С нуля')
  const [time, setTime] = useState('10 минут')
  const [habitRedirect, setHabitRedirect] = useState(false)
  const [started, setStarted] = useState(false)

  const changeSeed = (item: typeof seeds[number]) => {
    setSeed(item)
    setKind(item.kind)
    setTitle(item.title)
    setStarted(false)
  }

  return (
    <div className="stride-creators">
      <div className="flex h-full flex-col">
        <header className="shrink-0 px-2 pt-[env(safe-area-inset-top)]">
          <div className="flex h-[var(--stride-touch)] items-center gap-1">
            <button type="button" aria-label="Назад" onClick={() => setStarted(false)} className="touch flex items-center text-accent"><Icon icon={ChevronLeft} size={27} /></button>
            <div className="h-[var(--stride-progress-height)] flex-1 overflow-hidden rounded-full bg-fill"><div className="h-full w-1/5 rounded-full bg-accent" /></div>
            <span className="w-5 text-center text-caption text-label-secondary">1/5</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          <div className="mb-2 mt-1">
            <p className="mb-0.5 text-caption font-semibold uppercase tracking-wide text-accent">Навык или хобби</p>
            <h1 className="text-large-title font-bold leading-tight">Что хочется освоить?</h1>
            <p className="mt-0.5 text-body text-label-secondary">Начните с цели или интереса, которые уже выбрали в Stride.</p>
          </div>

          <section className="mb-2">
            <div className="mb-0.5 flex items-center gap-1 text-caption font-semibold text-label-secondary"><Icon icon={Compass} size={15} /> Отправная точка</div>
            <div className="flex flex-col gap-0.5">
              {seeds.map((item) => (
                <button key={item.id} type="button" onClick={() => changeSeed(item)} aria-pressed={seed.id === item.id} className={['touch flex w-full items-center gap-1.5 rounded-card border p-1 text-left transition-colors', seed.id === item.id ? 'border-accent bg-card shadow-sm' : 'border-transparent bg-card'].join(' ')}>
                  <span className={['flex size-5 shrink-0 items-center justify-center rounded-full', seed.id === item.id ? 'bg-accent text-on-accent' : 'bg-fill text-label-secondary'].join(' ')}><Icon icon={seed.id === item.id ? Check : BookOpen} size={15} /></span>
                  <span className="flex-1 text-caption font-medium leading-snug">{item.label}</span>
                  <span className="text-caption text-label-secondary">{item.kind === 'skill' ? 'Цель' : 'Интерес'}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="surface mb-1.5 rounded-card p-1.5">
            <div className="mb-0.5 flex items-center gap-0.5 text-caption font-semibold text-label-secondary"><Icon icon={Sparkles} size={15} /> Идея для старта</div>
            <p className="text-body font-semibold">{seed.reason}</p>
            <p className="mt-0.5 text-caption text-label-secondary">Предложение можно изменить — решение за вами.</p>
          </section>

          <div className="mb-1.5">
            <Segmented label="Формат" value={kind} onChange={(value) => { setKind(value); setStarted(false) }} options={[{ value: 'skill', label: 'Навык' }, { value: 'hobby', label: 'Хобби' }]} />
          </div>
          <label className="mb-1.5 flex flex-col gap-0.5">
            <span className="px-0.5 text-caption font-semibold text-label-secondary">Название</span>
            <input className="field" value={title} onChange={(event) => { setTitle(event.target.value); setStarted(false) }} placeholder="Например, основы фотографии" />
          </label>

          <section className="rounded-card bg-card p-1.5">
            <div className="mb-1 flex items-center gap-0.5 text-caption font-semibold text-label-secondary"><Icon icon={Clock3} size={15} /> Следующий шаг — подстроим под вас</div>
            <p className="mb-0.5 text-caption text-label-secondary">Уровень и время практики можно выбрать на следующем экране.</p>
            <div className="mb-0.5 text-caption font-semibold">Уровень</div>
            <div className="no-scrollbar -mx-0.5 mb-0.5 flex gap-0.5 overflow-x-auto">
              {['С нуля', 'Пробовал', 'Знаю основы', 'Практикую'].map((item) => <Chip key={item} selected={level === item} onClick={() => setLevel(item)} className="shrink-0 text-caption">{item}</Chip>)}
            </div>
            <div className="mb-0.5 text-caption font-semibold">Время на практику</div>
            <div className="flex gap-0.5">
              {['5 минут', '10 минут', '20 минут'].map((item) => <Chip key={item} selected={time === item} onClick={() => setTime(item)} className="text-caption">{item}</Chip>)}
            </div>
          </section>

          <button type="button" onClick={() => { setHabitRedirect((value) => !value); setStarted(false) }} className="touch mt-1.5 flex w-full items-center justify-between rounded-card border border-separator bg-background px-1.5 text-left text-caption font-semibold text-accent">
            <span>{habitRedirect ? 'Вы перешли к привычкам' : 'На самом деле, хочу создать привычку'}</span><Icon icon={ArrowRight} size={17} />
          </button>
          {habitRedirect && <p role="status" className="mt-0.5 text-caption text-label-secondary">Старт привычки сохранён в этом прототипе. Вернитесь к выбору навыка, когда будете готовы.</p>}
          {started && <p role="status" className="mt-1 rounded-button bg-[color-mix(in_srgb,var(--stride-color-success)_12%,transparent)] px-1.5 py-1 text-caption font-semibold text-success">«{title}» · {level.toLowerCase()} · {time} в день</p>}
        </main>
        <footer className="shrink-0 px-2 pb-[calc(env(safe-area-inset-bottom)+var(--stride-space-2))] pt-1">
          <Button className="w-full" disabled={!title.trim() || habitRedirect} onClick={() => setStarted(true)}>{started ? 'Продолжить' : 'Далее'} <Icon icon={ArrowRight} size={18} /></Button>
        </footer>
      </div>
    </div>
  )
}
