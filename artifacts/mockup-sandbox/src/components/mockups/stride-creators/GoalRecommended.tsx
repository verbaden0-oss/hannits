import './_group.css'
import { useState } from 'react'
import { Check, ChevronDown, ChevronLeft, Plus, Target, X } from 'lucide-react'
import { Button, Icon } from './_primitives'

const habitOptions = ['Читать по вечерам', 'Гулять после обеда']
const skillOptions = ['Разговорный английский', 'Акварельный скетчинг']

export function GoalRecommended() {
  const [title, setTitle] = useState('')
  const [firstStep, setFirstStep] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [targetDate, setTargetDate] = useState('')
  const [why, setWhy] = useState('')
  const [habit, setHabit] = useState('')
  const [skill, setSkill] = useState('')
  const [milestoneText, setMilestoneText] = useState('')
  const [milestones, setMilestones] = useState<string[]>([])
  const [saved, setSaved] = useState(false)

  const addMilestone = () => {
    const value = milestoneText.trim()
    if (!value) return
    setMilestones((items) => [...items, value])
    setMilestoneText('')
  }

  return (
    <div className="stride-creators">
      <div className="flex h-full flex-col">
        <header className="shrink-0 px-2 pt-[env(safe-area-inset-top)]">
          <div className="flex h-[var(--stride-touch)] items-center gap-1">
            <button type="button" aria-label="Закрыть" onClick={() => setSaved(false)} className="touch flex items-center text-accent"><Icon icon={ChevronLeft} size={27} /></button>
            <div className="flex-1" />
            <span className="text-caption font-medium text-label-secondary">Новая цель</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          <div className="mb-2 mt-1">
            <div className="mb-0.5 flex items-center gap-0.5 text-caption font-semibold uppercase tracking-wide text-accent"><Icon icon={Target} size={15} /> Ваш следующий ориентир</div>
            <h1 className="text-large-title font-bold leading-tight">К чему хотите прийти?</h1>
            <p className="mt-0.5 text-body text-label-secondary">Сформулируйте цель и один небольшой шаг к ней.</p>
          </div>

          <form id="goal-proposal-form" onSubmit={(event) => { event.preventDefault(); setSaved(true) }} className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="px-0.5 text-caption font-semibold text-label-secondary">Моя цель</span>
              <textarea className="field min-h-[80px] resize-none" rows={2} value={title} onChange={(event) => { setTitle(event.target.value); setSaved(false) }} placeholder="Например: свободнее говорить по-английски" aria-label="Моя цель" />
            </label>

            <div className="rounded-card bg-card p-1.5">
              <label className="flex flex-col gap-0.5">
                <span className="px-0.5 text-caption font-semibold text-label-secondary">Первое действие</span>
                <input className="field bg-background" value={firstStep} onChange={(event) => { setFirstStep(event.target.value); setSaved(false) }} placeholder="Например: выбрать короткий урок" aria-label="Первое действие" />
              </label>
              <p className="mt-0.5 px-0.5 text-caption text-label-secondary">Лучше маленький шаг, который можно сделать сегодня.</p>
            </div>

            <button type="button" aria-expanded={advanced} onClick={() => setAdvanced((value) => !value)} className="touch flex w-full items-center justify-between rounded-card bg-card px-1.5 text-left text-body font-semibold">
              <span>{advanced ? 'Дополнительные детали' : 'Добавить детали'} <span className="text-caption font-normal text-label-secondary">необязательно</span></span>
              <Icon icon={ChevronDown} size={18} className={advanced ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>

            {advanced && <div className="surface flex flex-col gap-1.5 rounded-card p-1.5">
              <label className="flex flex-col gap-0.5">
                <span className="px-0.5 text-caption font-semibold text-label-secondary">Срок</span>
                <div className="relative">
                  <input type="date" className={['field bg-background', targetDate ? 'pr-5' : ''].join(' ')} value={targetDate} onChange={(event) => setTargetDate(event.target.value)} aria-label="Срок" />
                  {targetDate && <button type="button" onClick={() => setTargetDate('')} aria-label="Очистить срок" className="touch absolute right-0 top-0 flex items-center justify-center text-label-secondary"><Icon icon={X} size={17} /></button>}
                </div>
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="px-0.5 text-caption font-semibold text-label-secondary">Ради чего</span>
                <textarea className="field resize-none bg-background" rows={2} value={why} onChange={(event) => setWhy(event.target.value)} placeholder="Что изменится, когда цель будет достигнута?" aria-label="Ради чего" />
              </label>
              <div className="grid grid-cols-1 gap-1">
                <fieldset>
                  <legend className="mb-0.5 px-0.5 text-caption font-semibold text-label-secondary">Связать с привычкой</legend>
                  <div className="flex flex-wrap gap-0.5">
                    <button type="button" onClick={() => setHabit('')} aria-pressed={!habit} className={['touch rounded-full px-1.5 text-caption font-medium', !habit ? 'bg-accent text-on-accent' : 'bg-background text-label-secondary'].join(' ')}>Не связывать</button>
                    {habitOptions.map((item) => <button type="button" key={item} onClick={() => setHabit(habit === item ? '' : item)} aria-pressed={habit === item} className={['touch rounded-full px-1.5 text-caption font-medium', habit === item ? 'bg-accent text-on-accent' : 'bg-background text-label-secondary'].join(' ')}>{item}</button>)}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-0.5 px-0.5 text-caption font-semibold text-label-secondary">Связать с навыком</legend>
                  <div className="flex flex-wrap gap-0.5">
                    <button type="button" onClick={() => setSkill('')} aria-pressed={!skill} className={['touch rounded-full px-1.5 text-caption font-medium', !skill ? 'bg-accent text-on-accent' : 'bg-background text-label-secondary'].join(' ')}>Не связывать</button>
                    {skillOptions.map((item) => <button type="button" key={item} onClick={() => setSkill(skill === item ? '' : item)} aria-pressed={skill === item} className={['touch rounded-full px-1.5 text-caption font-medium', skill === item ? 'bg-accent text-on-accent' : 'bg-background text-label-secondary'].join(' ')}>{item}</button>)}
                  </div>
                </fieldset>
              </div>
              <div>
                <div className="mb-0.5 px-0.5 text-caption font-semibold text-label-secondary">Этапы</div>
                {milestones.length > 0 && <ul className="mb-0.5 flex flex-col">
                  {milestones.map((item, index) => <li key={`${item}-${index}`} className="flex min-h-[44px] items-center gap-0.5 border-b border-separator">
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary"><Icon icon={Check} size={13} /></span>
                    <span className="flex-1 text-caption">{item}</span>
                    <button type="button" onClick={() => setMilestones((items) => items.filter((_, i) => i !== index))} aria-label={`Удалить этап: ${item}`} className="touch flex items-center justify-center text-label-secondary"><Icon icon={X} size={16} /></button>
                  </li>)}
                </ul>}
                <div className="flex items-center gap-0.5">
                  <input className="field flex-1 bg-background" value={milestoneText} onChange={(event) => setMilestoneText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addMilestone() } }} placeholder="Добавить этап" aria-label="Новый этап" />
                  <Button variant="secondary" className="bg-background" onClick={addMilestone} disabled={!milestoneText.trim()} aria-label="Добавить этап"><Icon icon={Plus} size={20} /></Button>
                </div>
              </div>
            </div>}
            {saved && <p role="status" className="rounded-button bg-[color-mix(in_srgb,var(--stride-color-success)_12%,transparent)] px-1.5 py-1 text-caption font-semibold text-success">Цель сохранена в этом прототипе.</p>}
          </form>
        </main>
        <footer className="shrink-0 px-2 pb-[calc(env(safe-area-inset-bottom)+var(--stride-space-2))] pt-1">
          <Button type="submit" form="goal-proposal-form" className="w-full" disabled={!title.trim()}>{saved ? 'Готово' : 'Сохранить'}</Button>
        </footer>
      </div>
    </div>
  )
}
