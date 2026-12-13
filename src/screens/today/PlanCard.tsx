import { useNavigate } from 'react-router-dom'
import { CalendarCheck, Check, Plus } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { openAddSheet } from '../../design/navigation'
import { usePlanDay } from '../../state/planView'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'

/** Компактная строка ближайшей задачи внутри карточки сводки дня на «Сегодня». */
export function PlanCard() {
  const navigate = useNavigate()
  const day = usePlanDay()
  const toggleTask = useTaskStore((s) => s.toggle)
  const toast = useUiStore((s) => s.toast)
  const next = day.next[0]
  const todayOpen = day.overdue.length + day.timed.length + day.anytime.length
  const count = todayOpen > 0 ? ` · ${ru.plan.taskCount(todayOpen)}` : ''
  const nextOverdue = Boolean(next && next.date !== null && next.date < day.date)

  const completeNext = () => {
    if (!next) return
    const taskId = next.id
    haptic(HAPTIC_SUCCESS)
    void toggleTask(taskId)
      .then(() =>
        toast(ru.plan.task.doneToast, {
          label: ru.common.undo,
          run: () => void toggleTask(taskId).catch(() => toast(ru.common.saveError)),
        }),
      )
      .catch(() => toast(ru.common.saveError))
  }

  return (
    <div className="row-separator flex items-center gap-1 pt-1.5">
      {next ? (
        <button
          type="button"
          onClick={completeNext}
          aria-label={ru.plan.task.toggleLabel(next.title)}
          className="touch -ml-1 flex shrink-0 items-center justify-center"
        >
          <span
            className={[
              'flex size-[var(--stride-check)] items-center justify-center rounded-full border-2 transition-colors duration-200',
              nextOverdue ? 'border-warning/70 bg-warning/10 text-warning' : 'border-accent/60 bg-accent/10 text-accent',
            ].join(' ')}
          >
            <Icon icon={Check} size={16} strokeWidth={2.5} />
          </span>
        </button>
      ) : (
        <span className="flex size-[var(--stride-check)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={CalendarCheck} size={16} />
        </span>
      )}
      <button type="button" onClick={() => navigate('/plan')} className="touch flex min-w-0 flex-1 flex-col items-stretch justify-center text-left">
        <span className="truncate text-caption text-label-secondary">
          {ru.plan.todayCardTitle}
          {count}
        </span>
        <span className="truncate text-body font-semibold">{next ? next.title : ru.plan.todayCardEmpty}</span>
      </button>
      <button
        type="button"
        onClick={() => openAddSheet({ create: 'task' })}
        aria-label={ru.plan.addTask}
        className="touch -mr-1 flex shrink-0 items-center justify-center text-accent"
      >
        <Icon icon={Plus} size={20} />
      </button>
    </div>
  )
}
