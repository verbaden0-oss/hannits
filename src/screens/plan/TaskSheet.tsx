import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import type { PracticeKey, Task, TaskRepeat } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, ConfirmSheet, Icon, Segmented, Sheet } from '../../design/components'
import { today } from '../../engine/dates'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { useSkillStore } from '../../state/skills'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'

const PRACTICES: PracticeKey[] = ['halt', 'urge', 'thought', 'lapse', 'safety']
const REPEATS: TaskRepeat[] = ['none', 'daily', 'weekdays', 'weekly']

export interface TaskSheetProps {
  open: boolean
  onClose: () => void
  /** null — новая задача. */
  task: Task | null
  /** Дата по умолчанию для новой задачи; null — «когда-нибудь». */
  defaultDate?: string | null
  defaultGoalId?: string | null
}

/**
 * Создание и правка задачи. Первый экран — только название, дата и время;
 * заметка, повтор, важность и связи раскрываются в «Дополнительно».
 */
export function TaskSheet({ open, onClose, task, defaultDate, defaultGoalId }: TaskSheetProps) {
  const add = useTaskStore((s) => s.add)
  const update = useTaskStore((s) => s.update)
  const toggle = useTaskStore((s) => s.toggle)
  const remove = useTaskStore((s) => s.remove)
  const goals = useGoalStore((s) => s.goals)
  const habits = useHabitStore((s) => s.habits)
  const skills = useSkillStore((s) => s.skills)
  const toast = useUiStore((s) => s.toast)

  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [duration, setDuration] = useState('')
  const [priority, setPriority] = useState<'1' | '2' | '3'>('1')
  const [repeat, setRepeat] = useState<TaskRepeat>('none')
  const [goalId, setGoalId] = useState('')
  const [habitId, setHabitId] = useState('')
  const [skillId, setSkillId] = useState('')
  const [practiceKey, setPracticeKey] = useState<PracticeKey | ''>('')
  const [advanced, setAdvanced] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(task?.title ?? '')
    setNote(task?.note ?? '')
    setDate(task ? (task.date ?? '') : (defaultDate === null ? '' : (defaultDate ?? today())))
    setTime(task?.time ?? '')
    setDuration(task?.durationMin ? String(task.durationMin) : '')
    setPriority(task ? (String(task.priority) as '1' | '2' | '3') : '1')
    setRepeat(task?.repeat ?? 'none')
    setGoalId(task?.goalId ?? defaultGoalId ?? '')
    setHabitId(task?.habitId ?? '')
    setSkillId(task?.skillId ?? '')
    setPracticeKey(task?.practiceKey ?? '')
    setAdvanced(false)
    setConfirmDelete(false)
  }, [open, task, defaultDate, defaultGoalId])

  const save = async () => {
    const name = title.trim()
    if (!name) return
    const payload = {
      title: name,
      note: note.trim() || null,
      date: date || null,
      time: time || null,
      durationMin: duration ? Math.max(1, Number(duration)) : null,
      priority: Number(priority) as 1 | 2 | 3,
      repeat,
      goalId: goalId || null,
      habitId: habitId || null,
      skillId: skillId || null,
      practiceKey: practiceKey || null,
    }
    try {
      if (task) await update(task.id, payload)
      else await add(payload)
      toast(ru.plan.task.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  const done = task?.status === 'done'

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={task ? ru.plan.task.editTitle : ru.plan.task.newTitle}
      footer={
        <Button onClick={() => void save()} disabled={!title.trim()}>
          {ru.plan.task.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
        <h2 className="text-title font-bold">{task ? ru.plan.task.editTitle : ru.plan.task.newTitle}</h2>

        <label className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.titleLabel}</span>
          <input
            className="field bg-background"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ru.plan.task.titlePlaceholder}
            aria-label={ru.plan.task.titleLabel}
            autoFocus
          />
        </label>

        <div className="flex gap-1">
          <label className="flex flex-1 flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.dateLabel}</span>
            <input type="date" className="field bg-background" value={date} onChange={(e) => setDate(e.target.value)} aria-label={ru.plan.task.dateLabel} />
          </label>
          <label className="flex w-[38%] flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.timeLabel}</span>
            <input type="time" className="field bg-background" value={time} onChange={(e) => setTime(e.target.value)} aria-label={ru.plan.task.timeLabel} />
          </label>
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => setDate('')} className="touch flex-1 text-left text-caption font-medium text-accent">
            {ru.plan.task.dateNone}
          </button>
          <button type="button" onClick={() => setTime('')} className="touch flex-1 text-right text-caption font-medium text-accent">
            {ru.plan.task.timeNone}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAdvanced((v) => !v)}
          aria-expanded={advanced}
          className="touch flex items-center gap-1 self-start text-body font-medium text-accent"
        >
          <Icon icon={advanced ? ChevronUp : ChevronDown} size={18} />
          {advanced ? ru.plan.task.less : ru.plan.task.more}
        </button>

        {advanced && (
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.noteLabel}</span>
              <textarea
                className="field resize-none bg-background"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={ru.plan.task.notePlaceholder}
                aria-label={ru.plan.task.noteLabel}
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.durationLabel}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                className="field bg-background"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder={ru.common.min}
                aria-label={ru.plan.task.durationLabel}
              />
            </label>

            <div className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.priorityLabel}</span>
              <Segmented<'1' | '2' | '3'>
                label={ru.plan.task.priorityLabel}
                value={priority}
                onChange={setPriority}
                options={[
                  { value: '1', label: ru.plan.task.priorities[0] },
                  { value: '2', label: ru.plan.task.priorities[1] },
                  { value: '3', label: ru.plan.task.priorities[2] },
                ]}
              />
            </div>

            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.repeatLabel}</span>
              <select className="field bg-background" value={repeat} onChange={(e) => setRepeat(e.target.value as TaskRepeat)} aria-label={ru.plan.task.repeatLabel}>
                {REPEATS.map((key) => (
                  <option key={key} value={key}>
                    {ru.plan.task.repeats[key]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.goalLabel}</span>
              <select className="field bg-background" value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label={ru.plan.task.goalLabel}>
                <option value="">{ru.plan.task.goalNone}</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex gap-1">
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.habitLabel}</span>
                <select className="field bg-background" value={habitId} onChange={(e) => setHabitId(e.target.value)} aria-label={ru.plan.task.habitLabel}>
                  <option value="">{ru.plan.task.habitNone}</option>
                  {habits.map((habit) => (
                    <option key={habit.id} value={habit.id}>
                      {habit.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.skillLabel}</span>
                <select className="field bg-background" value={skillId} onChange={(e) => setSkillId(e.target.value)} aria-label={ru.plan.task.skillLabel}>
                  <option value="">{ru.plan.task.skillNone}</option>
                  {skills.map((skill) => (
                    <option key={skill.id} value={skill.id}>
                      {skill.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.practiceLabel}</span>
              <select
                className="field bg-background"
                value={practiceKey}
                onChange={(e) => setPracticeKey(e.target.value as PracticeKey | '')}
                aria-label={ru.plan.task.practiceLabel}
              >
                <option value="">{ru.plan.task.practiceNone}</option>
                {PRACTICES.map((key) => (
                  <option key={key} value={key}>
                    {ru.plan.recovery.practice[key].title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {task && (
          <div className="row-separator mt-1 flex items-center gap-1 pt-1">
            <button
              type="button"
              onClick={() => {
                void toggle(task.id).then(() => {
                  toast(done ? ru.plan.task.reopen : ru.plan.task.doneToast)
                  onClose()
                })
              }}
              className="touch flex-1 text-left text-body font-medium text-accent"
            >
              {done ? ru.plan.task.reopen : ru.plan.task.markDone}
            </button>
            <button type="button" onClick={() => setConfirmDelete(true)} className="touch flex items-center gap-0.5 text-body font-medium text-danger">
              <Icon icon={Trash2} size={18} />
              {ru.plan.task.delete}
            </button>
          </div>
        )}
      </div>

      <ConfirmSheet
        open={confirmDelete}
        title={ru.plan.task.deleteTitle(task?.title ?? '')}
        message={ru.plan.task.deleteHint}
        confirmLabel={ru.plan.task.deleteAction}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (!task) return
          void remove(task.id).then(() => {
            toast(ru.plan.task.deleted)
            onClose()
          })
        }}
      />
    </Sheet>
  )
}
