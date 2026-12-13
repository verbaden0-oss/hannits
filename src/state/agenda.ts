/** Данные и производные выборки для task-first экрана «План». */

import { useMemo } from 'react'
import type { Goal, Task } from '../db/types'
import { ru } from '../content/ru'
import {
  agendaDay,
  agendaGoalTasks,
  agendaStrip,
  agendaVisibleDay,
  completedTasksByDay,
  completedTasksForDate,
  type AgendaDay,
  type AgendaGoalFilter,
  type AgendaVisibleDay,
  type CompletedDayGroup,
} from '../engine/agenda'
import { isoToLocalDate, today } from '../engine/dates'
import type { PlanLabels } from './planView'
import { useGoalStore } from './goals'
import { useTaskStore } from './tasks'

export function useAgendaTasks(): Task[] {
  return useTaskStore((state) => state.tasks)
}

export function useAgendaGoals(): Goal[] {
  return useGoalStore((state) => state.goals)
}

export function resolveAgendaGoalRoute(raw: string | null, goals: readonly Goal[], loaded: boolean): {
  filter: AgendaGoalFilter
  invalid: boolean
} {
  if (raw === null) return { filter: 'all', invalid: false }
  if (raw === 'none') return { filter: 'unlinked', invalid: false }
  if (!loaded) return { filter: 'all', invalid: false }
  const validGoal = goals.some((goal) => goal.id === raw)
  return { filter: validGoal ? raw : 'all', invalid: !validGoal }
}

export function useAgendaDay(date: string, goalFilter: AgendaGoalFilter) {
  const tasks = useAgendaTasks()
  const actualToday = today()
  return useMemo(() => agendaDay(tasks, date, actualToday, goalFilter), [tasks, date, actualToday, goalFilter])
}

export function useAgendaStrip(date: string, goalFilter: AgendaGoalFilter) {
  const tasks = useAgendaTasks()
  return useMemo(() => agendaStrip(tasks, date, goalFilter), [tasks, date, goalFilter])
}

export function useAgendaGoalTasks(goalId: string | null) {
  const tasks = useAgendaTasks()
  return useMemo(() => agendaGoalTasks(tasks, goalId), [tasks, goalId])
}

export interface AgendaTaskDetails {
  hasTime: boolean
  text: string
}

/** Format associated task metadata once in state rather than deriving it in the row component. */
export function agendaTaskDetails(task: Task, labels: PlanLabels): AgendaTaskDetails {
  const parts = [task.time ?? ru.agenda.noTime, task.durationMin ? ru.plan.minutes(task.durationMin) : ru.agenda.noDuration]
  if (task.habitId && labels.habitTitles[task.habitId]) parts.push(ru.plan.linkedHabit(labels.habitTitles[task.habitId]))
  if (task.skillId && labels.skillTitles[task.skillId]) parts.push(ru.plan.linkedSkill(labels.skillTitles[task.skillId]))
  if (task.practiceKey) {
    const practiceCopy = ru.plan.recovery.practice[task.practiceKey]
    if (practiceCopy) parts.push(ru.plan.practiceTask(practiceCopy.title))
  }
  return { hasTime: task.time !== null, text: parts.join(' · ') }
}

export interface AgendaTaskGroup {
  id: 'timed' | 'anytime'
  title: string
  tasks: Task[]
}

export function agendaTaskGroups(day: AgendaDay | AgendaVisibleDay): AgendaTaskGroup[] {
  const groups: AgendaTaskGroup[] = []
  if (day.timed.length > 0) groups.push({ id: 'timed', title: ru.plan.timed, tasks: day.timed })
  if (day.anytime.length > 0) groups.push({ id: 'anytime', title: ru.plan.anytime, tasks: day.anytime })
  return groups
}

export function useAgendaTaskGroups(day: AgendaDay | AgendaVisibleDay): AgendaTaskGroup[] {
  return useMemo(() => agendaTaskGroups(day), [day])
}

export function useAgendaVisibleDay(date: string, goalFilter: AgendaGoalFilter): AgendaVisibleDay {
  const tasks = useAgendaTasks()
  const actualToday = today()
  return useMemo(
    () => agendaVisibleDay(tasks, date, actualToday, goalFilter, isoToLocalDate),
    [tasks, date, actualToday, goalFilter],
  )
}

export interface CompletedTasksView {
  groups: CompletedDayGroup[]
  totalDone: number
  forDate: (date: string) => Task[]
}

export function useCompletedTasksByDay(goalFilter: AgendaGoalFilter): CompletedTasksView {
  const tasks = useAgendaTasks()
  return useMemo(() => {
    const groups = completedTasksByDay(tasks, goalFilter, isoToLocalDate)
    const totalDone = groups.reduce((sum, g) => sum + g.tasks.length, 0)
    return {
      groups,
      totalDone,
      forDate: (date: string) => completedTasksForDate(groups, date),
    }
  }, [tasks, goalFilter])
}
