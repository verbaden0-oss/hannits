import { describe, expect, it } from 'vitest'
import type { Goal, Habit, Skill } from '../db/types'
import { activeCreatorGoals, goalCreatorSeeds, habitGoalSeeds } from './creatorSuggestions'

function goal(id: string, status: Goal['status']): Goal {
  return {
    id,
    title: id,
    why: null,
    targetDate: null,
    status,
    milestones: [],
    habitId: null,
    skillId: null,
    createdAt: '2026-11-21',
  }
}

function habit(id: string, archived: boolean, sortOrder: number | null): Habit {
  return {
    id,
    catalogId: null,
    title: id,
    mini: 'Короткое действие',
    full: 'Полное действие',
    anchor: null,
    days: [],
    time: null,
    color: 'blue',
    icon: 'circle',
    level: 0,
    progression: [],
    identity: null,
    place: null,
    fallback: null,
    allowance: null,
    contractSigned: null,
    createdAt: '2026-11-21',
    levelChangedAt: null,
    sortOrder,
    archived,
  }
}

function skill(id: string): Skill {
  return {
    id,
    kind: 'skill',
    title: id,
    goal: '',
    startLevel: 1,
    minutesPerSession: 15,
    days: [],
    stageWeeks: 3,
    stages: [],
    currentStage: 0,
    stageStartedAt: null,
    xp: 0,
    createdAt: '2026-11-21',
  }
}

describe('creator suggestions', () => {
  it('keeps only active goals and preserves their existing order', () => {
    const goals = [goal('active-first', 'active'), goal('paused', 'paused'), goal('done', 'done'), goal('active-second', 'active')]

    expect(activeCreatorGoals(goals).map((item) => item.id)).toEqual(['active-first', 'active-second'])
  })

  it('uses the next unfinished milestone as an editable habit starting point', () => {
    const goalWithSteps = {
      ...goal('active-goal', 'active'),
      milestones: [
        { id: 'done', title: 'Уже выполнен', done: true },
        { id: 'next', title: 'Следующий шаг', done: false },
      ],
    }

    expect(habitGoalSeeds([goalWithSteps, goal('paused-goal', 'paused')])).toEqual([
      { goalId: 'active-goal', goalTitle: 'active-goal', action: 'Следующий шаг', source: 'milestone' },
    ])
  })

  it('falls back to the active goal title when all milestones are complete', () => {
    const completeGoal = {
      ...goal('active-goal', 'active'),
      milestones: [{ id: 'done', title: 'Завершённый шаг', done: true }],
    }

    expect(habitGoalSeeds([completeGoal])).toEqual([
      { goalId: 'active-goal', goalTitle: 'active-goal', action: 'active-goal', source: 'goal' },
    ])
  })

  it('uses the first non-archived habit by user sort order and the first skill', () => {
    const habits = [habit('later', false, 2), habit('archived', true, 0), habit('primary', false, 1)]
    const skills = [skill('first-skill'), skill('second-skill')]

    expect(goalCreatorSeeds(habits, skills)).toEqual({ habit: habits[2], skill: skills[0] })
    expect(habits.map((item) => item.id)).toEqual(['later', 'archived', 'primary'])
  })

  it('returns empty seeds when the user has no active activities', () => {
    expect(goalCreatorSeeds([habit('archived', true, 0)], [])).toEqual({ habit: null, skill: null })
  })
})
