import { Check, Circle, Clock3 } from 'lucide-react'
import type { Task } from '../../db/types'
import { ru } from '../../content/ru'
import { ActionMenu, Icon, type ActionMenuItem } from '../../design/components'
import type { PlanLabels } from '../../state/planView'
import { agendaTaskDetails } from '../../state/agenda'

export interface TaskRowProps {
  task: Task
  labels: PlanLabels
  onToggle: () => void
  onOpen: () => void
  onGoalClick: (goalId: string) => void
  menuItems: ActionMenuItem[]
}

export function TaskRow({ task, labels, onToggle, onOpen, onGoalClick, menuItems }: TaskRowProps) {
  const done = task.status === 'done'
  const goalTitle = task.goalId ? labels.goalTitles[task.goalId] : null
  const details = agendaTaskDetails(task, labels)

  return (
    <article className={['agenda-task-row', done ? 'agenda-task-done' : ''].join(' ')}>
      <button
        type="button"
        className="agenda-task-check touch"
        onClick={onToggle}
        aria-label={done ? ru.agenda.reopenLabel(task.title) : ru.agenda.doneLabel(task.title)}
        aria-pressed={done}
      >
        <span>{done ? <Icon icon={Check} size={16} strokeWidth={2.5} /> : <Icon icon={Circle} size={23} />}</span>
      </button>
      <button type="button" className="agenda-task-copy touch" onClick={onOpen} aria-label={ru.agenda.editTask(task.title)}>
        <span className="agenda-task-title">{task.title}</span>
        <span className="agenda-task-details">
          {details.hasTime && <Icon icon={Clock3} size={14} />}
          {details.text}
        </span>
      </button>
      <div className="agenda-task-menu">
        <ActionMenu label={ru.today.tileMore(task.title)} items={menuItems} />
      </div>
      {task.goalId ? (
        goalTitle ? (
          <button type="button" className="agenda-goal-chip touch" onClick={() => onGoalClick(task.goalId!)} aria-label={ru.agenda.goalContext(goalTitle)}>
            <span className="agenda-chip-dot" aria-hidden="true" />
            <span>{goalTitle}</span>
          </button>
        ) : (
          <span className="agenda-goal-chip agenda-goal-missing">
            <span className="agenda-chip-dot" aria-hidden="true" />
            <span>{ru.agenda.missingGoal}</span>
          </span>
        )
      ) : (
        <span className="agenda-no-goal">{ru.agenda.unlinked}</span>
      )}
    </article>
  )
}
