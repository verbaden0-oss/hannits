import { Check, ChevronRight, Clock, MoveRight } from 'lucide-react'
import type { Task } from '../../db/types'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import type { PlanLabels } from '../../state/planView'

export interface TaskRowProps {
  task: Task
  labels: PlanLabels
  onOpen: () => void
  onToggle: () => void
  /** Просроченная задача: мягкие действия «перенести на сегодня». */
  onReschedule?: () => void
}

function metaOf(task: Task, labels: PlanLabels): string {
  const parts: string[] = []
  if (task.time) parts.push(task.time)
  if (task.durationMin) parts.push(ru.plan.minutes(task.durationMin))
  if (task.goalId && labels.goalTitles[task.goalId]) parts.push(labels.goalTitles[task.goalId])
  if (task.habitId && labels.habitTitles[task.habitId]) parts.push(ru.plan.linkedHabit(labels.habitTitles[task.habitId]))
  if (task.skillId && labels.skillTitles[task.skillId]) parts.push(ru.plan.linkedSkill(labels.skillTitles[task.skillId]))
  if (task.practiceKey) parts.push(ru.plan.practiceTask(ru.plan.recovery.practice[task.practiceKey].title))
  return parts.join(' · ')
}

/** Строка задачи: отметка, название и связи. Просроченную можно сразу перенести на сегодня. */
export function TaskRow({ task, labels, onOpen, onToggle, onReschedule }: TaskRowProps) {
  const done = task.status === 'done'
  const meta = metaOf(task, labels)
  return (
    <div className="flex items-center gap-1 p-1">
      <button
        type="button"
        onClick={onToggle}
        aria-label={ru.plan.task.toggleLabel(task.title)}
        aria-pressed={done}
        className="touch flex shrink-0 items-center justify-center"
      >
        <span
          className={[
            'flex size-6 items-center justify-center rounded-full border-2 transition-colors duration-200',
            done ? 'border-accent bg-accent text-on-accent' : 'border-separator text-transparent',
          ].join(' ')}
        >
          <Icon icon={Check} size={15} strokeWidth={3} />
        </span>
      </button>
      <button type="button" onClick={onOpen} aria-label={ru.plan.task.openLabel(task.title)} className="touch flex min-w-0 flex-1 flex-col items-start text-left">
        <span className={['w-full truncate text-body font-medium', done ? 'text-label-secondary line-through' : ''].join(' ')}>{task.title}</span>
        {meta && <span className="w-full truncate text-caption text-label-secondary">{meta}</span>}
      </button>
      {onReschedule && (
        <button
          type="button"
          onClick={onReschedule}
          aria-label={`${ru.plan.task.reschedule}: ${task.title}`}
          className="touch flex shrink-0 items-center gap-0.5 px-1 text-caption font-medium text-accent"
        >
          <Icon icon={MoveRight} size={16} />
          {ru.plan.task.rescheduleToday}
        </button>
      )}
      <Icon icon={ChevronRight} size={16} className="shrink-0 text-label-secondary" />
    </div>
  )
}

export interface TaskListProps {
  tasks: readonly Task[]
  labels: PlanLabels
  onOpen: (task: Task) => void
  onToggle: (task: Task) => void
  onReschedule?: (task: Task) => void
}

/** Список задач одной карточкой с волосками между строками (как настройки iOS). */
export function TaskList({ tasks, labels, onOpen, onToggle, onReschedule }: TaskListProps) {
  return (
    <Card padding={1}>
      <ul className="flex flex-col">
        {tasks.map((task, i) => (
          <li key={task.id} className={i > 0 ? 'row-separator-icon' : ''}>
            <TaskRow
              task={task}
              labels={labels}
              onOpen={() => onOpen(task)}
              onToggle={() => onToggle(task)}
              onReschedule={onReschedule ? () => onReschedule(task) : undefined}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Пустая строка «в любое время» с часами — подсказка, а не ошибка. */
export function EmptyHint({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-1 px-1 text-caption text-label-secondary">
      <Icon icon={Clock} size={14} />
      {children}
    </p>
  )
}
