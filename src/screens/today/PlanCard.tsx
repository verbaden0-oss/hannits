import { useNavigate } from 'react-router-dom'
import { CalendarCheck, Plus } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import { openAddSheet } from '../../design/navigation'
import { usePlanDay } from '../../state/planView'

/** Строка «План на сегодня»: задачи этого дня, следующая задача и быстрый переход во вкладку «План». */
export function PlanCard() {
  const navigate = useNavigate()
  const day = usePlanDay()
  const next = day.next[0]
  const todayOpen = day.overdue.length + day.timed.length + day.anytime.length
  const count = todayOpen > 0 ? ` · ${ru.plan.taskCount(todayOpen)}` : ''

  return (
    <Card padding={1} className="flex items-center gap-1">
      <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
        <Icon icon={CalendarCheck} size={20} />
      </span>
      <button type="button" onClick={() => navigate('/plan')} className="touch flex min-w-0 flex-1 flex-col py-0.5 text-left">
        <span className="text-caption text-label-secondary">
          {ru.plan.todayCardTitle}
          {count}
        </span>
        <span className="truncate text-body font-semibold">{next ? next.title : ru.plan.todayCardEmpty}</span>
      </button>
      <button type="button" onClick={() => openAddSheet({ create: 'task' })} aria-label={ru.plan.addTask} className="touch flex shrink-0 items-center justify-center text-accent">
        <Icon icon={Plus} size={20} />
      </button>
    </Card>
  )
}
