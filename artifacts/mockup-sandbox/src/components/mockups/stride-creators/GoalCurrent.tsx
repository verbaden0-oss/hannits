import './_group.css'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, FieldIconButton, Icon, SimpleSheet } from './_primitives'
import { ru } from './_ru'

/** New-goal sheet in its initial state. Changes are kept only in component state. */
export function GoalCurrent() {
  const [title, setTitle] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [firstStep, setFirstStep] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [why, setWhy] = useState('')
  const [habitId, setHabitId] = useState('')
  const [skillId, setSkillId] = useState('')
  const [milestoneText, setMilestoneText] = useState('')
  const [milestones, setMilestones] = useState<string[]>([])

  const addMilestone = () => {
    const milestone = milestoneText.trim()
    if (!milestone) return
    setMilestones((previous) => [...previous, milestone])
    setMilestoneText('')
  }

  return (
    <div className="stride-creators">
      <SimpleSheet label={ru.goal.title} footer={<Button type="submit" form="stride-goal-sheet-form" disabled={!title.trim()}>{ru.goal.save}</Button>}>
        <div className="px-2 pb-2 pt-1">
          <form id="stride-goal-sheet-form" onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-1.5">
            <h2 className="text-title font-bold">{ru.goal.title}</h2>
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.goal.titleLabel}</span>
              <input className="field bg-background" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ru.goal.titlePlaceholder} aria-label={ru.goal.titleLabel} autoFocus />
            </label>
            <div className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.goal.dateLabel}</span>
              <div className="relative flex items-center">
                <input type="date" className={['field bg-background', targetDate ? 'pr-5' : ''].join(' ')} value={targetDate} onChange={(event) => setTargetDate(event.target.value)} aria-label={ru.goal.dateLabel} />
                {targetDate && <button type="button" onClick={() => setTargetDate('')} aria-label="Очистить срок" className="touch absolute right-0 flex items-center justify-center text-label-secondary">×</button>}
              </div>
            </div>
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.goal.firstStepLabel}</span>
              <input className="field bg-background" value={firstStep} onChange={(event) => setFirstStep(event.target.value)} placeholder={ru.goal.firstStepPlaceholder} aria-label={ru.goal.firstStepLabel} />
            </label>
            <button type="button" onClick={() => setAdvanced((value) => !value)} aria-expanded={advanced} className="touch flex items-center gap-1 self-start text-body font-medium text-accent">
              <FieldIconButton expanded={advanced} />
              {advanced ? ru.goal.less : ru.goal.more}
            </button>
            {advanced && (
              <div className="flex flex-col gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-caption font-semibold text-label-secondary">{ru.goal.whyLabel}</span>
                  <textarea className="field resize-none bg-background" rows={2} value={why} onChange={(event) => setWhy(event.target.value)} placeholder={ru.goal.whyPlaceholder} aria-label={ru.goal.whyLabel} />
                </label>
                <div className="flex gap-1">
                  <label className="flex flex-1 flex-col gap-0.5"><span className="text-caption font-semibold text-label-secondary">{ru.goal.linkedHabit}</span><select className="field bg-background" value={habitId} onChange={(event) => setHabitId(event.target.value)} aria-label={ru.goal.linkedHabit}><option value="">{ru.goal.none}</option><option value="local-reading">Читать</option></select></label>
                  <label className="flex flex-1 flex-col gap-0.5"><span className="text-caption font-semibold text-label-secondary">{ru.goal.linkedSkill}</span><select className="field bg-background" value={skillId} onChange={(event) => setSkillId(event.target.value)} aria-label={ru.goal.linkedSkill}><option value="">{ru.goal.none}</option><option value="local-guitar">Гитара</option></select></label>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-caption font-semibold text-label-secondary">{ru.goal.milestonesLabel}</span>
                  {milestones.length > 0 && <ul className="flex flex-col">{milestones.map((milestone, index) => <li key={`${milestone}-${index}`} className="flex items-center gap-1"><span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-separator text-transparent">✓</span><span className="flex-1 text-body">{milestone}</span><button type="button" onClick={() => setMilestones((items) => items.filter((_, i) => i !== index))} className="touch flex items-center justify-center text-label-secondary" aria-label={`Удалить: ${milestone}`}>×</button></li>)}</ul>}
                  <div className="flex items-center gap-1">
                    <input className="field flex-1 bg-background" value={milestoneText} onChange={(event) => setMilestoneText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addMilestone() } }} placeholder={ru.goal.milestonePlaceholder} aria-label={ru.goal.addMilestone} />
                    <Button variant="secondary" className="shrink-0 bg-background" onClick={addMilestone} disabled={!milestoneText.trim()} aria-label={ru.goal.addMilestone}><Icon icon={Plus} size={20} /></Button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
      </SimpleSheet>
    </div>
  )
}
