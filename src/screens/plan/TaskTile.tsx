import { AlertCircle, CalendarCheck, Circle, Clock, MoveRight, Pencil, Trash2 } from 'lucide-react'
import type { Task } from '../../db/types'
import { ru } from '../../content/ru'
import { EntityTile, Icon, type ActionMenuItem } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import type { PlanLabels } from '../../state/planView'
import { generateTaskTileAdvice } from '../../engine/coach/tileAdvice'
import { requestTileAdvice } from '../../state/coachTileAdvice'

function metaOf(task: Task, labels: PlanLabels, overdue: boolean): string {
  const parts: string[] = []
  if (overdue && task.status !== 'done') parts.push(ru.plan.task.overdueShort)
  if (task.time) parts.push(task.time)
  if (task.durationMin) parts.push(ru.plan.minutes(task.durationMin))
  if (task.goalId && labels.goalTitles[task.goalId]) parts.push(labels.goalTitles[task.goalId])
  if (task.habitId && labels.habitTitles[task.habitId]) parts.push(ru.plan.linkedHabit(labels.habitTitles[task.habitId]))
  if (task.skillId && labels.skillTitles[task.skillId]) parts.push(ru.plan.linkedSkill(labels.skillTitles[task.skillId]))
  if (task.practiceKey) {
    const practiceCopy = ru.plan.recovery.practice[task.practiceKey]
    if (practiceCopy) parts.push(ru.plan.practiceTask(practiceCopy.title))
  }
  if (parts.length > 0) return parts.join(' · ')
  return task.date === null ? ru.plan.task.somedayShort : ru.plan.anytime
}

export interface TaskTileProps {
  task: Task
  labels: PlanLabels
  todayDate: string
  tomorrowDate: string
  wide?: boolean
  onToggle: () => void
  onOpen: () => void
  onRescheduleToday: () => void
  onRescheduleTomorrow: () => void
  onDelete: () => void
}

/**
 * Плитка задачи: 1 тап переворачивает и отмечает выполненной,
 * меню «…» переносит на сегодня/завтра, открывает правку или удаляет.
 */
export function TaskTile({
  task,
  labels,
  todayDate,
  tomorrowDate,
  wide = false,
  onToggle,
  onOpen,
  onRescheduleToday,
  onRescheduleTomorrow,
  onDelete,
}: TaskTileProps) {
  const done = task.status === 'done'
  const overdue = !done && task.date !== null && task.date < todayDate
  const meta = metaOf(task, labels, overdue)
  const color = overdue ? 'var(--color-warning)' : 'var(--color-accent)'

  const leading = overdue ? (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning/15 text-warning">
      <Icon icon={AlertCircle} size={20} />
    </span>
  ) : task.time ? (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
      <Icon icon={Clock} size={20} />
    </span>
  ) : (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-fill text-label-secondary">
      <Icon icon={Circle} size={20} />
    </span>
  )

  const items: ActionMenuItem[] = []
  if (!done && (overdue || task.date !== todayDate)) {
    items.push({ id: 'today', icon: CalendarCheck, label: ru.plan.task.rescheduleToday, onSelect: onRescheduleToday })
  }
  if (!done && task.date !== tomorrowDate) {
    items.push({ id: 'tomorrow', icon: MoveRight, label: ru.plan.task.rescheduleTomorrow, onSelect: onRescheduleTomorrow })
  }
  items.push({ id: 'edit', icon: Pencil, label: ru.today.actionEdit, onSelect: onOpen })
  items.push({ id: 'delete', icon: Trash2, label: ru.plan.task.delete, danger: true, dividerBefore: true, onSelect: onDelete })

  const advice = generateTaskTileAdvice({
    task,
    overdue,
    lexicon: ru.coachAi.taskAdvice,
  })
  const adviceTarget = {
    id: task.id,
    kind: 'task' as const,
    title: task.title,
    details: {
      date: task.date,
      time: task.time,
      duration: task.durationMin,
      goal: task.goalId ? labels.goalTitles[task.goalId] : null,
      postponed: task.postponedCount,
    },
  }

  return (
    <EntityTile
      flipped={done}
      toggle
      wide={wide}
      color={color}
      advice={advice}
      requestAdvice={() => requestTileAdvice(adviceTarget)}
      requestAdviceKey={JSON.stringify(adviceTarget)}
      label={`${task.title}. ${meta}`}
      leading={leading}
      title={task.title}
      meta={<span className={['truncate tabular-nums', overdue ? 'text-warning' : ''].join(' ')}>{meta}</span>}
      doneMeta={<span className="truncate">{ru.plan.task.doneStatus}</span>}
      onPress={() => {
        haptic(done ? 10 : HAPTIC_SUCCESS)
        onToggle()
      }}
      menu={{ label: ru.today.tileMore(task.title), items }}
    />
  )
}

export interface TaskGridProps {
  tasks: readonly Task[]
  labels: PlanLabels
  todayDate: string
  tomorrowDate: string
  onToggle: (task: Task) => void
  onOpen: (task: Task) => void
  onRescheduleToday: (task: Task) => void
  onRescheduleTomorrow: (task: Task) => void
  onDelete: (task: Task) => void
}

/** Сетка плиток задач (2 колонки, единственная задача — во всю ширину). */
export function TaskGrid({
  tasks,
  labels,
  todayDate,
  tomorrowDate,
  onToggle,
  onOpen,
  onRescheduleToday,
  onRescheduleTomorrow,
  onDelete,
}: TaskGridProps) {
  return (
    <div className="grid grid-cols-2 gap-1">
      {tasks.map((task) => (
        <TaskTile
          key={task.id}
          task={task}
          labels={labels}
          todayDate={todayDate}
          tomorrowDate={tomorrowDate}
          wide={tasks.length === 1}
          onToggle={() => onToggle(task)}
          onOpen={() => onOpen(task)}
          onRescheduleToday={() => onRescheduleToday(task)}
          onRescheduleTomorrow={() => onRescheduleTomorrow(task)}
          onDelete={() => onDelete(task)}
        />
      ))}
    </div>
  )
}
