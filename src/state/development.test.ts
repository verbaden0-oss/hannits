import { describe, expect, it } from 'vitest'
import type { Goal } from '../db/types'
import { buildDevelopmentRelationshipMaps } from './development'

function goal(id: string, habitId: string | null, skillId: string | null): Goal {
  return {
    id,
    title: id,
    why: null,
    targetDate: null,
    status: 'active',
    milestones: [],
    habitId,
    skillId,
    createdAt: '2026-11-01',
  }
}

describe('development relationship maps', () => {
  it('keeps every goal linked to the same habit and skill', () => {
    const goals = [goal('g1', 'h1', 's1'), goal('g2', 'h1', 's1'), goal('g3', 'h2', null)]
    const habits = [{ id: 'h1' }, { id: 'h2' }]
    const skills = [{ skill: { id: 's1' } }]

    const maps = buildDevelopmentRelationshipMaps(goals, habits, skills)

    expect(maps.habitGoals.h1.map((item) => item.id)).toEqual(['g1', 'g2'])
    expect(maps.skillGoals.s1.map((item) => item.id)).toEqual(['g1', 'g2'])
    expect(maps.habitGoals.h2.map((item) => item.id)).toEqual(['g3'])
    expect(maps.goalHabits.g1).toBe(habits[0])
    expect(maps.goalSkills.g2).toBe(skills[0])
  })

  it('returns empty associations for entities without goals and missing linked entities', () => {
    const goals = [goal('orphan', 'missing-habit', 'missing-skill')]
    const maps = buildDevelopmentRelationshipMaps(goals, [{ id: 'unlinked-habit' }], [{ skill: { id: 'unlinked-skill' } }])

    expect(maps.goalHabits.orphan).toBeNull()
    expect(maps.goalSkills.orphan).toBeNull()
    expect(maps.habitGoals['unlinked-habit']).toEqual([])
    expect(maps.skillGoals['unlinked-skill']).toEqual([])
  })
})
