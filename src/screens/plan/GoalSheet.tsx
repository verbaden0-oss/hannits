import { useEffect, useState } from 'react'
import { Check, Plus, Trash2, X } from 'lucide-react'
import type { Goal } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, ConfirmSheet, Icon, Sheet } from '../../design/components'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { useSkillStore } from '../../state/skills'
import { useUiStore } from '../../state/ui'

export interface GoalSheetProps {
  open: boolean
  onClose: () => void
  /** null — новая цель. */
  goal: Goal | null
  /** Создать задачу, связанную с целью. */
  onAddTask?: (goal: Goal) => void
}

/** Цель: «ради чего», срок, этапы и связь с привычкой или навыком. */
export function GoalSheet({ open, onClose, goal, onAddTask }: GoalSheetProps) {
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
  const [milestoneText, setMilestoneText] = useState('')
  const [draftMilestones, setDraftMilestones] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(goal?.title ?? '')
    setWhy(goal?.why ?? '')
    setTargetDate(goal?.targetDate ?? '')
    setHabitId(goal?.habitId ?? '')
    setSkillId(goal?.skillId ?? '')
    setMilestoneText('')
    setDraftMilestones([])
    setConfirmDelete(false)
  }, [open, goal?.id])

  const save = async () => {
    const name = title.trim()
    if (!name) return
    try {
      if (goal) {
        await update(goal.id, { title: name, why: why.trim() || null, targetDate: targetDate || null, habitId: habitId || null, skillId: skillId || null })
      } else {
        const id = await add({ title: name, why: why.trim() || null, targetDate: targetDate || null, habitId: habitId || null, skillId: skillId || null })
        for (const milestone of draftMilestones) await addMilestone(id, milestone)
      }
      toast(ru.plan.goal.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  const addDraftMilestone = () => {
    const text = milestoneText.trim()
    if (!text) return
    if (goal) void addMilestone(goal.id, text)
    else setDraftMilestones((prev) => [...prev, text])
    setMilestoneText('')
  }

  const done = goal?.status === 'done'

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={goal ? ru.plan.goal.editTitle : ru.plan.goal.newTitle}
      footer={
        <Button onClick={() => void save()} disabled={!title.trim()}>
          {ru.plan.goal.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
        <h2 className="text-title font-bold">{goal ? ru.plan.goal.editTitle : ru.plan.goal.newTitle}</h2>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.titleLabel}</span>
          <input
            className="field bg-background"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ru.plan.goal.titlePlaceholder}
            aria-label={ru.plan.goal.titleLabel}
            autoFocus
          />
        </label>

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

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.goal.dateLabel}</span>
          <input type="date" className="field bg-background" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} aria-label={ru.plan.goal.dateLabel} />
        </label>
        <button type="button" onClick={() => setTargetDate('')} className="touch self-start text-caption font-medium text-accent">
          {ru.plan.goal.dateNone}
        </button>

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
                    onClick={() => void toggleMilestone(goal.id, milestone.id)}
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
                    onClick={() => void removeMilestone(goal.id, milestone.id)}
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
                if (e.key === 'Enter') addDraftMilestone()
              }}
              placeholder={ru.plan.goal.milestonePlaceholder}
              aria-label={ru.plan.goal.addMilestone}
            />
            <Button variant="secondary" className="shrink-0 bg-background" onClick={addDraftMilestone} disabled={!milestoneText.trim()} aria-label={ru.plan.goal.addMilestone}>
              <Icon icon={Plus} size={20} />
            </Button>
          </div>
        </div>

        {goal && (
          <div className="row-separator mt-1 flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                void setStatus(goal.id, done ? 'active' : 'done').then(() => {
                  toast(ru.plan.goal.saved)
                  onClose()
                })
              }}
              className="touch text-body font-medium text-accent"
            >
              {done ? ru.plan.goal.reopen : ru.plan.goal.markDone}
            </button>
            {onAddTask && (
              <button
                type="button"
                onClick={() => {
                  onClose()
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
      </div>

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
            onClose()
          })
        }}
      />
    </Sheet>
  )
}
