import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, Trash2, X } from 'lucide-react'
import type { PracticeKey, Task, TaskRepeat } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, ConfirmSheet, Icon, Segmented, Sheet, Toggle } from '../../design/components'
import { today } from '../../engine/dates'
import { useGoalStore } from '../../state/goals'
import { useHabitStore } from '../../state/habits'
import { useSkillStore } from '../../state/skills'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'

const PRACTICES: PracticeKey[] = [
  'halt',
  'urge',
  'thought',
  'lapse',
  'safety',
  'cognitiveDistortions',
  'casinoDeconstructor',
  'logicTrainer',
]
const REPEATS: TaskRepeat[] = ['none', 'daily', 'weekdays', 'weekly']

export interface TaskFormProps {
  formId: string
  /** Сброс полей при смене ключа сессии или открытии. */
  active: boolean
  task: Task | null
  defaultDate?: string | null
  defaultGoalId?: string | null
  onDone: () => void
  onCanSaveChange: (canSave: boolean) => void
  /** Скрыть встроенный заголовок (если родитель рисует свой с кнопкой «Назад»). */
  hideTitle?: boolean
}

export function TaskForm({ formId, active, task, defaultDate, defaultGoalId, onDone, onCanSaveChange, hideTitle = false }: TaskFormProps) {
  const add = useTaskStore((s) => s.add)
  const update = useTaskStore((s) => s.update)
  const toggle = useTaskStore((s) => s.toggle)
  const remove = useTaskStore((s) => s.remove)
  const goals = useGoalStore((s) => s.goals)
  const habits = useHabitStore((s) => s.habits)
  const skills = useSkillStore((s) => s.skills)
  const toast = useUiStore((s) => s.toast)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [remind, setRemind] = useState(false)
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
    if (!active) return
    setTitle(task?.title ?? '')
    setNote(task?.note ?? '')
    setDate(task ? (task.date ?? '') : defaultDate === null ? '' : (defaultDate ?? today()))
    setTime(task?.time ?? '')
    setRemind(task ? (task.remindConfigured === true ? task.remind : Boolean(task.time)) : false)
    setDuration(task?.durationMin ? String(task.durationMin) : '')
    setPriority(task ? (String(task.priority) as '1' | '2' | '3') : '1')
    setRepeat(task?.repeat ?? 'none')
    setGoalId(task?.goalId ?? defaultGoalId ?? '')
    setHabitId(task?.habitId ?? '')
    setSkillId(task?.skillId ?? '')
    setPracticeKey(task?.practiceKey ?? '')
    setAdvanced(false)
    setConfirmDelete(false)
  }, [active, task, defaultDate, defaultGoalId])

  useEffect(() => {
    onCanSaveChange(title.trim().length > 0 && !saving)
  }, [title, saving, onCanSaveChange])

  let extraCount = 0
  if (note.trim()) extraCount += 1
  if (duration) extraCount += 1
  if (priority !== '1') extraCount += 1
  if (repeat !== 'none') extraCount += 1
  if (goalId) extraCount += 1
  if (habitId) extraCount += 1
  if (skillId) extraCount += 1
  if (practiceKey) extraCount += 1

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const name = title.trim()
    if (!name || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const payload = {
      title: name,
      note: note.trim() || null,
      date: date || null,
      time: time || null,
      remind,
      remindConfigured: true,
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
      onDone()
    } catch {
      toast(ru.common.saveError)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const done = task?.status === 'done'
  const moreLabel = advanced ? ru.plan.task.less : extraCount > 0 ? ru.plan.task.moreCount(extraCount) : ru.plan.task.more

  return (
    <>
      <form id={formId} onSubmit={(e) => void save(e)} aria-busy={saving} className="flex flex-col gap-1.5">
        {!hideTitle && <h2 className="text-title font-bold">{task ? ru.plan.task.editTitle : ru.plan.task.newTitle}</h2>}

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
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.dateLabel}</span>
            <div className="relative flex items-center">
              <input
                type="date"
                className={['field bg-background', date ? 'pr-5' : ''].join(' ')}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label={ru.plan.task.dateLabel}
              />
              {date && (
                <button
                  type="button"
                  onClick={() => setDate('')}
                  aria-label={ru.plan.task.clearDate}
                  className="touch absolute right-0 flex items-center justify-center text-label-secondary"
                >
                  <Icon icon={X} size={16} />
                </button>
              )}
            </div>
          </div>

          <div className="flex w-[40%] flex-col gap-0.5">
            <span className="text-caption font-semibold text-label-secondary">{ru.plan.task.timeLabel}</span>
            <div className="relative flex items-center">
              <input
                type="time"
                className={['field bg-background', time ? 'pr-5' : ''].join(' ')}
                value={time}
                onChange={(e) => {
                  const next = e.target.value
                  setTime(next)
                  if (!next) setRemind(false)
                  else if (!time) setRemind(true)
                }}
                aria-label={ru.plan.task.timeLabel}
              />
              {time && (
                <button
                  type="button"
                  onClick={() => {
                    setTime('')
                    setRemind(false)
                  }}
                  aria-label={ru.plan.task.clearTime}
                  className="touch absolute right-0 flex items-center justify-center text-label-secondary"
                >
                  <Icon icon={X} size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        {time && (
          <div className="rounded-card border border-separator bg-background px-1">
            <Toggle checked={remind} onChange={setRemind} label={ru.plan.task.remindLabel}>
              {ru.plan.task.remindLabel}
            </Toggle>
            <p className="px-1 pb-1 text-caption text-label-secondary">{ru.plan.task.remindHint}</p>
          </div>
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
                  onDone()
                }).catch(() => toast(ru.common.saveError))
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
      </form>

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
            onDone()
          }).catch(() => toast(ru.common.saveError))
        }}
      />
    </>
  )
}

export interface TaskSheetProps {
  open: boolean
  onClose: () => void
  onBack?: () => void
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
export function TaskSheet({ open, onClose, onBack, task, defaultDate, defaultGoalId }: TaskSheetProps) {
  const [canSave, setCanSave] = useState(false)
  const formId = 'stride-task-sheet-form'

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={onBack}
      label={task ? ru.plan.task.editTitle : ru.plan.task.newTitle}
      footer={
        <Button type="submit" form={formId} disabled={!canSave}>
          {ru.plan.task.save}
        </Button>
      }
    >
      <div className="px-2 pb-2 pt-1">
        <TaskForm
          formId={formId}
          active={open}
          task={task}
          defaultDate={defaultDate}
          defaultGoalId={defaultGoalId}
          onDone={onClose}
          onCanSaveChange={setCanSave}
        />
      </div>
    </Sheet>
  )
}
