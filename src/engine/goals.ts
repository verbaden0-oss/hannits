/** Цели «Плана»: прогресс по этапам и связанным задачам. Чистые функции. */

import type { Goal, GoalMilestone, Task } from '../db/types'
import { diffDays, type DateString } from './dates'

export interface GoalProgress {
  done: number
  total: number
  ratio: number
  /** Есть ли этапы или связанные задачи — иначе кольцо показывается пустым. */
  hasPlan: boolean
}

/** Прогресс цели: выполненные этапы + выполненные связанные задачи. */
export function goalProgress(goal: Goal, tasks: readonly Task[]): GoalProgress {
  const linked = tasks.filter((t) => t.goalId === goal.id && t.status !== 'cancelled')
  const total = goal.milestones.length + linked.length
  const done = goal.milestones.filter((m) => m.done).length + linked.filter((t) => t.status === 'done').length
  return { done, total, ratio: total > 0 ? done / total : 0, hasPlan: total > 0 }
}

export type GoalNextStep =
  | { kind: 'milestone'; milestone: GoalMilestone }
  | { kind: 'task'; task: Task }
  | null

/** Следующий шаг: первый невыполненный этап, затем первая открытая задача. */
export function goalNextStep(goal: Goal, tasks: readonly Task[]): GoalNextStep {
  const milestone = goal.milestones.find((m) => !m.done)
  if (milestone) return { kind: 'milestone', milestone }
  const task = tasks.find((t) => t.goalId === goal.id && t.status === 'open')
  return task ? { kind: 'task', task } : null
}

/** Состояние срока: без срока, в срок, скоро, просрочено, готово. */
export type GoalDeadline = 'none' | 'ok' | 'soon' | 'overdue' | 'done'

export function goalDeadlineState(goal: Goal, today: DateString): GoalDeadline {
  if (goal.status === 'done') return 'done'
  if (goal.targetDate === null) return 'none'
  const left = diffDays(today, goal.targetDate)
  if (left < 0) return 'overdue'
  if (left <= 7) return 'soon'
  return 'ok'
}

/** Сколько дней осталось до срока (отрицательное — просрочено); null — срока нет. */
export function goalDaysLeft(goal: Goal, today: DateString): number | null {
  return goal.targetDate === null ? null : diffDays(today, goal.targetDate)
}

/** Активные цели: сначала со сроком, затем без; внутри — по сроку и дате создания. */
export function activeGoals(goals: readonly Goal[]): Goal[] {
  return goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => {
      if (a.targetDate === null && b.targetDate !== null) return 1
      if (a.targetDate !== null && b.targetDate === null) return -1
      if (a.targetDate !== null && b.targetDate !== null && a.targetDate !== b.targetDate) {
        return a.targetDate < b.targetDate ? -1 : 1
      }
      return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
    })
}

/** Завершена ли цель по факту (все этапы и связанные задачи выполнены). */
export function goalIsComplete(goal: Goal, tasks: readonly Task[]): boolean {
  const progress = goalProgress(goal, tasks)
  return goal.status === 'done' || (progress.hasPlan && progress.done === progress.total)
}
