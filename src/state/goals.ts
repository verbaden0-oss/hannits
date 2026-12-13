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

/** Правка свежей записи в одной транзакции: быстрые касания подряд не затирают друг друга. */
async function change(id: string, edit: (goal: Goal) => Goal): Promise<void> {
  await db.transaction('rw', db.goals, async () => {
    const goal = await db.goals.get(id)
    if (goal) await db.goals.put(edit(goal))
  })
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
    if (!get().goals.some((g) => g.id === id)) return
    await change(id, (goal) => ({
      ...goal,
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() || goal.title : goal.title,
      why: patch.why !== undefined ? patch.why?.trim() || null : goal.why,
      targetDate: patch.targetDate !== undefined ? patch.targetDate || null : goal.targetDate,
      habitId: patch.habitId !== undefined ? patch.habitId || null : goal.habitId,
      skillId: patch.skillId !== undefined ? patch.skillId || null : goal.skillId,
    }))
    set({ goals: await refresh() })
  },

  async remove(id) {
    await db.goals.delete(id)
    set({ goals: await refresh() })
  },

  async addMilestone(goalId, title) {
    const text = title.trim()
    if (!text || !get().goals.some((g) => g.id === goalId)) return
    const milestone: GoalMilestone = { id: crypto.randomUUID(), title: text, done: false }
    await change(goalId, (goal) => ({ ...goal, milestones: [...goal.milestones, milestone] }))
    set({ goals: await refresh() })
  },

  async toggleMilestone(goalId, milestoneId) {
    if (!get().goals.some((g) => g.id === goalId)) return
    await change(goalId, (goal) => ({
      ...goal,
      milestones: goal.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m)),
    }))
    set({ goals: await refresh() })
  },

  async removeMilestone(goalId, milestoneId) {
    if (!get().goals.some((g) => g.id === goalId)) return
    await change(goalId, (goal) => ({ ...goal, milestones: goal.milestones.filter((m) => m.id !== milestoneId) }))
    set({ goals: await refresh() })
  },

  async setStatus(id, status) {
    if (!get().goals.some((g) => g.id === id)) return
    await change(id, (goal) => ({ ...goal, status }))
    set({ goals: await refresh() })
  },
}))
