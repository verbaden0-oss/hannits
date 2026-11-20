import './_current.css'
import { useState } from 'react'
import {
  AlertCircle, CalendarCheck, Check, Circle, Clock, MoveRight, Pencil, Plus, Trash2,
  ChevronLeft, ChevronRight,
} from 'lucide-react'
import { currentDate, currentGoals, currentTasks, tomorrowDate } from './_current/fixtures'
import type { CurrentTask } from './_current/fixtures'
import { addDays, formatDate, ru, startOfWeek, today, weekday } from './_current/ru'
import {
  AddButton, CurrentShell, EntityTile, GroupLabel, Icon, Ring, Segmented, useFlipSet,
} from './_current/primitives'

type Segment = 'day' | 'week' | 'goals'

function goalDeadlineText() {
  return ru.plan.goal.deadline.none
}

function goalNextText(title: string) {
  return ru.plan.goal.nextMilestone(title)
}

function taskMeta(task: CurrentTask, overdue: boolean): string {
  const parts: string[] = []
  if (overdue) parts.push(ru.plan.task.overdueShort)
  if (task.time) parts.push(task.time)
  if (task.durationMin) parts.push(ru.plan.minutes(task.durationMin))
  if (task.goalId) {
    const goal = currentGoals.find((item) => item.id === task.goalId)
    if (goal) parts.push(goal.title)
  }
  if (parts.length > 0) return parts.join(' · ')
  return task.date === null ? ru.plan.task.somedayShort : ru.plan.anytime
}

function TaskTile({
  task, done, wide, onToggle,
}: {
  task: CurrentTask
  done: boolean
  wide?: boolean
  onToggle: () => void
}) {
  const overdue = !done && task.date !== null && task.date < currentDate
  const meta = taskMeta(task, overdue)
  const color = overdue ? 'var(--color-warning)' : 'var(--color-accent)'
  const leading = overdue ? (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning/15 text-warning"><Icon icon={AlertCircle} size={20} /></span>
  ) : task.time ? (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent"><Icon icon={Clock} size={20} /></span>
  ) : (
    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-fill text-label-secondary"><Icon icon={Circle} size={20} /></span>
  )

  return (
    <EntityTile
      flipped={done}
      toggle
      wide={wide}
      color={color}
      label={`${task.title}. ${meta}`}
      leading={leading}
      title={task.title}
      meta={<span className={['truncate tabular-nums', overdue ? 'text-warning' : ''].join(' ')}>{meta}</span>}
      doneMeta={<span className="truncate">{ru.plan.task.doneStatus}</span>}
      onPress={onToggle}
      menu={{
        label: ru.today.tileMore(task.title),
        items: [
          ...(!done && task.date !== currentDate
            ? [{ id: 'today', icon: CalendarCheck, label: ru.plan.task.rescheduleToday, onSelect: () => undefined }]
            : []),
          ...(!done && task.date !== tomorrowDate
            ? [{ id: 'tomorrow', icon: MoveRight, label: ru.plan.task.rescheduleTomorrow, onSelect: () => undefined }]
            : []),
          { id: 'edit', icon: Pencil, label: ru.today.actionEdit, onSelect: () => undefined },
          { id: 'delete', icon: Trash2, label: ru.plan.task.delete, danger: true, dividerBefore: true, onSelect: () => undefined },
        ],
      }}
    />
  )
}

function TaskGrid({
  tasks, doneIds, onToggle,
}: {
  tasks: readonly CurrentTask[]
  doneIds: Set<string>
  onToggle: (task: CurrentTask) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-1">
      {tasks.map((task) => (
        <TaskTile key={task.id} task={task} done={doneIds.has(task.id)} wide={tasks.length === 1} onToggle={() => onToggle(task)} />
      ))}
    </div>
  )
}

function EmptyPlan({ title, hint, action }: { title: string; hint: string; action: string }) {
  return (
    <div className="surface rounded-card flex flex-col items-start gap-1 p-2">
      <p className="text-title font-bold">{title}</p>
      <p className="text-body text-label-secondary">{hint}</p>
      <button type="button" onClick={() => undefined} className="touch h-[var(--stride-button-height)] rounded-button bg-accent px-3 font-semibold text-on-accent">{action}</button>
    </div>
  )
}

