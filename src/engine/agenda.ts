/** Чистые выборки для task-first экрана плана. */

import type { Task } from '../db/types'
import { startOfWeek, type DateString } from './dates'
import { sortTasks, tasksForDay, tasksForGoal, weekLoad, type DayTasks, type WeekDayLoad } from './tasks'

export type AgendaGoalFilter = 'all' | 'unlinked' | string

export interface AgendaDay extends DayTasks {
  someday: Task[]
  openCount: number
  totalCount: number
  progressRatio: number
}

export interface AgendaWeekDay extends WeekDayLoad {
  openCount: number
}

export interface AgendaWeek {
  start: DateString
  days: AgendaWeekDay[]
  totalCount: number
  totalMinutes: number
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

export function agendaWeek(tasks: readonly Task[], date: DateString, goalId: AgendaGoalFilter): AgendaWeek {
  const start = startOfWeek(date)
  const filtered = filterAgendaTasks(tasks, goalId)
  const loads = weekLoad(filtered, start)
  const days = loads.map((load) => {
    const day = tasksForDay(filtered, load.date)
    return { ...load, openCount: day.timed.length + day.anytime.length }
  })
  return {
    start,
    days,
    totalCount: days.reduce((sum, day) => sum + day.count, 0),
    totalMinutes: days.reduce((sum, day) => sum + day.minutes, 0),
  }
}

