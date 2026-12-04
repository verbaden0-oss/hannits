/** Готовые данные для экранов «Плана». Фильтры и сортировки живут здесь, а не в экранах (аудит screen-logic). */

import { useMemo } from 'react'
import type { Goal, Task } from '../db/types'
import { activeGoals, goalDaysLeft, goalDeadlineState, goalNextStep, goalProgress, goalIsComplete, type GoalDeadline, type GoalNextStep, type GoalProgress } from '../engine/goals'
import { today } from '../engine/dates'
import { openTaskCount, nextTasks, somedayTasks, tasksForDay, tasksForGoal, weekLoad, type DayTasks, type WeekDayLoad } from '../engine/tasks'
import {
  bestCleanPeriod,
  cumulativeResilience,
  practiceTileSummaries,
  recentHighUrges,
  recoveryProgress,
  recoveryRecommendation,
  savedMoney,
  sobrietyDays,
  sortCopingCards,
  sortThoughtsDesc,
  supportPlanPillarsCount,
  thoughtDates,
  topThoughtDistortion,
  urgePatterns,
  type CumulativeResilience,
  type PracticeTileSummary,
  type RecoveryProgress,
  type RecoveryRecommendation,
  type SupportPlanPillars,
  type UrgePatterns,
} from '../engine/recovery'
import { detectRiskWindows, type RiskWindow } from '../engine/coach/riskWindows'
import { analyzeMotivationProgress, type MotivationProgress } from '../engine/motivationInterview'
import type { CopingCard, LapseReview, RecoveryPlan, ThoughtRecord, UrgeEntry } from '../db/types'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useRecoveryStore } from './recovery'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'

export interface PlanLabels {
  goalTitles: Record<string, string>
  habitTitles: Record<string, string>
  skillTitles: Record<string, string>
}

/** Названия связанных сущностей для строк задач и плиток целей. */
export function usePlanLabels(): PlanLabels {
  const goals = useGoalStore((s) => s.goals)
  const habits = useHabitStore((s) => s.habits)
  const skills = useSkillStore((s) => s.skills)
  return useMemo(() => {
    const goalTitles: Record<string, string> = {}
    const habitTitles: Record<string, string> = {}
    const skillTitles: Record<string, string> = {}
    goals.forEach((g) => (goalTitles[g.id] = g.title))
    habits.forEach((h) => (habitTitles[h.id] = h.title))
    skills.forEach((s) => (skillTitles[s.id] = s.title))
    return { goalTitles, habitTitles, skillTitles }
  }, [goals, habits, skills])
}

export interface PlanDayView extends DayTasks {
  date: string
  /** Три ближайшие задачи для карточки на «Сегодня». */
  next: Task[]
  /** Открытые задачи без даты. */
  someday: Task[]
  openCount: number
}

export function usePlanDay(date?: string): PlanDayView {
  const tasks = useTaskStore((s) => s.tasks)
  return useMemo(() => {
    const day = date ?? today()
    return { ...tasksForDay(tasks, day), date: day, next: nextTasks(tasks, day, 3), someday: somedayTasks(tasks), openCount: openTaskCount(tasks) }
  }, [tasks, date])
}

export interface PlanWeekDay extends WeekDayLoad {
  tasks: Task[]
}

export interface PlanWeekView {
  start: string
  days: PlanWeekDay[]
  totalCount: number
  totalMinutes: number
}

export function usePlanWeek(weekStart: string): PlanWeekView {
  const tasks = useTaskStore((s) => s.tasks)
  return useMemo(() => {
    const load = weekLoad(tasks, weekStart)
    const days = load.map((day) => {
      const dayTasks = tasksForDay(tasks, day.date)
      return { ...day, tasks: [...dayTasks.timed, ...dayTasks.anytime] }
    })
    return {
      start: weekStart,
      days,
      totalCount: days.reduce((sum, d) => sum + d.count, 0),
      totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0),
    }
  }, [tasks, weekStart])
}

export interface GoalView {
  goal: Goal
  progress: GoalProgress
  next: GoalNextStep
  deadline: GoalDeadline
  daysLeft: number | null
  tasks: Task[]
  completed: boolean
}