export function CurrentPlan() {
  const [segment, setSegment] = useState<Segment>('day')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today()))
  const [selectedDay, setSelectedDay] = useState(currentDate)
  const [showDone, setShowDone] = useState(false)
  const [flipped, flip] = useFlipSet()
  const [doneIds, setDoneIds] = useState<Set<string>>(() => new Set())
  const openTasks = currentTasks.filter((task) => !doneIds.has(task.id))
  const openCount = openTasks.length
  const weekTasks = currentTasks.filter((task) => task.date !== null && task.date >= weekStart && task.date < addDays(weekStart, 7))
  const weekMinutes = weekTasks.reduce((total, task) => total + task.durationMin, 0)
  const dayTasks = currentTasks.filter((task) => task.date === (segment === 'week' ? selectedDay : currentDate))
  const dayOpenTasks = dayTasks.filter((task) => !doneIds.has(task.id))
  const dayDoneTasks = dayTasks.filter((task) => doneIds.has(task.id))
  const timed = dayOpenTasks.filter((task) => task.time).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  const anytime = dayOpenTasks.filter((task) => !task.time)
  const emptyDay = dayOpenTasks.length + dayDoneTasks.length === 0
  const compactDay = dayOpenTasks.length > 0 && dayOpenTasks.length <= 4
  const [, month, day] = currentDate.split('-').map(Number)
  const subtitle = `${ru.weekdaysLong[weekday(currentDate) - 1]}, ${day} ${ru.monthsGenitive[month - 1]}`
  const year = Number(currentDate.slice(0, 4))
  const selectedLabel = formatDate(segment === 'week' ? selectedDay : currentDate, year)
  const contextLine =
    segment === 'day'
      ? ru.plan.openCount(openCount)
      : segment === 'week'
        ? ru.plan.weekLoad(weekTasks.length, weekMinutes)
        : ru.plan.goalCount(currentGoals.length)

  const toggleTask = (task: CurrentTask) => {
    setDoneIds((current) => {
      const next = new Set(current)
      if (next.has(task.id)) next.delete(task.id)
      else next.add(task.id)
      return next
    })
  }
  const shiftWeek = (delta: number) => {
    const next = addDays(weekStart, delta * 7)
    setWeekStart(next)
    setSelectedDay(next)
  }

  return (
    <CurrentShell
      title={ru.screens.plan}
      subtitle={`${subtitle} · ${contextLine}`}
      active="plan"
      trailing={<AddButton label={ru.add.button} onClick={() => undefined} />}
    >
      <Segmented
        label={ru.screens.plan}
        value={segment}
        onChange={(value: Segment) => setSegment(value)}
        options={[
          { value: 'day', label: ru.plan.segments.day },
          { value: 'week', label: ru.plan.segments.week },
          { value: 'goals', label: ru.plan.segments.goals },
        ]}
      />

      {segment === 'day' && (
        <>
          {emptyDay ? (
            <EmptyPlan title={ru.plan.emptyTitle} hint={ru.plan.emptyHint} action={ru.plan.emptyAction} />
          ) : (
            <>
              {compactDay ? (
                <section className="flex flex-col gap-1">
                  <TaskGrid tasks={dayOpenTasks} doneIds={doneIds} onToggle={toggleTask} />
                </section>
              ) : (
                <>
                  {timed.length > 0 && (
                    <section className="flex flex-col gap-1">
                      <GroupLabel>{ru.plan.timed}</GroupLabel>
                      <TaskGrid tasks={timed} doneIds={doneIds} onToggle={toggleTask} />
                    </section>
                  )}
                  {anytime.length > 0 && (
                    <section className="flex flex-col gap-1">
                      <GroupLabel>{ru.plan.anytime}</GroupLabel>
                      <TaskGrid tasks={anytime} doneIds={doneIds} onToggle={toggleTask} />
                    </section>
                  )}
                </>
              )}
              {dayDoneTasks.length > 0 && (
                <section className="flex flex-col gap-1">
                  <button type="button" onClick={() => setShowDone((value) => !value)} className="touch flex items-center gap-1 self-start px-1 text-body font-medium text-accent" aria-expanded={showDone}>
                    <Icon icon={Check} size={18} />
                    {showDone ? ru.plan.hideDone : ru.plan.showDone(dayDoneTasks.length)}
                  </button>
                  {showDone && <TaskGrid tasks={dayDoneTasks} doneIds={doneIds} onToggle={toggleTask} />}
                </section>
              )}
            </>
          )}
        </>
      )}

      {segment === 'week' && (
        <>
          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-1">
              <button type="button" onClick={() => shiftWeek(-1)} aria-label={ru.plan.segments.week} className="touch flex items-center justify-center text-accent"><Icon icon={ChevronLeft} size={22} /></button>
              <div className="flex flex-col items-center">
                <span className="text-caption text-label-secondary">{ru.plan.weekOf(formatDate(weekStart, year))}</span>
                <span className="text-body font-semibold">{ru.plan.weekLoad(weekTasks.length, weekMinutes)}</span>
              </div>
              <button type="button" onClick={() => shiftWeek(1)} aria-label={ru.plan.segments.week} className="touch flex items-center justify-center text-accent"><Icon icon={ChevronRight} size={22} /></button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {ru.weekdaysShort.map((weekdayLabel, i) => {
                const date = addDays(weekStart, i)
                const active = date === selectedDay
                const dayNumber = Number(date.split('-')[2])
                const count = currentTasks.filter((task) => task.date === date && !doneIds.has(task.id)).length
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedDay(date)}
                    aria-pressed={active}
                    className={['touch flex flex-col items-center justify-center gap-0.5 rounded-button py-1', active ? 'bg-accent text-on-accent' : 'surface text-label'].join(' ')}
                  >
                    <span className="text-caption font-medium">{weekdayLabel}</span>
                    <span className="text-body font-semibold tabular-nums">{dayNumber}</span>
                    <span className={['text-caption tabular-nums', active ? 'opacity-90' : 'text-label-secondary'].join(' ')}>{count > 0 ? count : '·'}</span>
                  </button>
                )
              })}
            </div>
          </section>
          <GroupLabel>{selectedLabel}</GroupLabel>
          {dayOpenTasks.length === 0 ? (
            <EmptyPlan title={ru.plan.weekEmpty} hint={ru.plan.emptyHint} action={ru.plan.emptyAction} />
          ) : (
            <TaskGrid tasks={dayOpenTasks} doneIds={doneIds} onToggle={toggleTask} />
          )}
        </>
      )}

      {segment === 'goals' && (
        <>
          {currentGoals.length === 0 ? (
            <EmptyPlan title={ru.plan.emptyGoalTitle} hint={ru.plan.emptyGoalHint} action={ru.plan.emptyGoalAction} />
          ) : (
            <section className="flex flex-col gap-1">
              <div className="grid grid-cols-2 gap-1">
                {currentGoals.map((goal) => (
                  <EntityTile
                    key={goal.id}
                    wide={currentGoals.length === 1}
                    flipped={flipped.has(goal.id)}
                    color="var(--color-ring-blue)"
                    label={`${goal.title}. Касание — статистика`}
                    onPress={() => flip(goal.id)}
                    leading={<Ring value={{ ratio: 0, hasPlan: true, color: 'var(--color-ring-blue)' }} size="var(--stride-list-icon)" stroke={18} />}
                    title={goal.title}
                    meta={<span className="truncate">{ru.plan.goal.progress(0, goal.taskCount)}</span>}
                    back={
                      <>
                        <span className="line-clamp-2 text-caption font-semibold text-ring-blue-label">{goal.why || ru.plan.goal.whyLabel}</span>
                        <span className="mt-auto text-caption">{goalDeadlineText()}</span>
                        <span className="line-clamp-2 text-caption text-label-secondary">{goalNextText(goal.firstStep)}</span>
                      </>
                    }
                    menu={{
                      label: ru.today.tileMore(goal.title),
                      items: [
                        { id: 'edit', icon: Pencil, label: ru.plan.goal.editAction, onSelect: () => undefined },
                        { id: 'add-task', icon: Plus, label: ru.plan.goal.addTask, onSelect: () => undefined },
                        { id: 'done', icon: Check, label: ru.plan.goal.markDone, onSelect: () => undefined },
                        { id: 'delete', icon: Trash2, label: ru.plan.goal.delete, danger: true, dividerBefore: true, onSelect: () => undefined },
                      ],
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </CurrentShell>
  )
}
