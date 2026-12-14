/** Задачи «Плана»: чистые функции. Время и «сегодня» приходят аргументами (PLAN §1, §4). */

import type { Task } from '../db/types'
import { addDays, compare, eachDay, weekday, type DateString } from './dates'

export interface DayTasks {
  /** Открытые задачи с прошедшей датой. */
  overdue: Task[]
  /** Открытые задачи на день со временем. */
  timed: Task[]
  /** Открытые задачи на день без времени. */
  anytime: Task[]
  /** Выполненные задачи этого дня. */
  done: Task[]
}

export interface WeekDayLoad {
  date: DateString
  count: number
  minutes: number
}

function timeKey(task: Task): string {
  return task.time ?? '99:99'
}

/** Открытые — раньше закрытых; приоритет, время, ручной порядок, дата создания. */
export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1
    if (a.priority !== b.priority) return b.priority - a.priority
    if (timeKey(a) !== timeKey(b)) return timeKey(a) < timeKey(b) ? -1 : 1
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return compare(a.createdAt, b.createdAt) || (a.id < b.id ? -1 : 1)
  })
}

/** Задачи дня: просроченные, по времени, в любое время, выполненные. */
export function tasksForDay(tasks: readonly Task[], date: DateString): DayTasks {
  const open = tasks.filter((t) => t.status === 'open')
  const overdue = sortTasks(open.filter((t) => t.date !== null && t.date < date))
  const today = open.filter((t) => t.date === date)
  return {
    overdue,
    timed: sortTasks(today.filter((t) => t.time !== null)),
    anytime: sortTasks(today.filter((t) => t.time === null)),
    done: sortTasks(tasks.filter((t) => t.status === 'done' && t.date === date)),
  }
}

export function overdueTasks(tasks: readonly Task[], today: DateString): Task[] {
  return sortTasks(tasks.filter((t) => t.status === 'open' && t.date !== null && t.date < today))
}

/** Нагрузка недели: сколько задач и минут запланировано на каждый день. */
export function weekLoad(tasks: readonly Task[], weekStart: DateString): WeekDayLoad[] {
  const days = eachDay(weekStart, addDays(weekStart, 6)).map(date => ({ date, count: 0, minutes: 0 }))
  const byDate = new Map(days.map(day => [day.date, day]))
  for (const task of tasks) {
    if (task.status === 'cancelled' || !task.date) continue
    const day = byDate.get(task.date)
    if (!day) continue
    day.count++
    day.minutes += task.durationMin ?? 0
  }
  return days
}

/** Следующая дата повторяющейся задачи после `fromDate`; null — задача не повторяется. */
export function nextOccurrence(task: Task, fromDate: DateString): DateString | null {
  if (task.repeat === 'none' || task.date === null) return null
  if (task.repeat === 'daily') return addDays(fromDate, 1)
  if (task.repeat === 'weekly') return addDays(fromDate, 7)
  let next = addDays(fromDate, 1)
  while (weekday(next) > 5) next = addDays(next, 1)
  return next
}

/** Завершённая задача: статус и время завершения (ISO). */
export function completeTask(task: Task, at: string): Task {
  return { ...task, status: 'done', completedAt: at }
}

/** Вернуть задачу в работу и перенести на дату. */
export function rescheduleTask(task: Task, date: DateString): Task {
  const isPostponed = task.status === 'open' && task.date !== null && date > task.date
  const postponedCount = isPostponed ? (task.postponedCount ?? 0) + 1 : task.postponedCount
  return {
    ...task,
    date,
    status: task.status === 'done' ? 'open' : task.status,
    completedAt: task.status === 'done' ? null : task.completedAt,
    ...(postponedCount !== undefined ? { postponedCount } : {}),
  }
}

/** Минуты запланированных (не отменённых) задач. */
export function taskMinutes(tasks: readonly Task[]): number {
  return tasks.reduce((sum, t) => (t.status === 'cancelled' ? sum : sum + (t.durationMin ?? 0)), 0)
}

/** Задачи цели — для прогресса и экрана цели. */
export function tasksForGoal(tasks: readonly Task[], goalId: string): Task[] {
  return sortTasks(tasks.filter((t) => t.goalId === goalId))
}

/** Ближайшие задачи для карточки «План на сегодня»: просроченные, затем на день. */
export function nextTasks(tasks: readonly Task[], today: DateString, limit: number): Task[] {
  const day = tasksForDay(tasks, today)
  return [...day.overdue, ...day.timed, ...day.anytime].slice(0, Math.max(0, limit))
}

/** Открытые задачи без даты — «когда-нибудь». */
export function somedayTasks(tasks: readonly Task[]): Task[] {
  return sortTasks(tasks.filter((t) => t.status === 'open' && t.date === null))
}

export function openTaskCount(tasks: readonly Task[]): number {
  return tasks.filter((t) => t.status === 'open').length
}

/** Группировка просроченных задач по дате от более ранних к более поздним. */
export function groupOverdueTasksByDate(tasks: readonly Task[]): Array<{ date: DateString; tasks: Task[] }> {
  const byDate = new Map<DateString, Task[]>()
  for (const task of tasks) {
    if (task.date === null) continue
    const group = byDate.get(task.date) ?? []
    group.push(task)
    byDate.set(task.date, group)
  }
  return [...byDate.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([date, items]) => ({ date, tasks: sortTasks(items) }))
}
