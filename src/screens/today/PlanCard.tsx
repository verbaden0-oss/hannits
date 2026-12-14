import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, Check, ChevronRight, Plus } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, IconButton } from '../../design/components'
import { useMotion } from '../../design/motion'
import { openAddSheet } from '../../design/navigation'
import type { PlanDayView } from '../../state/planView'
import { completeTodayTask } from '../plan/taskCompletion'
import { planButtonId, taskButtonId } from './todayTaskLink'

interface PlanCardProps {
  day: PlanDayView
  currentTaskId: string | null
  onOpenTask: (id: string) => void
}

/** Только отличающаяся от «Сейчас» задача получает отдельную строку. */
export function PlanCard({ day, currentTaskId, onOpenTask }: PlanCardProps) {
  const navigate = useNavigate()
  const m = useMotion()
  const next = day.next[0]
  const todayOpen = day.overdue.length + day.timed.length + day.anytime.length
  const overdue = next?.date && next.date < day.date

  return (
    <div className="row-separator flex w-full flex-col pt-0.5">
      {next && next.id !== currentTaskId && (
        <div className="flex items-center gap-0.5">
          <motion.button
            type="button"
            whileTap={m.pressIcon.whileTap}
            transition={m.spring}
            onClick={() => void completeTodayTask(next.id)}
            aria-label={ru.plan.task.toggleLabel(next.title)}
            className="touch -ml-1 flex shrink-0 items-center justify-center"
          >
            <span className={[
              'flex size-[var(--stride-check)] items-center justify-center rounded-full border-2',
              overdue ? 'border-warning/70 bg-warning/10 text-warning' : 'border-accent/60 bg-accent/10 text-accent',
            ].join(' ')}>
              <Icon icon={Check} size={16} strokeWidth={2.5} />
            </span>
          </motion.button>
          <motion.button
            type="button"
            id={taskButtonId(next.id)}
            whileTap={m.press.whileTap}
            transition={m.spring}
            onClick={() => onOpenTask(next.id)}
            className="touch flex min-w-0 flex-1 items-center gap-0.5 py-0.5 text-left"
          >
            <span className="min-w-0 flex-1 wrap-anywhere">
              {(overdue || next.time) && (
                <span className={['block text-caption', overdue ? 'text-warning' : 'text-label-secondary'].join(' ')}>
                  {overdue ? ru.plan.task.overdueShort : next.time}
                </span>
              )}
              <span className="text-body font-semibold">{next.title}</span>
            </span>
            <Icon icon={ChevronRight} className="shrink-0 text-label-secondary" size={16} />
          </motion.button>
        </div>
      )}
      <div className="flex items-center gap-1">
        <motion.button
          type="button"
          id={planButtonId}
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => navigate('/plan')}
          className="touch flex min-w-0 flex-1 items-center gap-1 text-left text-caption font-semibold text-accent"
        >
          <Icon icon={CalendarCheck} size={18} className="shrink-0" />
          <span>
            {ru.plan.todayCardTitle}
            {todayOpen > 0 ? ` · ${ru.plan.taskCount(todayOpen)}` : <span className="block font-normal text-label-secondary">{ru.plan.todayCardEmpty}</span>}
          </span>
        </motion.button>
        <IconButton icon={Plus} label={ru.plan.addTask} className="-mr-0.5" onClick={() => openAddSheet({ create: 'task', date: day.date })} />
      </div>
    </div>
  )
}
