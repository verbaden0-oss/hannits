/** Цели «Плана»: Dexie + Zustand. Синхронизируются как обычные данные Stride. */

import { create } from 'zustand'
import { db } from '../db/schema'
import type { Goal, GoalMilestone } from '../db/types'
import { today } from '../engine/dates'

export interface GoalInput {
  title: string
  why?: string | null
  targetDate?: string | null
  habitId?: string | null
  skillId?: string | null
}

interface GoalState {
  loaded: boolean
  goals: Goal[]
  load(): Promise<void>
  add(input: GoalInput, milestones?: readonly string[]): Promise<string>
  update(id: string, patch: Partial<GoalInput>): Promise<void>
  remove(id: string): Promise<void>
  addMilestone(goalId: string, title: string): Promise<void>
  toggleMilestone(goalId: string, milestoneId: string): Promise<void>
  removeMilestone(goalId: string, milestoneId: string): Promise<void>
  setStatus(id: string, status: Goal['status']): Promise<void>
}

async function refresh(): Promise<Goal[]> {
  return db.goals.toArray()
}

export const useGoalStore = create<GoalState>()((set, get) => ({
  loaded: false,
  goals: [],

  async load() {
    set({ goals: await refresh(), loaded: true })
  },

  async add(input, milestones = []) {
    const goal: Goal = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      why: input.why?.trim() || null,
      targetDate: input.targetDate || null,
      status: 'active',
      milestones: milestones.map((title) => title.trim()).filter(Boolean)
        .map((title) => ({ id: crypto.randomUUID(), title, done: false })),
      habitId: input.habitId || null,
      skillId: input.skillId || null,
      createdAt: today(),
    }
    const goals = await db.transaction('rw', db.goals, async () => {
      await db.goals.add(goal)
      return refresh()
    })
    set({ goals })
    return goal.id
  },

  async update(id, patch) {
    const goal = get().goals.find((g) => g.id === id)
    if (!goal) return
    const next: Goal = {
      ...goal,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() || goal.title : goal.title,
      why: patch.why !== undefined ? patch.why?.trim() || null : goal.why,
      targetDate: patch.targetDate !== undefined ? patch.targetDate || null : goal.targetDate,
      habitId: patch.habitId !== undefined ? patch.habitId || null : goal.habitId,
      skillId: patch.skillId !== undefined ? patch.skillId || null : goal.skillId,
    }
    await db.goals.put(next)
    set({ goals: await refresh() })
  },

  async remove(id) {
    await db.goals.delete(id)
    set({ goals: await refresh() })
  },

  async addMilestone(goalId, title) {
    const goal = get().goals.find((g) => g.id === goalId)
    const text = title.trim()
    if (!goal || !text) return
    const milestone: GoalMilestone = { id: crypto.randomUUID(), title: text, done: false }
    await db.goals.put({ ...goal, milestones: [...goal.milestones, milestone] })
    set({ goals: await refresh() })
  },

  async toggleMilestone(goalId, milestoneId) {
    const goal = get().goals.find((g) => g.id === goalId)
    if (!goal) return
    const milestones = goal.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m))
    await db.goals.put({ ...goal, milestones })
    set({ goals: await refresh() })
  },

  async removeMilestone(goalId, milestoneId) {
    const goal = get().goals.find((g) => g.id === goalId)
    if (!goal) return
    await db.goals.put({ ...goal, milestones: goal.milestones.filter((m) => m.id !== milestoneId) })
    set({ goals: await refresh() })
  },

  async setStatus(id, status) {
    const goal = get().goals.find((g) => g.id === id)
    if (!goal) return
    await db.goals.put({ ...goal, status })
    set({ goals: await refresh() })
  },
}))