function toView(goal: Goal, tasks: readonly Task[], todayDate: string): GoalView {
  return {
    goal,
    progress: goalProgress(goal, tasks),
    next: goalNextStep(goal, tasks),
    deadline: goalDeadlineState(goal, todayDate),
    daysLeft: goalDaysLeft(goal, todayDate),
    tasks: tasksForGoal(tasks, goal.id),
    completed: goalIsComplete(goal, tasks),
  }
}

export interface PlanGoalsView {
  goals: GoalView[]
  completed: GoalView[]
}

export function usePlanGoals(): PlanGoalsView {
  const goals = useGoalStore((s) => s.goals)
  const tasks = useTaskStore((s) => s.tasks)
  return useMemo(() => {
    const date = today()
    const active = activeGoals(goals).map((g) => toView(g, tasks, date))
    const completed = goals.filter((g) => g.status === 'done').map((g) => toView(g, tasks, date))
    return { goals: active, completed }
  }, [goals, tasks])
}

export function useGoalView(goalId: string | null): GoalView | null {
  const goals = useGoalStore((s) => s.goals)
  const tasks = useTaskStore((s) => s.tasks)
  return useMemo(() => {
    const goal = goals.find((g) => g.id === goalId)
    return goal ? toView(goal, tasks, today()) : null
  }, [goals, tasks, goalId])
}

export interface RecoveryView {
  plan: RecoveryPlan
  days: number
  best: number
  resilience: CumulativeResilience
  saved: number | null
  patterns: UrgePatterns
  highUrges: number
  reviews: LapseReview[]
  thoughts: ThoughtRecord[]
  thoughtsSorted: ThoughtRecord[]
  thoughtDates: string[]
  copingCards: CopingCard[]
  urges: UrgeEntry[]
  progress: RecoveryProgress
  recommendation: RecoveryRecommendation
  practices: PracticeTileSummary[]
  pillars: SupportPlanPillars
  topDistortion: string | null
  riskWindows: RiskWindow[]
  motivationProgress: MotivationProgress
  cognitiveDistortionRounds: number
  casinoDeconstructorRounds: number
  logicTrainerRounds: number
}

export function useRecoveryView(): RecoveryView {
  const plan = useRecoveryStore((s) => s.plan)
  const reviews = useRecoveryStore((s) => s.reviews)
  const thoughts = useRecoveryStore((s) => s.thoughts)
  const urges = useRecoveryStore((s) => s.urges)
  return useMemo(() => {
    const date = today()
    const days = sobrietyDays(plan, date)
    const history = plan.practiceHistory ?? []
    return {
      plan,
      days,
      best: bestCleanPeriod(plan, date),
      resilience: cumulativeResilience(plan, date),
      saved: savedMoney(days, plan.dailySpend),
      patterns: urgePatterns(urges),
      highUrges: recentHighUrges(urges, date, 7),
      reviews,
      thoughts,
      thoughtsSorted: sortThoughtsDesc(thoughts),
      thoughtDates: thoughtDates(thoughts),
      copingCards: sortCopingCards(plan.copingCards ?? []),
      urges,
      progress: recoveryProgress(plan, urges, reviews, thoughts, date),
      recommendation: recoveryRecommendation(plan, urges, reviews, thoughts, date),
      practices: practiceTileSummaries(plan, urges, reviews, thoughts, date),
      pillars: supportPlanPillarsCount(plan),
      topDistortion: topThoughtDistortion(thoughts),
      motivationProgress: analyzeMotivationProgress(plan.motivationSessions ?? []),
      riskWindows: detectRiskWindows(
        {
          urges: urges.map((u) => ({ date: u.date, hour: u.hour ?? null, intensity: u.intensity })),
          lapses: [...plan.relapses, ...reviews.map((r) => r.date)],
        },
        date,
      ),
      cognitiveDistortionRounds: history.filter((event) => event.practiceKey === 'cognitiveDistortions').length,
      casinoDeconstructorRounds: history.filter((event) => event.practiceKey === 'casinoDeconstructor').length,
      logicTrainerRounds: history.filter((event) => event.practiceKey === 'logicTrainer').length,
    }
  }, [plan, reviews, thoughts, urges])
}

/** История отметок состояния до указанной даты, от новых к старым. */
export function reflectionsHistory<T extends { date: string }>(reflections: readonly T[], maxDate: string): T[] {
  return reflections
    .filter((entry) => entry.date <= maxDate)
    .sort((a, b) => b.date.localeCompare(a.date))
}
