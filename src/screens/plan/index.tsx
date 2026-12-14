import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react'
import type { Goal, PracticeKey, Task } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Chip, ConfirmSheet, Icon, IconButton, Screen, Segmented, Sheet } from '../../design/components'
import { openAddSheet, useGoBack } from '../../design/navigation'
import { addDays, isValidDate, today, weekday } from '../../engine/dates'
import { planSectionFromRoute, type AgendaGoalFilter, type PlanSection } from '../../engine/agenda'
import { useGoalView, usePlanLabels } from '../../state/planView'
import {
  resolveAgendaGoalRoute,
  useAgendaDay,
  useAgendaGoalTasks,
  useAgendaGoals,
  useAgendaStrip,
  useAgendaTaskGroups,
  useAgendaVisibleDay,
  useCompletedTasksByDay,
} from '../../state/agenda'
import { useGoalStore } from '../../state/goals'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { PathSections } from '../path'
import { GoalRing } from '../path/GoalRing'
import { DayStrip } from './DayStrip'
import { GoalSheet } from './GoalSheet'
import { ChatButton } from '../shell/ChatButton'
import { ProfileButton } from '../shell/ProfileButton'
import { TaskSheet } from './TaskSheet'
import { TaskRow } from './TaskRow'
import { offerTaskUndo } from './taskCompletion'
import { resolveTaskLink } from './taskLink'
import './plan.css'

const SECTIONS = [
  { value: 'tasks', label: ru.agenda.doneView.tasksTab },
  { value: 'goals', label: ru.plan.segments.goals },
  { value: 'habits', label: ru.path.habits },
  { value: 'skills', label: ru.path.skills },
] as const

function GroupLabel({ children }: { children: string }) {
  return <p className="px-1 pt-1 text-caption font-semibold uppercase text-label-secondary">{children}</p>
}

function goalDeadlineText(view: NonNullable<ReturnType<typeof useGoalView>>): string {
  if (view.deadline === 'none') return ru.plan.goal.deadline.none
  if (view.deadline === 'done') return ru.plan.goal.deadline.done
  if (view.daysLeft === null) return ru.plan.goal.deadline.none
  if (view.daysLeft < 0) return ru.plan.goal.deadline.overdue(Math.abs(view.daysLeft))
  if (view.deadline === 'soon') return ru.plan.goal.deadline.soon(view.daysLeft)
  return ru.plan.goal.deadline.ok(view.daysLeft)
}

function goalNextText(view: NonNullable<ReturnType<typeof useGoalView>>): string {
  if (view.next?.kind === 'milestone') return ru.plan.goal.nextMilestone(view.next.milestone.title)
  if (view.next?.kind === 'task') return ru.plan.goal.nextMilestone(view.next.task.title)
  return ru.plan.goal.noPlan
}

function practiceRoute(key: PracticeKey): string {
  if (key === 'cognitiveDistortions') return '/recovery?open=distortions'
  if (key === 'casinoDeconstructor') return '/recovery?open=casino'
  if (key === 'logicTrainer') return '/recovery?open=logic'
  return `/recovery?open=${key}`
}

