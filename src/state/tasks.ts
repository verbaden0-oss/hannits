/** Задачи «Плана»: Dexie + Zustand. Задачи синхронизируются как обычные данные Stride. */

import { create } from 'zustand'
import { db } from '../db/schema'
import type { PracticeKey, Task, TaskRepeat } from '../db/types'
import { today } from '../engine/dates'
import { completeTask, nextOccurrence, rescheduleTask } from '../engine/tasks'
import { useRecoveryStore } from './recovery'

export interface TaskInput {
  title: string
  note?: string | null
  /** undefined — сегодня; null — «когда-нибудь». */
  date?: string | null
  time?: string | null
  durationMin?: number | null
  priority?: 1 | 2 | 3
  goalId?: string | null
  habitId?: string | null
  skillId?: string | null
  practiceKey?: PracticeKey | null
  repeat?: TaskRepeat
  remind?: boolean
  remindConfigured?: boolean
}

interface TaskState {
  loaded: boolean
  tasks: Task[]
  load(): Promise<void>
  add(input: TaskInput): Promise<string>
  update(id: string, patch: Partial<TaskInput>): Promise<void>
  toggle(id: string): Promise<void>
  remove(id: string): Promise<void>
  reschedule(id: string, date: string): Promise<void>
  rescheduleGuiltFree(id: string, date: string): Promise<void>
  rescheduleMany(ids: readonly string[], date: string): Promise<Task[]>
  restoreSnapshots(tasks: readonly Task[]): Promise<void>
  putSnapshot(task: Task): Promise<void>
  reorder(ids: readonly string[]): Promise<void>
}

async function refresh(): Promise<Task[]> {
  return db.tasks.toArray()
}

function upsertTask(tasks: readonly Task[], saved: Task): Task[] {
  let found = false
  const next = tasks.map((t) => {
    if (t.id !== saved.id) return t
    found = true
    return saved
  })
  return found ? next : [...next, saved]
}

function nextSortOrder(tasks: readonly Task[], date: string | null): number {
  const same = tasks.filter((t) => t.date === date)
  return same.reduce((max, t) => Math.max(max, t.sortOrder), -1) + 1
}

/** Задачи, которые прямо сейчас отмечаются: двойное касание не должно создать два повтора. */
const toggling = new Set<string>()

async function toggleOnce(id: string, job: () => Promise<void>): Promise<void> {
  if (toggling.has(id)) return
  toggling.add(id)
  try {
    await job()
  } finally {
    toggling.delete(id)
  }
}

