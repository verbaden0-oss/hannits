import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/schema'
import type { Goal, Task } from '../db/types'
import { syncOnce, wipeLocal } from '../db/sync/run'
import type { RemoteRecord, Session, SyncApi } from '../db/sync/api'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { reloadSyncedStores } from './reload'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useCoachMemoryStore } from './coachMemory'

const session: Session = { token: 'test-only', userId: 'local-fixture', email: 'unused@example.test' }

const goal: Goal = {
  id: 'goal-from-sync',
  title: 'Подготовить проект',
  why: null,
  targetDate: null,
  status: 'active',
  milestones: [],
  habitId: null,
  skillId: null,
  createdAt: '2026-11-10',
}

const task: Task = {
  id: 'task-from-sync',
  title: 'Подготовить черновик',
  note: null,
  date: '2026-11-20',
  time: null,
  durationMin: null,
  priority: 2,
  status: 'open',
  completedAt: null,
  goalId: goal.id,
  habitId: null,
  skillId: null,
  practiceKey: null,
  repeat: 'none',
  seriesId: null,
  remind: false,
  sortOrder: 0,
  createdAt: '2026-11-10',
}

const remoteRows: RemoteRecord[] = [
  {
    id: 'fixture-goal',
    tbl: 'goals',
    rid: goal.id,
    data: goal,
    deleted: false,
    clientUpdatedAt: 1000,
    updated: '2026-11-20 10:00:00.001Z',
  },
  {
    id: 'fixture-task',
    tbl: 'tasks',
    rid: task.id,
    data: task,
    deleted: false,
    clientUpdatedAt: 1000,
    updated: '2026-11-20 10:00:00.002Z',
  },
]

const api: SyncApi = {
  login: async () => session,
  register: async () => session,
  refresh: async (current) => current,
  async pull(_current, since) {
    return remoteRows.filter((row) => !since || row.updated > since)
  },
  put: async () => true,
  putMany: async (_current, records) => records.map(() => true),
  deleteAccount: async () => undefined,
}

function resetStores(): void {
  useHabitStore.setState({ loaded: false, habits: [], checkins: [], streaks: {}, proposals: {} })
  useSkillStore.setState({ loaded: false, skills: [], sessions: [], cards: [], stageReady: {}, slowDown: {} })
  useProfileStore.setState({ loaded: false, reflections: [] })
  useTaskStore.setState({ loaded: false, tasks: [] })
  useGoalStore.setState({ loaded: false, goals: [] })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetStores()
})

afterEach(async () => {
  await db.delete()
})

describe('reloadSyncedStores с настоящими локальными хранилищами', () => {
  it('показывает связанные задачу и цель после sync, затем очищает экран после wipe', async () => {
    await syncOnce(db, api, session, () => 2000)
    await reloadSyncedStores()

    expect(useGoalStore.getState().goals).toMatchObject([{ id: goal.id, title: goal.title }])
    expect(useTaskStore.getState().tasks).toMatchObject([{ id: task.id, goalId: goal.id, status: 'open' }])

    await wipeLocal(db)
    await reloadSyncedStores()

    expect(useGoalStore.getState().goals).toEqual([])
    expect(useTaskStore.getState().tasks).toEqual([])
    expect(useGoalStore.getState().loaded).toBe(true)
    expect(useTaskStore.getState().loaded).toBe(true)
  })

  it('синхронизирует память ИИ и историю сообщений в обе стороны', async () => {
    const memoryNote = { id: 'chat:1', category: 'like' as const, text: 'Любит утро', source: 'chat' as const, createdAt: '2026-11-20', updatedAt: '2026-11-20' }
    const chatTurn = { id: 'u-1', role: 'user' as const, text: 'Привет!' }
    remoteRows.push(
      {
        id: 'fixture-memory-notes',
        tbl: 'coachMemory',
        rid: 'notes',
        data: { id: 'notes', data: [memoryNote] },
        deleted: false,
        clientUpdatedAt: 1000,
        updated: '2026-11-20 10:00:00.003Z',
      },
      {
        id: 'fixture-memory-chat',
        tbl: 'coachMemory',
        rid: 'chatTurns',
        data: { id: 'chatTurns', data: [chatTurn] },
        deleted: false,
        clientUpdatedAt: 1000,
        updated: '2026-11-20 10:00:00.004Z',
      },
    )

    await syncOnce(db, api, session, () => 2000)
    await reloadSyncedStores()

    expect(useCoachMemoryStore.getState().notes).toEqual([memoryNote])
    expect(useCoachMemoryStore.getState().chatTurns).toEqual([chatTurn])
  })
})
