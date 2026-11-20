/** Связи между целями, привычками и навыками для экрана «Путь». */

import { useMemo } from 'react'
import type { Goal } from '../db/types'
import { goalDaysLeft, goalDeadlineState, goalIsComplete, goalNextStep, goalProgress } from '../engine/goals'
import { tasksForGoal } from '../engine/tasks'
import { today } from '../engine/dates'
import { usePlanGoals, type GoalView } from './planView'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useSkillList, type SkillListRow } from './skillViews'
import { useTaskStore } from './tasks'

export interface DevelopmentLinks {
  active: GoalView[]
  paused: GoalView[]
  completed: GoalView[]
  goalHabits: Record<string, ReturnType<typeof useHabitStore.getState>['habits'][number] | null>
  goalSkills: Record<string, SkillListRow | null>
  habitGoals: Record<string, Goal[]>
  skillGoals: Record<string, Goal[]>
}

export interface DevelopmentRelationshipMaps<HabitRef extends { id: string }, SkillRef extends { skill: { id: string } }> {
  goalHabits: Record<string, HabitRef | null>
  goalSkills: Record<string, SkillRef | null>
  habitGoals: Record<string, Goal[]>
  skillGoals: Record<string, Goal[]>
}

/** Keeps every goal association; several goals may legitimately share a habit or skill. */
export function buildDevelopmentRelationshipMaps<
  HabitRef extends { id: string },
  SkillRef extends { skill: { id: string } },
>(goals: readonly Goal[], habits: readonly HabitRef[], skills: readonly SkillRef[]): DevelopmentRelationshipMaps<HabitRef, SkillRef> {
  const habitById = new Map(habits.map((habit) => [habit.id, habit]))
  const skillById = new Map(skills.map((row) => [row.skill.id, row]))
  const goalHabits: Record<string, HabitRef | null> = {}
  const goalSkills: Record<string, SkillRef | null> = {}
  const habitGoals: Record<string, Goal[]> = {}
  const skillGoals: Record<string, Goal[]> = {}

  for (const habit of habits) habitGoals[habit.id] = []
  for (const row of skills) skillGoals[row.skill.id] = []

  for (const goal of goals) {
    goalHabits[goal.id] = goal.habitId ? (habitById.get(goal.habitId) ?? null) : null
    goalSkills[goal.id] = goal.skillId ? (skillById.get(goal.skillId) ?? null) : null
    if (goal.habitId && habitGoals[goal.habitId]) habitGoals[goal.habitId].push(goal)
    if (goal.skillId && skillGoals[goal.skillId]) skillGoals[goal.skillId].push(goal)
  }

  return { goalHabits, goalSkills, habitGoals, skillGoals }
}

function pausedGoalView(goal: Goal, tasks: ReturnType<typeof useTaskStore.getState>['tasks'], date: string): GoalView {
  return {
    goal,
    progress: goalProgress(goal, tasks),
    next: goalNextStep(goal, tasks),
    deadline: goalDeadlineState(goal, date),
    daysLeft: goalDaysLeft(goal, date),
    tasks: tasksForGoal(tasks, goal.id),
    completed: goalIsComplete(goal, tasks),
  }
}

export function useDevelopmentLinks(): DevelopmentLinks {
  const planGoals = usePlanGoals()
  const goals = useGoalStore((state) => state.goals)
  const habits = useHabitStore((state) => state.habits)
  const skills = useSkillList()
  const tasks = useTaskStore((state) => state.tasks)

  return useMemo(() => {
    const date = today()
    const relationships = buildDevelopmentRelationshipMaps(goals, habits, skills)

    return {
      active: planGoals.goals,
      paused: goals.filter((goal) => goal.status === 'paused').map((goal) => pausedGoalView(goal, tasks, date)),
      completed: planGoals.completed,
      ...relationships,
    }
  }, [planGoals, goals, habits, skills, tasks])
}
