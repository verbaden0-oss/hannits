import type { Goal, Habit, Skill } from '../db/types'

export interface HabitGoalSeed {
  goalId: string
  goalTitle: string
  action: string
  source: 'milestone' | 'goal'
}

/** User-owned active goals only; keep the order already chosen by the app. */
export function activeCreatorGoals(goals: readonly Goal[]): Goal[] {
  return goals.filter((goal) => goal.status === 'active')
}

/** Offer the next unfinished user-written goal step as editable habit starting text. */
export function habitGoalSeeds(goals: readonly Goal[]): HabitGoalSeed[] {
  return activeCreatorGoals(goals).map((goal) => {
    const nextMilestone = goal.milestones.find((milestone) => !milestone.done)
    return {
      goalId: goal.id,
      goalTitle: goal.title,
      action: nextMilestone?.title ?? goal.title,
      source: nextMilestone ? 'milestone' : 'goal',
    }
  })
}

/** Seed a new goal from the user's primary active habit and first skill, without mutating either list. */
export function goalCreatorSeeds(
  habits: readonly Habit[],
  skills: readonly Skill[],
): { habit: Habit | null; skill: Skill | null } {
  const habit = habits
    .filter((item) => !item.archived)
    .sort((a, b) => (a.sortOrder ?? Number.POSITIVE_INFINITY) - (b.sortOrder ?? Number.POSITIVE_INFINITY))[0] ?? null

  return { habit, skill: skills[0] ?? null }
}
