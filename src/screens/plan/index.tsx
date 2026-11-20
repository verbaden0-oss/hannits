import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, Check, ChevronLeft, ChevronRight, LifeBuoy, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { Goal, Task } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, EntityTile, Icon, Ring, Screen, SectionTitle, Segmented, useFlipSet } from '../../design/components'
import { openAddSheet } from '../../design/navigation'
import { addDays, startOfWeek, today, weekday } from '../../engine/dates'
import { useGoalStore } from '../../state/goals'
import { usePlanDay, usePlanGoals, usePlanLabels, usePlanWeek, type GoalView } from '../../state/planView'
import { useRecoveryStore } from '../../state/recovery'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { GoalSheet } from './GoalSheet'
import { TaskSheet } from './TaskSheet'
import { TaskGrid } from './TaskTile'

type Segment = 'day' | 'week' | 'goals'

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="touch flex items-center justify-center text-accent">
      <Icon icon={Plus} size={24} />
    </button>
  )
}

/** Компактная подпись группы задач вместо крупного заголовка секции. */
function GroupLabel({ children }: { children: string }) {
  return <p className="px-1 pt-1 text-caption font-semibold uppercase text-label-secondary">{children}</p>
}

function EmptyPlan({ title, hint, action, onAction }: { title: string; hint: string; action: string; onAction: () => void }) {
  return (
    <Card padding={2} className="flex flex-col items-start gap-1">
      <p className="text-title font-bold">{title}</p>
      <p className="text-body text-label-secondary">{hint}</p>
      <Button onClick={onAction}>{action}</Button>
    </Card>
  )
}

function goalDeadlineText(view: GoalView): string {
  if (view.deadline === 'none') return ru.plan.goal.deadline.none
  if (view.deadline === 'done') return ru.plan.goal.deadline.done
  if (view.daysLeft === null) return ru.plan.goal.deadline.none
  if (view.daysLeft < 0) return ru.plan.goal.deadline.overdue(Math.abs(view.daysLeft))
  if (view.deadline === 'soon') return ru.plan.goal.deadline.soon(view.daysLeft)
  return ru.plan.goal.deadline.ok(view.daysLeft)
}

function goalNextText(view: GoalView): string {
  if (view.next?.kind === 'milestone') return ru.plan.goal.nextMilestone(view.next.milestone.title)
  if (view.next?.kind === 'task') return ru.plan.goal.nextMilestone(view.next.task.title)
  return ru.plan.goal.noPlan
}

/**
 * «План» — третья вкладка: плитки задач дня, нагрузка недели и цели.
 * «+» в шапке всегда открывает общий CreateHubSheet без залипания на одной форме.
 */