export const useTaskStore = create<TaskState>()((set, get) => ({
  loaded: false,
  tasks: [],

  async load() {
    set({ tasks: await refresh(), loaded: true })
  },

  async add(input) {
    const date = input.date === undefined ? today() : input.date
    const task: Task = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      note: input.note?.trim() || null,
      date,
      time: input.time || null,
      durationMin: input.durationMin ?? null,
      priority: input.priority ?? 2,
      status: 'open',
      completedAt: null,
      goalId: input.goalId || null,
      habitId: input.habitId || null,
      skillId: input.skillId || null,
      practiceKey: input.practiceKey ?? null,
      repeat: input.repeat ?? 'none',
      seriesId: null,
      remind: input.remind ?? Boolean(input.time),
      remindConfigured: input.remindConfigured ?? true,
      sortOrder: nextSortOrder(get().tasks, date),
      createdAt: today(),
    }
    await db.tasks.add(task)
    const saved = (await db.tasks.get(task.id)) ?? task
    set({ tasks: upsertTask(get().tasks, saved) })
    return task.id
  },

  async update(id, patch) {
    const shown = get().tasks.find((t) => t.id === id)
    if (!shown) return
    // Чтение и запись — одной транзакцией: две правки подряд не затирают друг друга.
    const saved = await db.transaction('rw', db.tasks, async () => {
      const task = (await db.tasks.get(id)) ?? shown
      const isPostponed = patch.date !== undefined && task.date !== null && patch.date !== null && patch.date > task.date && task.status === 'open'
      const postponedCount = isPostponed ? (task.postponedCount ?? 0) + 1 : (task.postponedCount)
      const reminderConfigured = patch.remindConfigured ?? (patch.remind !== undefined ? true : task.remindConfigured)
      const remind = patch.remind ?? (patch.time && task.remindConfigured !== true ? true : task.remind)
      const next: Task = {
        ...task,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() || task.title : task.title,
        note: patch.note !== undefined ? patch.note?.trim() || null : task.note,
        time: patch.time !== undefined ? patch.time || null : task.time,
        goalId: patch.goalId !== undefined ? patch.goalId || null : task.goalId,
        habitId: patch.habitId !== undefined ? patch.habitId || null : task.habitId,
        skillId: patch.skillId !== undefined ? patch.skillId || null : task.skillId,
        practiceKey: patch.practiceKey !== undefined ? patch.practiceKey ?? null : task.practiceKey,
        remind,
        ...(reminderConfigured !== undefined ? { remindConfigured: reminderConfigured } : {}),
        ...(postponedCount !== undefined ? { postponedCount } : {}),
      }
      await db.tasks.put(next)
      return (await db.tasks.get(id)) ?? next
    })
    set({ tasks: upsertTask(get().tasks, saved) })
  },

  toggle: (id) => toggleOnce(id, async () => {
    const task = get().tasks.find((t) => t.id === id)
    if (!task) return

    if (task.status !== 'open') {
      const reopened: Task = { ...task, status: 'open', completedAt: null }
      await db.tasks.put(reopened)
      const saved = (await db.tasks.get(id)) ?? reopened
      set({ tasks: upsertTask(get().tasks, saved) })
      return
    }

    const done = completeTask(task, new Date().toISOString())
    await db.tasks.put(done)
    const savedDone = (await db.tasks.get(id)) ?? done
    // Каждый шаг ложится на свежее состояние: пока шла запись, могли закрыть другую задачу.
    set({ tasks: upsertTask(get().tasks, savedDone) })

    const nextDate = nextOccurrence(task, task.date ?? today())
    if (nextDate !== null) {
      const seriesId = task.seriesId ?? task.id
      const exists = get().tasks.some((t) => t.seriesId === seriesId && t.date === nextDate && t.status === 'open')
      if (!exists) {
        const next: Task = {
          ...task,
          id: crypto.randomUUID(),
          date: nextDate,
          status: 'open',
          completedAt: null,
          seriesId,
          sortOrder: nextSortOrder(get().tasks, nextDate),
          createdAt: today(),
        }
        await db.tasks.add(next)
        const savedNext = (await db.tasks.get(next.id)) ?? next
        set({ tasks: upsertTask(get().tasks, savedNext) })
      }
    }
    if (task.practiceKey) {
      const recovery = useRecoveryStore.getState()
      const todayDate = today()
      const alreadyDoneToday = (recovery.plan.practiceHistory ?? []).some(
        (entry) => entry.practiceKey === task.practiceKey && entry.date === todayDate,
      )
      if (!alreadyDoneToday) {
        await recovery.completePractice(task.practiceKey)
      }
    }
  }),

  async remove(id) {
    await db.tasks.delete(id)
    set({ tasks: get().tasks.filter((t) => t.id !== id) })
  },

  async reschedule(id, date) {
    const task = get().tasks.find((t) => t.id === id)
    if (!task) return
    const next = rescheduleTask(task, date)
    await db.tasks.put(next)
    const saved = (await db.tasks.get(id)) ?? next
    set({ tasks: upsertTask(get().tasks, saved) })
  },

  async rescheduleGuiltFree(id, date) {
    const task = get().tasks.find((t) => t.id === id)
    if (!task) return
    const next = { ...task, date }
    await db.tasks.put(next)
    const saved = (await db.tasks.get(id)) ?? next
    set({ tasks: upsertTask(get().tasks, saved) })
  },

  async rescheduleMany(ids, date) {
    const snapshots: Task[] = []
    await db.transaction('rw', db.tasks, async () => {
      for (const id of new Set(ids)) {
        const task = await db.tasks.get(id)
        if (!task || task.status !== 'open' || task.date === null || task.date === date) continue
        snapshots.push(task)
        await db.tasks.put(rescheduleTask(task, date))
      }
    })
    set({ tasks: await refresh() })
    return snapshots
  },

  async restoreSnapshots(tasks) {
    await db.transaction('rw', db.tasks, async () => {
      for (const task of tasks) await db.tasks.put(task)
    })
    set({ tasks: await refresh() })
  },

  async putSnapshot(task) {
    await db.tasks.put(task)
    const saved = (await db.tasks.get(task.id)) ?? task
    set({ tasks: upsertTask(get().tasks, saved) })
  },

  async reorder(ids) {
    await db.transaction('rw', db.tasks, async () => {
      for (let i = 0; i < ids.length; i++) {
        const task = await db.tasks.get(ids[i])
        if (task) await db.tasks.put({ ...task, sortOrder: i })
      }
    })
    set({ tasks: await refresh() })
  },
}))