/** Вкладка «План»: задачи по дням, а рядом — цели, привычки и навыки. Раздел хранится в адресе (?tab=). */
export function PlanScreen() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const backToToday = useGoBack('/today')
  const [searchParams, setSearchParams] = useSearchParams()
  const section = planSectionFromRoute({
    tab: searchParams.get('tab'),
    habit: searchParams.get('habit'),
    goal: searchParams.get('goal'),
    date: searchParams.get('date'),
  })
  const [selectedDate, setSelectedDate] = useState(() => {
    const routeDate = searchParams.get('date')
    return routeDate && isValidDate(routeDate) ? routeDate : today()
  })
  const [goalFilter, setGoalFilter] = useState<AgendaGoalFilter>(() => {
    const raw = searchParams.get('goal')
    return raw === 'none' ? 'unlinked' : raw ?? 'all'
  })
  const [routeHint, setRouteHint] = useState(false)
  const [planTab, setPlanTab] = useState<'tasks' | 'done'>('tasks')
  const [doneScope, setDoneScope] = useState<'day' | 'all'>('day')
  const [taskOpen, setTaskOpen] = useState(false)
  const [returnToToday, setReturnToToday] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [taskDate, setTaskDate] = useState<string | null>(today())
  const [taskGoalId, setTaskGoalId] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [contextGoalId, setContextGoalId] = useState<string | null>(null)
  const [returnToGoalId, setReturnToGoalId] = useState<string | null>(null)
  const [deleteTask, setDeleteTask] = useState<Task | null>(null)

  const goals = useAgendaGoals()
  const goalsLoaded = useGoalStore((state) => state.loaded)
  const allTasks = useTaskStore((state) => state.tasks)
  const tasksLoaded = useTaskStore((state) => state.loaded)
  const labels = usePlanLabels()
  const dayView = useAgendaDay(selectedDate, goalFilter)
  const visibleDay = useAgendaVisibleDay(selectedDate, goalFilter)
  const dayGroups = useAgendaTaskGroups(visibleDay)
  const completedView = useCompletedTasksByDay(goalFilter)
  const strip = useAgendaStrip(selectedDate, goalFilter)
  const goalView = useGoalView(contextGoalId)
  const goalContextTasks = useAgendaGoalTasks(contextGoalId)

  useEffect(() => {
    if (contextGoalId !== null && goalsLoaded && goalView === null) setContextGoalId(null)
  }, [contextGoalId, goalView, goalsLoaded])

  const reschedule = useTaskStore((state) => state.reschedule)
  const updateTask = useTaskStore((state) => state.update)
  const toggleTask = useTaskStore((state) => state.toggle)
  const removeTask = useTaskStore((state) => state.remove)
  const toast = useUiStore((state) => state.toast)

  // Sync inbound Path links and browser history with the selected date and goal filter.
  useEffect(() => {
    const rawDate = searchParams.get('date')
    const nextDate = rawDate && isValidDate(rawDate) ? rawDate : today()
    const rawGoal = searchParams.get('goal')
    const resolvedGoal = resolveAgendaGoalRoute(rawGoal, goals, goalsLoaded)
    const nextFilter = resolvedGoal.filter
    setSelectedDate(nextDate)
    setGoalFilter(nextFilter)
    if (resolvedGoal.invalid) setRouteHint(true)
    else if (rawGoal !== null) setRouteHint(false)

    const invalidDate = rawDate !== null && !isValidDate(rawDate)
    const invalidGoal = resolvedGoal.invalid
    const link = resolveTaskLink(searchParams, state, allTasks, tasksLoaded)
    if (link?.task) {
      setEditingTask(link.task)
      setTaskDate(link.task.date)
      setTaskGoalId(link.task.goalId)
      setReturnToToday(link.fromToday)
      setTaskOpen(true)
    } else if (link) {
      toast(ru.plan.task.missing)
    }
    // Убираем обработанную ссылку без отдельной записи в истории.
    if (link || invalidDate || invalidGoal) {
      const params = new URLSearchParams(searchParams)
      if (link) params.delete('task')
      if (invalidDate) params.set('date', today())
      if (invalidGoal) params.delete('goal')
      setSearchParams(params, { replace: true, state: link ? null : state })
    }
  }, [searchParams, setSearchParams, goals, goalsLoaded, state, allTasks, tasksLoaded, toast])

  const updateRoute = (date: string, filter: AgendaGoalFilter) => {
    setSelectedDate(date)
    setGoalFilter(filter)
    setRouteHint(false)
    const params = new URLSearchParams(searchParams)
    params.set('date', date)
    if (filter === 'all') params.delete('goal')
    else if (filter === 'unlinked') params.set('goal', 'none')
    else params.set('goal', filter)
    setSearchParams(params)
  }

  const openSection = (next: PlanSection) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'tasks') params.delete('tab')
    else {
      params.set('tab', next)
      // Вне задач ?goal= означает «открыть карточку цели», а не фильтр.
      params.delete('goal')
    }
    setSearchParams(params, { replace: true })
  }

  const openNewTask = (date: string | null = selectedDate, goalId: string | null = null, fromGoalContext: string | null = null) => {
    setReturnToGoalId(fromGoalContext)
    setEditingTask(null)
    setTaskDate(date)
    setTaskGoalId(goalId)
    setTaskOpen(true)
  }
  const openTask = (task: Task) => {
    setReturnToGoalId(contextGoalId)
    if (contextGoalId) setContextGoalId(null)
    setEditingTask(task)
    setTaskDate(task.date)
    setTaskGoalId(task.goalId)
    setTaskOpen(true)
  }
  const closeTask = () => {
    setTaskOpen(false)
    setReturnToGoalId(null)
    if (returnToToday) {
      setReturnToToday(false)
      // TaskForm вызывает onClose и после быстрой отметки внутри формы.
      if (editingTask?.status === 'open') offerTaskUndo(editingTask.id)
      backToToday()
    }
  }
  const openGoalEditor = (goal: Goal) => {
    setReturnToGoalId(goal.id)
    setContextGoalId(null)
    setEditingGoalId(goal.id)
    setGoalOpen(true)
  }
  const safely = (action: () => Promise<unknown>) => {
    void action().catch(() => toast(ru.common.saveError))
  }

  const onToggle = (task: Task) => {
    const markingDone = task.status === 'open'
    safely(async () => {
      await toggleTask(task.id)
      if (markingDone) {
        toast(ru.plan.task.doneToast, {
          label: ru.common.undo,
          run: () => safely(() => toggleTask(task.id)),
        })
      } else {
        toast(ru.plan.task.reopen)
      }
    })
  }

  const onReschedule = (task: Task, date: string) => {
    const previousDate = task.date
    safely(async () => {
      await reschedule(task.id, date)
      toast(ru.plan.task.moved, {
        label: ru.common.undo,
        run: () => safely(() => updateTask(task.id, { date: previousDate })),
      })
    })
  }

  const onRescheduleAllOverdue = () => {
    const items = dayView.overdue.map((task) => ({ id: task.id, date: task.date }))
    if (items.length === 0) return
    safely(async () => {
      await Promise.all(items.map((item) => reschedule(item.id, today())))
      toast(ru.plan.task.movedAll(items.length), {
        label: ru.common.undo,
        run: () => safely(() => Promise.all(items.map((item) => updateTask(item.id, { date: item.date })))),
      })
    })
  }

  const row = (task: Task, opts?: { wide?: boolean; overdue?: boolean; history?: boolean }) => (
    <TaskRow
      key={task.id}
      task={task}
      labels={labels}
      wide={opts?.wide}
      overdue={opts?.overdue}
      completedVariant={opts?.history ? 'history' : 'strike'}
      onToggle={() => onToggle(task)}
      onOpen={() => openTask(task)}
      onGoalClick={setContextGoalId}
      menuItems={[
        ...(task.practiceKey && ru.plan.recovery.practice[task.practiceKey]
          ? [{
              id: 'practice',
              icon: ShieldCheck,
              label: ru.plan.practiceTask(ru.plan.recovery.practice[task.practiceKey].title),
              onSelect: () => navigate(practiceRoute(task.practiceKey!)),
            }]
          : []),
        ...(task.status === 'done'
          ? [{ id: 'reopen', icon: RotateCcw, label: ru.agenda.doneView.reopenAction, onSelect: () => onToggle(task) }]
          : []),
        ...(task.status === 'open' && task.date !== today()
          ? [{ id: 'today', icon: CalendarCheck, label: ru.plan.task.rescheduleToday, onSelect: () => onReschedule(task, today()) }]
          : []),
        ...(task.status === 'open' && task.date !== addDays(today(), 1)
          ? [{ id: 'tomorrow', icon: ChevronRight, label: ru.plan.task.rescheduleTomorrow, onSelect: () => onReschedule(task, addDays(today(), 1)) }]
          : []),
        { id: 'edit', icon: Pencil, label: ru.today.actionEdit, onSelect: () => openTask(task) },
        { id: 'delete', icon: Trash2, label: ru.plan.task.delete, danger: true, dividerBefore: true, onSelect: () => setDeleteTask(task) },
      ]}
    />
  )

  const date = today()
  const dateSubtitle = ru.weekdaysLong[weekday(selectedDate) - 1]
  const selectedDateLabel = formatDate(selectedDate, Number(selectedDate.slice(0, 4)))
  const dayTitle = selectedDate === date ? ru.plan.today : selectedDate === addDays(date, 1) ? ru.plan.tomorrow : selectedDateLabel
  const filterGoals = goals
  const doneForSelectedDay = completedView.forDate(selectedDate)
  const doneBadgeCount = doneScope === 'all' ? completedView.totalDone : doneForSelectedDay.length
  const hasVisibleTasks = visibleDay.overdue.length > 0 || dayGroups.length > 0
  const weekEnd = addDays(strip.start, 6)
  // Неделя внутри одного месяца — короче («14–20 декабря»), чтобы рядом поместилась кнопка «Сегодня».
  const weekEndLabel = formatDate(weekEnd, Number(weekEnd.slice(0, 4)))
  const weekLabel = strip.start.slice(0, 7) === weekEnd.slice(0, 7)
    ? `${Number(strip.start.slice(-2))}–${weekEndLabel}`
    : `${formatDate(strip.start, Number(strip.start.slice(0, 4)))} – ${weekEndLabel}`
  const yesterdayDate = addDays(date, -1)
  const formatDoneDayHeader = (d: string) =>
    d === date ? ru.plan.today : d === yesterdayDate ? ru.agenda.doneView.yesterday : formatDate(d, Number(d.slice(0, 4)))

  return (
    <Screen
      title={ru.screens.plan}
      subtitle={section === 'tasks' ? `${dayTitle}, ${dateSubtitle}` : ru.pathLayout.hint}
      leading={<ProfileButton />}
      trailing={
        <div className="flex items-center">
          <IconButton icon={BarChart3} label={ru.profile.rhythmOpen} onClick={() => navigate('/progress')} />
          <ChatButton />
          <IconButton icon={Plus} iconSize={22} label={ru.add.button} onClick={() => openAddSheet(section === 'tasks' ? { date: selectedDate } : undefined)} />
        </div>
      }
      tabbed
    >
      <Segmented wrapAtLarge label={ru.screens.plan} value={section} onChange={openSection} options={SECTIONS} />

      {section === 'tasks' ? (
        <>
          <Card padding={1} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-0.5">
              <IconButton icon={ChevronLeft} label={ru.agenda.previousWeek} onClick={() => updateRoute(addDays(selectedDate, -7), goalFilter)} />
              <div className="flex min-w-0 items-center gap-1">
                <label className="touch control-soft relative flex items-center gap-0.5 rounded-full bg-fill px-1 text-caption font-semibold text-label">
                  <Icon icon={CalendarDays} size={14} className="shrink-0 text-accent" />
                  <span className="truncate tabular-nums">{weekLabel}</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => {
                      if (isValidDate(event.target.value)) updateRoute(event.target.value, goalFilter)
                    }}
                    aria-label={ru.agenda.selectedDate}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
                {selectedDate !== date && (
                  <Button size="small" variant="secondary" onClick={() => updateRoute(date, goalFilter)}>
                    {ru.plan.today}
                  </Button>
                )}
              </div>
              <IconButton icon={ChevronRight} label={ru.agenda.nextWeek} onClick={() => updateRoute(addDays(selectedDate, 7), goalFilter)} />
            </div>

            <DayStrip
              start={strip.start}
              days={strip.days}
              selectedDate={selectedDate}
              onSelect={(day) => updateRoute(day, goalFilter)}
            />
          </Card>

          {(goalFilter !== 'all' || routeHint) && (
            <div className="flex flex-col gap-0.5">
              <div role="group" aria-label={ru.agenda.filter} className="agenda-filter-scroll -mr-2 flex gap-1 overflow-x-auto pr-2">
                <Chip
                  selected={goalFilter === 'all'}
                  onClick={() => updateRoute(selectedDate, 'all')}
                  className="shrink-0 text-caption font-semibold"
                >
                  {ru.agenda.all}
                </Chip>
                {filterGoals.map((goal) => (
                  <Chip
                    key={goal.id}
                    selected={goalFilter === goal.id}
                    onClick={() => updateRoute(selectedDate, goal.id)}
                    className="max-w-24 shrink-0 truncate text-caption font-semibold"
                  >
                    {goal.title}
                  </Chip>
                ))}
                <Chip
                  selected={goalFilter === 'unlinked'}
                  onClick={() => updateRoute(selectedDate, 'unlinked')}
                  className="shrink-0 text-caption font-semibold"
                >
                  {ru.agenda.unlinked}
                </Chip>
              </div>
              {routeHint && <p className="px-1 text-caption text-warning">{ru.agenda.missingGoal}</p>}
            </div>
          )}

          {/* Второстепенный переключатель: уже разделов «Плана» и с подписью слева, чтобы с ними не спорить */}
          <div className="grid grid-cols-4 items-center">
            <span className="pl-1 text-caption font-semibold text-label-secondary" aria-hidden="true">
              {ru.agenda.dayTasks}
            </span>
            <div className="col-span-3">
              <Segmented
                label={ru.agenda.dayTasks}
                value={planTab}
                onChange={setPlanTab}
                options={[
                  { value: 'tasks', label: ru.agenda.doneView.tasksTab },
                  {
                    value: 'done',
                    label: doneBadgeCount > 0 ? ru.agenda.completed(doneBadgeCount) : ru.agenda.doneView.doneTab,
                  },
                ]}
              />
            </div>
          </div>

          {planTab === 'tasks' ? (
            <>
              <section className="flex flex-col gap-1">
                {visibleDay.overdue.length > 0 && (
                  <section className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5">
                      <GroupLabel>{ru.plan.overdue}</GroupLabel>
                      {dayView.overdue.length > 1 && (
                        <Button size="small" variant="secondary" className="max-w-full" onClick={onRescheduleAllOverdue}>
                          {ru.plan.task.rescheduleAllToday(dayView.overdue.length)}
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      {visibleDay.overdue.map((task) => row(task, { wide: true, overdue: true }))}
                    </div>
                  </section>
                )}
                {dayGroups.map((group) => (
                  <section key={group.id} className="flex flex-col gap-1">
                    <GroupLabel>{group.title}</GroupLabel>
                    <div className="flex flex-col gap-1">
                      {group.tasks.map((task) => row(task, { wide: true }))}
                    </div>
                  </section>
                ))}
                {!hasVisibleTasks && (
                  <Card padding={2} className="flex flex-col items-center gap-1 text-center">
                    <span className="flex size-6 items-center justify-center rounded-full bg-success/15 text-success">
                      <Icon icon={Check} size={20} />
                    </span>
                    <strong className="text-body">{dayView.done.length > 0 ? ru.agenda.allDone : ru.agenda.emptyTitle}</strong>
                    <span className="w-full text-caption text-label-secondary">
                      {dayView.done.length > 0 ? ru.agenda.allDoneHint : goalFilter === 'all' ? ru.agenda.emptyHint : ru.agenda.emptyFiltered}
                    </span>
                    <Button variant="secondary" onClick={() => openNewTask(selectedDate, goalFilter === 'all' || goalFilter === 'unlinked' ? null : goalFilter)}>
                      {ru.plan.emptyAction}
                    </Button>
                  </Card>
                )}
              </section>

              {visibleDay.someday.length > 0 && (
                <section className="flex flex-col gap-1">
                  <GroupLabel>{ru.plan.someday}</GroupLabel>
                  <div className="flex flex-col gap-1">
                    {visibleDay.someday.map((task) => row(task, { wide: true }))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="flex flex-col gap-1.5">
              <div className="grid grid-cols-4">
                <div className="col-span-3 col-start-2">
                  <Segmented<'day' | 'all'>
                    label={ru.agenda.doneView.scopeLabel}
                    value={doneScope}
                    onChange={setDoneScope}
                    options={[
                      { value: 'day', label: ru.agenda.doneView.selectedDay },
                      { value: 'all', label: ru.agenda.doneView.allDays },
                    ]}
                  />
                </div>
              </div>

              {doneScope === 'day' ? (
                doneForSelectedDay.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    {doneForSelectedDay.map((task) => row(task, { wide: true, history: true }))}
                  </div>
                ) : (
                  <Card padding={2} className="flex flex-col items-center gap-1 text-center">
                    <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
                      <Icon icon={CalendarCheck} size={20} />
                    </span>
                    <p className="text-body text-label-secondary">{ru.agenda.doneView.emptyDay}</p>
                    <Button variant="secondary" onClick={() => setPlanTab('tasks')}>
                      {ru.agenda.doneView.backToTasks}
                    </Button>
                  </Card>
                )
              ) : completedView.groups.length > 0 ? (
                completedView.groups.map((group) => (
                  <section key={group.date} className="flex flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-1 px-1">
                      <span className="text-caption font-semibold uppercase text-label-secondary">
                        {formatDoneDayHeader(group.date)}
                      </span>
                      <span className="text-caption tabular-nums text-label-secondary">{group.tasks.length}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {group.tasks.map((task) => row(task, { wide: true, history: true }))}
                    </div>
                  </section>
                ))
              ) : (
                <Card padding={2} className="flex flex-col items-center gap-1 text-center">
                  <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Icon icon={CalendarCheck} size={20} />
                  </span>
                  <p className="text-body text-label-secondary">{ru.agenda.doneView.emptyAll}</p>
                  <Button variant="secondary" onClick={() => setPlanTab('tasks')}>
                    {ru.agenda.doneView.backToTasks}
                  </Button>
                </Card>
              )}
            </section>
          )}
        </>
      ) : (
        <PathSections section={section} />
      )}

      <TaskSheet
        open={taskOpen}
        onClose={closeTask}
        onBack={
          returnToToday ? closeTask : returnToGoalId
            ? () => {
                const gid = returnToGoalId
                setTaskOpen(false)
                setReturnToGoalId(null)
                setContextGoalId(gid)
              }
            : undefined
        }
        task={editingTask}
        defaultDate={taskDate}
        defaultGoalId={taskGoalId}
      />
      <GoalSheet
        open={goalOpen}
        onClose={() => {
          setGoalOpen(false)
          setReturnToGoalId(null)
        }}
        onBack={
          returnToGoalId
            ? () => {
                const gid = returnToGoalId
                setGoalOpen(false)
                setReturnToGoalId(null)
                setContextGoalId(gid)
              }
            : undefined
        }
        goal={goals.find((goal) => goal.id === editingGoalId) ?? null}
        onAddTask={(goal) => {
          setGoalOpen(false)
          openNewTask(selectedDate, goal.id, goal.id)
        }}
      />
      <Sheet
        open={contextGoalId !== null && goalView !== null}
        onClose={() => setContextGoalId(null)}
        label={goalView?.goal.title ?? ru.agenda.goalTasks}
        footer={
          goalView ? (
            <div className="flex gap-1">
              <Button variant="secondary" className="min-w-0 flex-1 px-1.5 text-caption" onClick={() => openGoalEditor(goalView.goal)}>
                {ru.plan.goal.editAction}
              </Button>
              <Button
                className="min-w-0 flex-1 px-1.5 text-caption"
                onClick={() => {
                  const gid = goalView.goal.id
                  setContextGoalId(null)
                  openNewTask(selectedDate, gid, gid)
                }}
              >
                <Icon icon={Plus} size={18} />
                {ru.plan.emptyAction}
              </Button>
            </div>
          ) : undefined
        }
      >
        {goalView && (
          <div className="flex flex-col gap-2 px-2 pb-2 pt-1">
            <div className="flex items-start gap-1.5">
              <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon icon={Target} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-caption font-semibold uppercase text-accent">
                    {ru.plan.goal.status[goalView.goal.status]}
                  </span>
                  <span className="text-caption text-label-secondary">{goalDeadlineText(goalView)}</span>
                </div>
                <h2 className="text-title font-bold">{goalView.goal.title}</h2>
                {goalView.goal.why && (
                  <p className="text-caption text-label-secondary">{goalView.goal.why}</p>
                )}
              </div>
            </div>

            <Card padding={1} className="flex items-center gap-1.5 bg-inset p-1.5">
              <GoalRing progress={goalView.progress} color="var(--color-accent)" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="break-words text-body font-semibold">{goalNextText(goalView)}</span>
                {goalView.progress.hasPlan && (
                  <span className="text-caption tabular-nums text-label-secondary">
                    {ru.plan.goal.progress(goalView.progress.done, goalView.progress.total)}
                  </span>
                )}
              </div>
            </Card>

            <h3 className="px-0.5 text-caption font-semibold uppercase text-label-secondary">{ru.agenda.goalTasks}</h3>
            {goalContextTasks.length > 0 ? (
              <div className="grid grid-cols-2 gap-1">
                {goalContextTasks.map((task) => row(task, { wide: goalContextTasks.length === 1 }))}
              </div>
            ) : (
              <Card padding={2} className="bg-inset text-center">
                <p className="text-caption text-label-secondary">{ru.plan.goal.noPlan}</p>
              </Card>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={deleteTask !== null}
        title={ru.plan.task.deleteTitle(deleteTask?.title ?? '')}
        message={ru.plan.task.deleteHint}
        confirmLabel={ru.plan.task.deleteAction}
        danger
        onClose={() => setDeleteTask(null)}
        onConfirm={() => {
          if (deleteTask) safely(async () => {
            await removeTask(deleteTask.id)
            toast(ru.plan.task.deleted)
            setDeleteTask(null)
          })
        }}
      />
    </Screen>
  )
}