export function PlanScreen() {
  const navigate = useNavigate()
  const date = today()
  const tomorrow = addDays(date, 1)
  const [segment, setSegment] = useState<Segment>('day')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today()))
  const [selectedDay, setSelectedDay] = useState(() => today())
  const [showDone, setShowDone] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [taskDate, setTaskDate] = useState<string | null>(date)
  const [taskGoalId, setTaskGoalId] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [deleteTask, setDeleteTask] = useState<Task | null>(null)
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null)

  const dayView = usePlanDay(segment === 'week' ? selectedDay : date)
  const week = usePlanWeek(weekStart)
  const { goals, completed } = usePlanGoals()
  const allGoals = useGoalStore((s) => s.goals)
  const setGoalStatus = useGoalStore((s) => s.setStatus)
  const removeGoal = useGoalStore((s) => s.remove)
  // Живая цель из хранилища: этапы и статус обновляются прямо в открытой шторке.
  const editingGoal = editingGoalId ? (allGoals.find((g) => g.id === editingGoalId) ?? null) : null
  const labels = usePlanLabels()
  const reschedule = useTaskStore((s) => s.reschedule)
  const updateTask = useTaskStore((s) => s.update)
  const toggleTask = useTaskStore((s) => s.toggle)
  const removeTask = useTaskStore((s) => s.remove)
  const toast = useUiStore((s) => s.toast)
  const recoveryEnabled = useRecoveryStore((s) => s.plan.enabled)
  const [flipped, flip] = useFlipSet()

  const openNewTask = (day: string | null = date, goalId: string | null = null) => {
    setEditingTask(null)
    setTaskDate(day)
    setTaskGoalId(goalId)
    setTaskOpen(true)
  }
  const openTask = (task: Task) => {
    setEditingTask(task)
    setTaskOpen(true)
  }
  const openGoal = (goal: Goal | null) => {
    setEditingGoalId(goal?.id ?? null)
    setGoalOpen(true)
  }

  const onToggle = (task: Task) => {
    const markingDone = task.status === 'open'
    void toggleTask(task.id).then(() =>
      markingDone
        ? toast(ru.plan.task.doneToast, { label: ru.common.undo, run: () => void toggleTask(task.id) })
        : toast(ru.plan.task.reopen),
    )
  }
  const onRescheduleToday = (task: Task) => {
    const prevDate = task.date
    void reschedule(task.id, date).then(() =>
      toast(ru.plan.task.moved, { label: ru.common.undo, run: () => void updateTask(task.id, { date: prevDate }) }),
    )
  }
  const onRescheduleTomorrow = (task: Task) => {
    const prevDate = task.date
    void reschedule(task.id, tomorrow).then(() =>
      toast(ru.plan.task.moved, { label: ru.common.undo, run: () => void updateTask(task.id, { date: prevDate }) }),
    )
  }
  const onRescheduleAllOverdue = () => {
    const items = dayView.overdue.map((t) => ({ id: t.id, date: t.date }))
    if (items.length === 0) return
    void Promise.all(items.map((item) => reschedule(item.id, date))).then(() =>
      toast(ru.plan.task.movedAll(items.length), {
        label: ru.common.undo,
        run: () => void Promise.all(items.map((item) => updateTask(item.id, { date: item.date }))),
      }),
    )
  }

  const [, mo, d] = date.split('-').map(Number)
  const subtitle = `${ru.weekdaysLong[weekday(date) - 1]}, ${d} ${ru.monthsGenitive[mo - 1]}`
  const year = Number(date.slice(0, 4))
  const selectedLabel = formatDate(segment === 'week' ? selectedDay : date, year)
  const contextLine =
    segment === 'day'
      ? ru.plan.openCount(dayView.openCount)
      : segment === 'week'
        ? ru.plan.weekLoad(week.totalCount, week.totalMinutes)
        : ru.plan.goalCount(goals.length)
  const dayOpenTasks = [...dayView.overdue, ...dayView.timed, ...dayView.anytime]
  const compactDay = dayOpenTasks.length > 0 && dayOpenTasks.length <= 4
  const emptyDay = dayOpenTasks.length + dayView.done.length + dayView.someday.length === 0

  const shiftWeek = (delta: number) => {
    const next = addDays(weekStart, delta * 7)
    setWeekStart(next)
    setSelectedDay(next)
  }

  const gridProps = {
    labels,
    todayDate: date,
    tomorrowDate: tomorrow,
    onToggle,
    onOpen: openTask,
    onRescheduleToday,
    onRescheduleTomorrow,
    onDelete: (task: Task) => setDeleteTask(task),
  }

  const trailing = <AddButton label={ru.add.button} onClick={() => openAddSheet({ date: segment === 'week' ? selectedDay : date })} />

  return (
    <Screen title={ru.screens.plan} subtitle={`${subtitle} · ${contextLine}`} trailing={trailing} tabbed>
      <Segmented<Segment>
        label={ru.screens.plan}
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'day', label: ru.plan.segments.day },
          { value: 'week', label: ru.plan.segments.week },
          { value: 'goals', label: ru.plan.segments.goals },
        ]}
      />

      {segment === 'day' && (
        <>
          {emptyDay ? (
            <EmptyPlan title={ru.plan.emptyTitle} hint={ru.plan.emptyHint} action={ru.plan.emptyAction} onAction={() => openAddSheet({ create: 'task', date })} />
          ) : (
            <>
              {compactDay ? (
                <section className="flex flex-col gap-1">
                  {dayView.overdue.length >= 2 && (
                    <button
                      type="button"
                      onClick={onRescheduleAllOverdue}
                      className="touch flex items-center gap-1 self-start px-1 text-caption font-semibold text-accent"
                    >
                      <Icon icon={CalendarCheck} size={16} />
                      {ru.plan.task.rescheduleAllToday(dayView.overdue.length)}
                    </button>
                  )}
                  <TaskGrid tasks={dayOpenTasks} {...gridProps} />
                </section>
              ) : (
                <>
                  {dayView.overdue.length > 0 && (
                    <section className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-1">
                        <GroupLabel>{ru.plan.overdue}</GroupLabel>
                        {dayView.overdue.length >= 2 && (
                          <button
                            type="button"
                            onClick={onRescheduleAllOverdue}
                            className="touch flex items-center gap-0.5 px-1 text-caption font-semibold text-accent"
                          >
                            <Icon icon={CalendarCheck} size={15} />
                            {ru.plan.task.rescheduleAllToday(dayView.overdue.length)}
                          </button>
                        )}
                      </div>
                      <p className="px-1 text-caption text-label-secondary">{ru.plan.task.overdueHint}</p>
                      <TaskGrid tasks={dayView.overdue} {...gridProps} />
                    </section>
                  )}
                  {dayView.timed.length > 0 && (
                    <section className="flex flex-col gap-1">
                      <GroupLabel>{ru.plan.timed}</GroupLabel>
                      <TaskGrid tasks={dayView.timed} {...gridProps} />
                    </section>
                  )}
                  {dayView.anytime.length > 0 && (
                    <section className="flex flex-col gap-1">
                      <GroupLabel>{ru.plan.anytime}</GroupLabel>
                      <TaskGrid tasks={dayView.anytime} {...gridProps} />
                    </section>
                  )}
                </>
              )}
              {dayView.done.length > 0 && (
                <section className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setShowDone((v) => !v)}
                    className="touch flex items-center gap-1 self-start px-1 text-body font-medium text-accent"
                    aria-expanded={showDone}
                  >
                    <Icon icon={Check} size={18} />
                    {showDone ? ru.plan.hideDone : ru.plan.showDone(dayView.done.length)}
                  </button>
                  {showDone && <TaskGrid tasks={dayView.done} {...gridProps} />}
                </section>
              )}
            </>
          )}
          {dayView.someday.length > 0 && (
            <section className="flex flex-col gap-1">
              <GroupLabel>{ru.plan.someday}</GroupLabel>
              <TaskGrid tasks={dayView.someday} {...gridProps} />
            </section>
          )}
        </>
      )}

      {segment === 'week' && (
        <>
          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-1">
              <button type="button" onClick={() => shiftWeek(-1)} aria-label={ru.plan.segments.week} className="touch flex items-center justify-center text-accent">
                <Icon icon={ChevronLeft} size={22} />
              </button>
              <div className="flex flex-col items-center">
                <span className="text-caption text-label-secondary">{ru.plan.weekOf(formatDate(week.start, year))}</span>
                <span className="text-body font-semibold">{ru.plan.weekLoad(week.totalCount, week.totalMinutes)}</span>
              </div>
              <button type="button" onClick={() => shiftWeek(1)} aria-label={ru.plan.segments.week} className="touch flex items-center justify-center text-accent">
                <Icon icon={ChevronRight} size={22} />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {week.days.map((day, i) => {
                const active = day.date === selectedDay
                const [, , dayNumber] = day.date.split('-').map(Number)
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDay(day.date)}
                    aria-pressed={active}
                    className={[
                      'touch flex flex-col items-center justify-center gap-0.5 rounded-button py-1',
                      active ? 'bg-accent text-on-accent' : 'surface text-label',
                    ].join(' ')}
                  >
                    <span className="text-caption font-medium">{ru.weekdaysShort[i]}</span>
                    <span className="text-body font-semibold tabular-nums">{dayNumber}</span>
                    <span className={['text-caption tabular-nums', active ? 'opacity-90' : 'text-label-secondary'].join(' ')}>
                      {day.count > 0 ? day.count : '·'}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <GroupLabel>{selectedLabel}</GroupLabel>
          {dayView.timed.length + dayView.anytime.length === 0 && dayView.overdue.length === 0 ? (
            <EmptyPlan
              title={ru.plan.weekEmpty}
              hint={ru.plan.emptyHint}
              action={ru.plan.emptyAction}
              onAction={() => openAddSheet({ create: 'task', date: selectedDay })}
            />
          ) : (
            <>
              <TaskGrid tasks={[...dayView.overdue, ...dayView.timed, ...dayView.anytime]} {...gridProps} />
              {dayView.overdue.length > 0 && <p className="px-1 text-caption text-label-secondary">{ru.plan.task.overdueHint}</p>}
            </>
          )}
        </>
      )}

      {segment === 'goals' && (
        <>
          {goals.length === 0 && completed.length === 0 ? (
            <EmptyPlan title={ru.plan.emptyGoalTitle} hint={ru.plan.emptyGoalHint} action={ru.plan.emptyGoalAction} onAction={() => openAddSheet({ create: 'goal' })} />
          ) : (
            <section className="flex flex-col gap-1">
              <div className="grid grid-cols-2 gap-1">
                {goals.map((view) => (
                  <EntityTile
                    key={view.goal.id}
                    wide={goals.length === 1}
                    flipped={flipped.has(view.goal.id)}
                    color="var(--color-ring-blue)"
                    label={`${view.goal.title}. ${ru.path.flipHint}`}
                    onPress={() => flip(view.goal.id)}
                    leading={
                      <Ring
                        value={{ ratio: view.progress.ratio, hasPlan: view.progress.hasPlan, color: 'var(--color-ring-blue)' }}
                        size="var(--stride-list-icon)"
                        stroke={18}
                      />
                    }
                    title={view.goal.title}
                    meta={
                      <span className="truncate">
                        {view.progress.hasPlan ? ru.plan.goal.progress(view.progress.done, view.progress.total) : ru.plan.goal.noPlan}
                      </span>
                    }
                    back={
                      <>
                        <span className="line-clamp-2 text-caption font-semibold text-ring-blue-label">{view.goal.why || ru.plan.goal.whyLabel}</span>
                        <span className="mt-auto text-caption">{goalDeadlineText(view)}</span>
                        <span className="line-clamp-2 text-caption text-label-secondary">{goalNextText(view)}</span>
                      </>
                    }
                    menu={{
                      label: ru.today.tileMore(view.goal.title),
                      items: [
                        { id: 'edit', icon: Pencil, label: ru.plan.goal.editAction, onSelect: () => openGoal(view.goal) },
                        { id: 'add-task', icon: Plus, label: ru.plan.goal.addTask, onSelect: () => openNewTask(date, view.goal.id) },
                        {
                          id: 'done',
                          icon: Check,
                          label: ru.plan.goal.markDone,
                          onSelect: () => void setGoalStatus(view.goal.id, 'done').then(() => toast(ru.plan.goal.saved)),
                        },
                        { id: 'delete', icon: Trash2, label: ru.plan.goal.delete, danger: true, dividerBefore: true, onSelect: () => setDeleteGoal(view.goal) },
                      ],
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {completed.length > 0 && (
            <section className="flex flex-col gap-1">
              <SectionTitle>{ru.plan.goal.status.done}</SectionTitle>
              <div className="grid grid-cols-2 gap-1">
                {completed.map((view) => (
                  <EntityTile
                    key={view.goal.id}
                    wide={completed.length === 1}
                    flipped={flipped.has(view.goal.id)}
                    color="var(--color-ring-green)"
                    label={`${view.goal.title}. ${ru.path.flipHint}`}
                    onPress={() => flip(view.goal.id)}
                    muted
                    leading={
                      <Ring
                        value={{ ratio: view.progress.ratio, hasPlan: view.progress.hasPlan, color: 'var(--color-ring-green)' }}
                        size="var(--stride-list-icon)"
                        stroke={18}
                      />
                    }
                    title={view.goal.title}
                    meta={<span className="truncate">{ru.plan.goal.status.done}</span>}
                    back={
                      <>
                        <span className="line-clamp-3 text-caption">{view.goal.why || view.goal.title}</span>
                        <span className="mt-auto text-caption text-label-secondary">
                          {ru.plan.goal.progress(view.progress.done, Math.max(view.progress.total, 1))}
                        </span>
                      </>
                    }
                    menu={{
                      label: ru.today.tileMore(view.goal.title),
                      items: [
                        { id: 'edit', icon: Pencil, label: ru.plan.goal.editAction, onSelect: () => openGoal(view.goal) },
                        {
                          id: 'reopen',
                          icon: RotateCcw,
                          label: ru.plan.goal.reopen,
                          onSelect: () => void setGoalStatus(view.goal.id, 'active').then(() => toast(ru.plan.goal.saved)),
                        },
                        { id: 'delete', icon: Trash2, label: ru.plan.goal.delete, danger: true, dividerBefore: true, onSelect: () => setDeleteGoal(view.goal) },
                      ],
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {recoveryEnabled && (
        <button type="button" onClick={() => navigate('/plan/recovery')} className="touch mt-1 text-left">
          <Card padding={2} className="flex items-center gap-2">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={LifeBuoy} size={22} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold">{ru.plan.recovery.title}</span>
              <span className="truncate text-caption text-label-secondary">{ru.plan.recovery.subtitle}</span>
            </span>
            <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
          </Card>
        </button>
      )}

      <TaskSheet open={taskOpen} onClose={() => setTaskOpen(false)} task={editingTask} defaultDate={taskDate} defaultGoalId={taskGoalId} />
      <GoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} goal={editingGoal} onAddTask={(goal) => openNewTask(date, goal.id)} />
      <ConfirmSheet
        open={deleteTask !== null}
        title={ru.plan.task.deleteTitle(deleteTask?.title ?? '')}
        message={ru.plan.task.deleteHint}
        confirmLabel={ru.plan.task.deleteAction}
        danger
        onClose={() => setDeleteTask(null)}
        onConfirm={() => {
          if (deleteTask) void removeTask(deleteTask.id).then(() => toast(ru.plan.task.deleted))
        }}
      />
      <ConfirmSheet
        open={deleteGoal !== null}
        title={ru.plan.goal.deleteTitle(deleteGoal?.title ?? '')}
        message={ru.plan.goal.deleteHint}
        confirmLabel={ru.plan.goal.deleteAction}
        danger
        onClose={() => setDeleteGoal(null)}
        onConfirm={() => {
          if (deleteGoal) void removeGoal(deleteGoal.id).then(() => toast(ru.plan.goal.deleted))
        }}
      />
    </Screen>
  )
}
