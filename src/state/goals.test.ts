import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/schema'
import { useGoalStore } from './goals'

beforeEach(async () => {
  await db.delete()
  await db.open()
  useGoalStore.setState({ loaded: true, goals: [] })
})

afterEach(() => vi.restoreAllMocks())

describe('goal creation with milestones', () => {
  it('persists the goal and all initial steps as one record', async () => {
    const id = await useGoalStore.getState().add({ title: ' Read more ' }, ['First book', ' ', ' Make time '])
    const goal = await db.goals.get(id)
    expect(goal?.title).toBe('Read more')
    expect(goal?.milestones.map((item) => item.title)).toEqual(['First book', 'Make time'])
    expect(goal?.milestones.every((item) => !item.done)).toBe(true)
    expect(new Set(goal?.milestones.map((item) => item.id)).size).toBe(2)
    expect(useGoalStore.getState().goals[0]).toEqual(goal)
  })

  it('leaves neither a partial goal nor optimistic state on write failure', async () => {
    vi.spyOn(db.goals, 'add').mockRejectedValueOnce(new Error('Storage full'))
    await expect(useGoalStore.getState().add({ title: 'Draft' }, ['First step'])).rejects.toThrow('Storage full')
    expect(await db.goals.count()).toBe(0)
    expect(useGoalStore.getState().goals).toEqual([])
    await useGoalStore.getState().add({ title: 'Draft' }, ['First step'])
    expect(await db.goals.count()).toBe(1)
  })

  it('keeps existing one-argument callers compatible', async () => {
    const id = await useGoalStore.getState().add({ title: 'Independent goal' })
    expect((await db.goals.get(id))?.milestones).toEqual([])
  })

  it('rolls back the write if refreshing the saved record fails', async () => {
    vi.spyOn(db.goals, 'toArray').mockRejectedValueOnce(new Error('Read failed'))
    await expect(useGoalStore.getState().add({ title: 'Atomic goal' }, ['Step'])).rejects.toThrow('Read failed')
    expect(await db.goals.count()).toBe(0)
    expect(useGoalStore.getState().goals).toEqual([])
  })
})
