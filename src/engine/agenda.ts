/** Чистые выборки для task-first экрана плана. */

import type { Task } from '../db/types'
import { addDays, isValidDate, startOfWeek, type DateString } from './dates'
import { sortTasks, tasksForDay, tasksForGoal, type DayTasks } from './tasks'

export type AgendaGoalFilter = 'all' | 'unlinked' | string

export interface AgendaDay extends DayTasks {
  someday: Task[]
  openCount: number
  totalCount: number
  progressRatio: number
}

export interface AgendaVisibleDay {
  overdue: Task[]
  timed: Task[]
  anytime: Task[]
  someday: Task[]
}

export interface CompletedDayGroup {
  date: DateString
  tasks: Task[]
}

export interface AgendaStripDay {
  date: DateString
  openCount: number
}

/** Лента дней вокруг выбранной недели. */
export interface AgendaStrip {
  start: DateString
  days: AgendaStripDay[]
}

export type PlanSection = 'tasks' | 'goals' | 'habits' | 'skills'

export interface PlanRoute {
  tab: string | null
  habit: string | null
  goal: string | null
  date: string | null
}

/**
 * Раздел «Плана» по адресу. Ссылка на привычку или цель открывает её раздел;
 * цель вместе с датой — это фильтр задач, а не карточка цели.
 */
export function planSectionFromRoute({ tab, habit, goal, date }: PlanRoute): PlanSection {
  if (habit) return 'habits'
  if (tab === 'goals' || tab === 'habits' || tab === 'skills') return tab
  if (tab === null && goal && goal !== 'none' && !date) return 'goals'
  return 'tasks'
}
/** Локальная дата выполнения задачи (completedAt -> date -> createdAt). */
export function completedDateOfTask(
  task: Task,
  resolveIsoDate?: (iso: string) => DateString | null,
): DateString {
  if (task.completedAt) {
    const resolved = resolveIsoDate ? resolveIsoDate(task.completedAt) : task.completedAt.slice(0, 10)
    if (resolved && isValidDate(resolved)) return resolved
  }
  if (task.date && isValidDate(task.date)) return task.date
  return task.createdAt
}

/** Сортировка задач внутри дня на месте без переброса при отметке выполнения. */
export function sortTasksInPlace(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority
    const ta = a.time ?? '99:99'
    const tb = b.time ?? '99:99'
    if (ta !== tb) return ta < tb ? -1 : 1
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1
  })
}

export function filterAgendaTasks(tasks: readonly Task[], goalId: AgendaGoalFilter): Task[] {
  if (goalId === 'all') return [...tasks]
  if (goalId === 'unlinked') return tasks.filter((task) => task.goalId === null)
  return tasks.filter((task) => task.goalId === goalId)
}

export function agendaDay(
  tasks: readonly Task[],
  date: DateString,
  actualToday: DateString,
  goalId: AgendaGoalFilter,
): AgendaDay {
  const filtered = filterAgendaTasks(tasks, goalId)
  const day = date === actualToday
    ? tasksForDay(filtered, date)
    : {
        overdue: [],
        timed: sortTasks(filtered.filter((task) => task.status === 'open' && task.date === date && task.time !== null)),
        anytime: sortTasks(filtered.filter((task) => task.status === 'open' && task.date === date && task.time === null)),
        done: sortTasks(filtered.filter((task) => task.status === 'done' && task.date === date)),
      }
  const someday = sortTasks(filtered.filter((task) => task.status === 'open' && task.date === null))
  const openCount = day.overdue.length + day.timed.length + day.anytime.length
  const totalCount = openCount + day.done.length
  return {
    ...day,
    someday,
    openCount,
    totalCount,
    progressRatio: totalCount > 0 ? day.done.length / totalCount : 0,
  }
}

export function agendaGoalTasks(tasks: readonly Task[], goalId: string | null): Task[] {
  return goalId === null ? [] : tasksForGoal(tasks, goalId).filter((task) => task.status !== 'cancelled')
}

const STRIP_WEEKS_BEFORE = 2
const STRIP_WEEKS = 5

/** Пять недель вокруг выбранной даты с числом открытых задач на каждый день. */
export function agendaStrip(tasks: readonly Task[], date: DateString, goalId: AgendaGoalFilter): AgendaStrip {
  const start = startOfWeek(date)
  const openByDate = new Map<DateString, number>()
  for (const task of filterAgendaTasks(tasks, goalId)) {
    if (task.status === 'open' && task.date) openByDate.set(task.date, (openByDate.get(task.date) ?? 0) + 1)
  }
  const days = Array.from({ length: STRIP_WEEKS * 7 }, (_, index) => {
    const day = addDays(start, index - STRIP_WEEKS_BEFORE * 7)
    return { date: day, openCount: openByDate.get(day) ?? 0 }
  })
  return { start, days }
}
/**
 * Выборка дня с сохранением выполненных задач на их местах:
 * - задачи выбранной даты остаются в `timed` / `anytime`, не исчезая при отметке;
 * - на сегодняшний день закрытые сегодня просроченные и «когда-нибудь» задачи также остаются видимыми.
 */
export function agendaVisibleDay(
  tasks: readonly Task[],
  date: DateString,
  actualToday: DateString,
  goalId: AgendaGoalFilter,
  resolveIsoDate?: (iso: string) => DateString | null,
): AgendaVisibleDay {
  const filtered = filterAgendaTasks(tasks, goalId)
  const completedToday = (task: Task) =>
    task.status === 'done' && completedDateOfTask(task, resolveIsoDate) === actualToday

  const overdue =
    date === actualToday
      ? sortTasksInPlace(
          filtered.filter(
            (t) =>
              t.date !== null &&
              t.date < date &&
              (t.status === 'open' || completedToday(t)),
          ),
        )
      : []

  const dayTasks = filtered.filter((t) => t.date === date && (t.status === 'open' || t.status === 'done'))
  const timed = sortTasksInPlace(dayTasks.filter((t) => t.time !== null))
  const anytime = sortTasksInPlace(dayTasks.filter((t) => t.time === null))

  const someday = sortTasksInPlace(
    filtered.filter(
      (t) =>
        t.date === null &&
        (t.status === 'open' || completedToday(t)),
    ),
  )

  return { overdue, timed, anytime, someday }
}

/** Выполненные задачи, сгруппированные по дням от новых к старым (с фильтром по цели). */
export function completedTasksByDay(
  tasks: readonly Task[],
  goalId: AgendaGoalFilter,
  resolveIsoDate?: (iso: string) => DateString | null,
): CompletedDayGroup[] {
  const filtered = filterAgendaTasks(tasks, goalId).filter((t) => t.status === 'done')
  const byDate = new Map<DateString, Task[]>()
  for (const task of filtered) {
    const dayKey = completedDateOfTask(task, resolveIsoDate)
    const bucket = byDate.get(dayKey)
    if (bucket) bucket.push(task)
    else byDate.set(dayKey, [task])
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => (a > b ? -1 : a < b ? 1 : 0))
    .map(([date, group]) => ({
      date,
      tasks: [...group].sort((a, b) => {
        const ca = a.completedAt ?? ''
        const cb = b.completedAt ?? ''
        if (ca !== cb) return ca > cb ? -1 : 1
        return a.id < b.id ? -1 : 1
      }),
    }))
}

/** Задачи для конкретной даты из сгруппированного списка выполненных (чисто, без filter в экране). */
export function completedTasksForDate(groups: readonly CompletedDayGroup[], date: DateString): Task[] {
  for (const g of groups) {
    if (g.date === date) return g.tasks
  }
  return []
}

