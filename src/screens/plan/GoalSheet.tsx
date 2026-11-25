import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react'
import type { Goal } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, ConfirmSheet, Icon, Sheet } from '../../design/components'
import { goalCreatorSeeds } from '../../engine/creatorSuggestions'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { useSkillStore } from '../../state/skills'
import { useUiStore } from '../../state/ui'

export interface GoalFormProps {
  formId: string
  active: boolean
  goal: Goal | null
  onDone: () => void
  onCanSaveChange: (canSave: boolean) => void
  onAddTask?: (goal: Goal) => void
  hideTitle?: boolean
}

export function GoalForm({ formId, active, goal, onDone, onCanSaveChange, onAddTask, hideTitle = false }: GoalFormProps) {
  const add = useGoalStore((s) => s.add)
  const update = useGoalStore((s) => s.update)
  const remove = useGoalStore((s) => s.remove)
  const addMilestone = useGoalStore((s) => s.addMilestone)
  const toggleMilestone = useGoalStore((s) => s.toggleMilestone)
  const removeMilestone = useGoalStore((s) => s.removeMilestone)
  const setStatus = useGoalStore((s) => s.setStatus)
  const habits = useHabitStore((s) => s.habits)
  const skills = useSkillStore((s) => s.skills)
  const toast = useUiStore((s) => s.toast)

  const [title, setTitle] = useState('')
  const [why, setWhy] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [habitId, setHabitId] = useState('')
  const [skillId, setSkillId] = useState('')
  const [firstStep, setFirstStep] = useState('')
  const [milestoneText, setMilestoneText] = useState('')
  const [draftMilestones, setDraftMilestones] = useState<string[]>([])
  const [advanced, setAdvanced] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const { habit: suggestedHabit, skill: suggestedSkill } = useMemo(() => goalCreatorSeeds(habits, skills), [habits, skills])

  useEffect(() => {
    if (!active) return
    setTitle(goal?.title ?? '')
    setWhy(goal?.why ?? '')
    setTargetDate(goal?.targetDate ?? '')
    setHabitId(goal?.habitId ?? '')
    setSkillId(goal?.skillId ?? '')
    setFirstStep('')
    setMilestoneText('')
    setDraftMilestones([])
    // При редактировании цели с дополнительными данными раскрываем детали; новую цель начинаем с главного.
    setAdvanced(Boolean(goal && (goal.milestones.length > 0 || goal.why || goal.targetDate || goal.habitId || goal.skillId)))
    setConfirmDelete(false)
  }, [active, goal?.id])

  useEffect(() => {
    onCanSaveChange(title.trim().length > 0 && !saving)
  }, [title, saving, onCanSaveChange])

  let extraCount = 0
  if (why.trim()) extraCount += 1
  if (targetDate) extraCount += 1
  if (habitId) extraCount += 1
  if (skillId) extraCount += 1
  const milestoneCount = goal ? goal.milestones.length : draftMilestones.length
  if (milestoneCount > 0) extraCount += 1

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const name = title.trim()
    if (!name || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      if (goal) {
        await update(goal.id, { title: name, why: why.trim() || null, targetDate: targetDate || null, habitId: habitId || null, skillId: skillId || null })
      } else {
        await add(
          { title: name, why: why.trim() || null, targetDate: targetDate || null, habitId: habitId || null, skillId: skillId || null },
          [firstStep, ...draftMilestones],
        )
      }
      toast(ru.plan.goal.saved)
      onDone()
    } catch {
      toast(ru.common.saveError)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const addDraftMilestone = () => {
    const text = milestoneText.trim()
    if (!text) return
    if (goal) {
      void addMilestone(goal.id, text).then(() => setMilestoneText('')).catch(() => toast(ru.common.saveError))
    } else {
      setDraftMilestones((prev) => [...prev, text])
      setMilestoneText('')
    }
  }

  const done = goal?.status === 'done'
  const moreLabel = advanced ? ru.plan.goal.less : extraCount > 0 ? ru.plan.goal.moreCount(extraCount) : ru.plan.goal.more
  const startFromHabit = () => {
    if (!suggestedHabit) return
    setHabitId(suggestedHabit.id)
    if (!title.trim()) setTitle(ru.plan.goal.fromHabit(suggestedHabit.title))
    if (!firstStep.trim()) setFirstStep(suggestedHabit.mini)
    setAdvanced(true)
  }
  const startFromSkill = () => {
    if (!suggestedSkill) return
    setSkillId(suggestedSkill.id)
    if (!title.trim()) setTitle(ru.plan.goal.fromSkill(suggestedSkill.title))
    if (!firstStep.trim() && suggestedSkill.goal.trim()) setFirstStep(suggestedSkill.goal)
    setAdvanced(true)
  }

  return (
    <>
      <form id={formId} onSubmit={(e) => void save(e)} aria-busy={saving} className="flex flex-col gap-1.5">
        {!hideTitle && <h2 className="text-title font-bold">{goal ? ru.plan.goal.editTitle : ru.plan.goal.newTitle}</h2>}

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.titleLabel}</span>
          <input
            className="field bg-background"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ru.plan.goal.titlePlaceholder}
            aria-label={ru.plan.goal.titleLabel}
          />
        </label>

        {!goal && (
          <label className="flex flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.firstStepLabel}</span>
            <input
              className="field bg-background"
              value={firstStep}
              onChange={(e) => setFirstStep(e.target.value)}
              placeholder={ru.plan.goal.firstStepPlaceholder}
              aria-label={ru.plan.goal.firstStepLabel}
            />
          </label>
        )}

        {!goal && !advanced && (suggestedHabit || suggestedSkill) && (
          <section className="flex flex-col gap-0.5" aria-label={ru.plan.goal.startFromActivity}>
            <div>
              <p className="text-body font-semibold">{ru.plan.goal.startFromActivity}</p>
              <p className="text-caption text-label-secondary">{ru.plan.goal.startFromActivityHint}</p>
            </div>
            {suggestedHabit && (
              <button
                type="button"
                onClick={startFromHabit}
                aria-label={`${ru.plan.goal.habitSeedLabel}: ${suggestedHabit.title}`}
                className="touch flex min-h-[var(--stride-touch)] items-center gap-1.5 rounded-card border border-separator bg-card px-1.5 py-1 text-left"
              >
                <span className="flex flex-1 flex-col">
                  <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.habitSeedLabel}</span>
                  <span className="text-body font-medium">{suggestedHabit.title}</span>
                </span>
                <Icon icon={Plus} size={18} className="text-accent" />
              </button>
            )}
            {suggestedSkill && (
              <button
                type="button"
                onClick={startFromSkill}
                aria-label={`${ru.plan.goal.skillSeedLabel}: ${suggestedSkill.title}`}
                className="touch flex min-h-[var(--stride-touch)] items-center gap-1.5 rounded-card border border-separator bg-card px-1.5 py-1 text-left"
              >
                <span className="flex flex-1 flex-col">
                  <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.skillSeedLabel}</span>
                  <span className="text-body font-medium">{suggestedSkill.title}</span>
                </span>
                <Icon icon={Plus} size={18} className="text-accent" />
              </button>
            )}
          </section>
        )}

        <button
          type="button"
          onClick={() => setAdvanced((v) => !v)}
          aria-expanded={advanced}
          className="touch flex items-center gap-1 self-start text-body font-medium text-accent"
        >
          <Icon icon={advanced ? ChevronUp : ChevronDown} size={18} />
          {moreLabel}
        </button>

        {advanced && (
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.whyLabel}</span>
              <textarea
                className="field resize-none bg-background"
                rows={2}
                value={why}
                onChange={(e) => setWhy(e.target.value)}
                placeholder={ru.plan.goal.whyPlaceholder}
                aria-label={ru.plan.goal.whyLabel}
              />
            </label>

            <div className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.dateLabel}</span>
              <div className="relative flex items-center">
                <input
                  type="date"
                  className={['field bg-background', targetDate ? 'pr-5' : ''].join(' ')}
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  aria-label={ru.plan.goal.dateLabel}
                />
                {targetDate && (
                  <button
                    type="button"
                    onClick={() => setTargetDate('')}
                    aria-label={ru.plan.goal.clearDate}
                    className="touch absolute right-0 flex items-center justify-center text-label-secondary"
                  >
                    <Icon icon={X} size={16} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-1">
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.linkedHabit}</span>
                <select className="field bg-background" value={habitId} onChange={(e) => setHabitId(e.target.value)} aria-label={ru.plan.goal.linkedHabit}>
                  <option value="">{ru.plan.goal.none}</option>
                  {habits.map((habit) => (
                    <option key={habit.id} value={habit.id}>
                      {habit.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.linkedSkill}</span>
                <select className="field bg-background" value={skillId} onChange={(e) => setSkillId(e.target.value)} aria-label={ru.plan.goal.linkedSkill}>
                  <option value="">{ru.plan.goal.none}</option>
                  {skills.map((skill) => (
                    <option key={skill.id} value={skill.id}>
                      {skill.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.milestonesLabel}</span>
              {goal && goal.milestones.length > 0 && (
                <ul className="flex flex-col">
                  {goal.milestones.map((milestone) => (
                    <li key={milestone.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void toggleMilestone(goal.id, milestone.id).catch(() => toast(ru.common.saveError))}
                        aria-pressed={milestone.done}
                        aria-label={milestone.title}
                        className="touch flex shrink-0 items-center justify-center"
                      >
                        <span
                          className={[
                            'flex size-6 items-center justify-center rounded-full border-2',
                            milestone.done ? 'border-accent bg-accent text-on-accent' : 'border-separator text-transparent',
                          ].join(' ')}
                        >
                          <Icon icon={Check} size={15} strokeWidth={3} />
                        </span>
                      </button>
                      <span className={['flex-1 text-body', milestone.done ? 'text-label-secondary line-through' : ''].join(' ')}>{milestone.title}</span>
                      <button
                        type="button"
                        onClick={() => void removeMilestone(goal.id, milestone.id).catch(() => toast(ru.common.saveError))}
                        aria-label={`${ru.plan.task.delete}: ${milestone.title}`}
                        className="touch flex items-center justify-center text-label-secondary"
                      >
                        <Icon icon={X} size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!goal && draftMilestones.length > 0 && (
                <ul className="flex flex-col">
                  {draftMilestones.map((milestone, i) => (
                    <li key={`${milestone}-${i}`} className="flex items-center gap-1">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-separator text-transparent">
                        <Icon icon={Check} size={15} strokeWidth={3} />
                      </span>
                      <span className="flex-1 text-body">{milestone}</span>
                      <button
                        type="button"
                        onClick={() => setDraftMilestones((prev) => [...prev.slice(0, i), ...prev.slice(i + 1)])}
                        aria-label={`${ru.plan.task.delete}: ${milestone}`}
                        className="touch flex items-center justify-center text-label-secondary"
                      >
                        <Icon icon={X} size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {goal && goal.milestones.length === 0 && !draftMilestones.length && <p className="text-caption text-label-secondary">{ru.plan.goal.noMilestones}</p>}
              <div className="flex items-center gap-1">
                <input
                  className="field flex-1 bg-background"
                  value={milestoneText}
                  onChange={(e) => setMilestoneText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addDraftMilestone()
                    }
                  }}
                  placeholder={ru.plan.goal.milestonePlaceholder}
                  aria-label={ru.plan.goal.addMilestone}
                />
                <Button variant="secondary" className="shrink-0 bg-background" onClick={addDraftMilestone} disabled={!milestoneText.trim()} aria-label={ru.plan.goal.addMilestone}>
                  <Icon icon={Plus} size={20} />
                </Button>
              </div>
            </div>
          </div>
        )}

        {goal && (
          <div className="row-separator mt-1 flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                void setStatus(goal.id, done ? 'active' : 'done').then(() => {
                  toast(ru.plan.goal.saved)
                  onDone()
                }).catch(() => toast(ru.common.saveError))
              }}
              className="touch text-body font-medium text-accent"
            >
              {done ? ru.plan.goal.reopen : ru.plan.goal.markDone}
            </button>
            {onAddTask && (
              <button
                type="button"
                onClick={() => {
                  onDone()
                  onAddTask(goal)
                }}
                className="touch text-body font-medium text-accent"
              >
                {ru.plan.goal.addTask}
              </button>
            )}
            <button type="button" onClick={() => setConfirmDelete(true)} className="touch ml-auto flex items-center gap-0.5 text-body font-medium text-danger">
              <Icon icon={Trash2} size={18} />
              {ru.plan.goal.delete}
            </button>
          </div>
        )}
      </form>

      <ConfirmSheet
        open={confirmDelete}
        title={ru.plan.goal.deleteTitle(goal?.title ?? '')}
        message={ru.plan.goal.deleteHint}
        confirmLabel={ru.plan.goal.deleteAction}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (!goal) return
          void remove(goal.id).then(() => {
            toast(ru.plan.goal.deleted)
            onDone()
          }).catch(() => toast(ru.common.saveError))
        }}
      />
    </>
  )
}

export interface GoalSheetProps {
  open: boolean
  onClose: () => void
  onBack?: () => void
  /** null — новая цель. */
  goal: Goal | null
  /** Создать задачу, связанную с целью. */
  onAddTask?: (goal: Goal) => void
}

/** Цель: название и срок на первом уровне; «ради чего», связи и этапы — в «Дополнительно». */
export function GoalSheet({ open, onClose, onBack, goal, onAddTask }: GoalSheetProps) {
  const [canSave, setCanSave] = useState(false)
  const formId = 'stride-goal-sheet-form'

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={onBack}
      label={goal ? ru.plan.goal.editTitle : ru.plan.goal.newTitle}
      footer={
        <Button type="submit" form={formId} disabled={!canSave}>
          {ru.plan.goal.save}
        </Button>
      }
    >
      <div className="px-2 pb-2 pt-1">
        <GoalForm formId={formId} active={open} goal={goal} onDone={onClose} onCanSaveChange={setCanSave} onAddTask={onAddTask} />
      </div>
    </Sheet>
  )
}
