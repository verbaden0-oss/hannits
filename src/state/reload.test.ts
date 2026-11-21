import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reloadSyncedStores } from './reload'

const loads = vi.hoisted(() => ({
  habits: vi.fn<() => Promise<void>>(),
  skills: vi.fn<() => Promise<void>>(),
  profile: vi.fn<() => Promise<void>>(),
  tasks: vi.fn<() => Promise<void>>(),
  goals: vi.fn<() => Promise<void>>(),
  coachMemory: vi.fn<() => Promise<void>>(),
}))

vi.mock('./habits', () => ({ useHabitStore: { getState: () => ({ load: loads.habits }) } }))
vi.mock('./skills', () => ({ useSkillStore: { getState: () => ({ load: loads.skills }) } }))
vi.mock('./profile', () => ({ useProfileStore: { getState: () => ({ load: loads.profile }) } }))
vi.mock('./tasks', () => ({ useTaskStore: { getState: () => ({ load: loads.tasks }) } }))
vi.mock('./goals', () => ({ useGoalStore: { getState: () => ({ load: loads.goals }) } }))
vi.mock('./coachMemory', () => ({ useCoachMemoryStore: { getState: () => ({ load: loads.coachMemory }) } }))

beforeEach(() => {
  for (const load of Object.values(loads)) load.mockReset().mockResolvedValue(undefined)
})

describe('reloadSyncedStores', () => {
  it('обновляет задачи и цели вместе с остальными данными после синхронизации или очистки', async () => {
    await reloadSyncedStores()
    for (const load of Object.values(loads)) expect(load).toHaveBeenCalledOnce()
  })

  it('ждёт завершения перечитывания целей и не скрывает ошибку', async () => {
    const error = new Error('cannot reload goals')
    loads.goals.mockRejectedValueOnce(error)
    await expect(reloadSyncedStores()).rejects.toBe(error)
    expect(loads.tasks).toHaveBeenCalledOnce()
  })
})
