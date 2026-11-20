/**
 * Восстановление — только на устройстве. Эти таблицы не входят в SYNCED_TABLES;
 * личные данные попадают только в отдельную ручную JSON-копию.
 */

import { create } from 'zustand'
import { db } from '../db/schema'
import type { LapseReview, PracticeKey, RecoveryPlan, RecoveryPracticeEvent, ThoughtRecord, UrgeEntry } from '../db/types'
import { today } from '../engine/dates'
import { clearUrges, urgeLog } from './urges'

export const defaultRecoveryPlan: RecoveryPlan = {
  id: 'me',
  enabled: false,
  startedAt: null,
  relapses: [],
  dailySpend: null,
  currency: '₽',
  values: [],
  warningSigns: [],
  triggers: [],
  barriers: [],
  practiceHistory: [],
}

const MAX_RECOVERY_PRACTICE_HISTORY = 200

interface RecoveryState {
  loaded: boolean
  plan: RecoveryPlan
  reviews: LapseReview[]
  thoughts: ThoughtRecord[]
  urges: UrgeEntry[]
  load(): Promise<void>
  /** Перечитать журнал тяги после записи из практики. */
  refreshUrges(): void
  update(patch: Partial<Omit<RecoveryPlan, 'id'>>): Promise<void>
  /** Записать завершение практики, которое не создаёт отдельную запись (например, HALT). */
  completePractice(practiceKey: PracticeKey): Promise<void>
  setEnabled(enabled: boolean): Promise<void>
  addRelapse(date: string): Promise<void>
  saveLapse(review: Omit<LapseReview, 'id' | 'createdAt'>): Promise<void>
  saveThought(record: Omit<ThoughtRecord, 'id' | 'createdAt'>): Promise<void>
  clear(): Promise<void>
}

async function loadPlan(): Promise<RecoveryPlan> {
  const saved = await db.recoveryPlan.get('me')
  if (saved) return { ...saved, practiceHistory: saved.practiceHistory ?? [] }
  await db.recoveryPlan.add(defaultRecoveryPlan)
  return defaultRecoveryPlan
}

export const useRecoveryStore = create<RecoveryState>()((set, get) => ({
  loaded: false,
  plan: defaultRecoveryPlan,
  reviews: [],
  thoughts: [],
  urges: [],

  async load() {
    const [plan, reviews, thoughts] = await Promise.all([
      loadPlan(),
      db.lapseReviews.toArray(),
      db.thoughtRecords.toArray(),
    ])
    set({ plan, reviews, thoughts, urges: urgeLog(), loaded: true })
  },

  refreshUrges() {
    set({ urges: urgeLog() })
  },

  async update(patch) {
    const next: RecoveryPlan = { ...get().plan, ...patch, id: 'me' }
    await db.recoveryPlan.put(next)
    set({ plan: next })
  },

  async completePractice(practiceKey) {
    const event: RecoveryPracticeEvent = {
      id: crypto.randomUUID(),
      practiceKey,
      date: today(),
      completedAt: new Date().toISOString(),
    }
    let next: RecoveryPlan | undefined
    await db.transaction('rw', db.recoveryPlan, async () => {
      const current = (await db.recoveryPlan.get('me')) ?? get().plan
      next = {
        ...current,
        practiceHistory: [...(current.practiceHistory ?? []), event].slice(-MAX_RECOVERY_PRACTICE_HISTORY),
        id: 'me',
      }
      await db.recoveryPlan.put(next)
    })
    if (!next) throw new Error('Recovery practice was not saved')
    set({ plan: next })
  },

  async setEnabled(enabled) {
    await get().update({ enabled, startedAt: enabled && !get().plan.startedAt ? today() : get().plan.startedAt })
  },

  async addRelapse(date) {
    const relapses = [...new Set([...get().plan.relapses, date])].sort()
    await get().update({ relapses })
  },

  async saveLapse(review) {
    const saved: LapseReview = { ...review, id: crypto.randomUUID(), createdAt: today() }
    await db.lapseReviews.add(saved)
    await get().addRelapse(review.date)
    set({ reviews: [...get().reviews, saved] })
  },

  async saveThought(record) {
    const saved: ThoughtRecord = { ...record, id: crypto.randomUUID(), createdAt: today() }
    await db.thoughtRecords.add(saved)
    set({ thoughts: [...get().thoughts, saved] })
  },

  async clear() {
    await db.transaction('rw', [db.recoveryPlan, db.lapseReviews, db.thoughtRecords], async () => {
      await Promise.all([db.recoveryPlan.clear(), db.lapseReviews.clear(), db.thoughtRecords.clear()])
    })
    clearUrges()
    set({ plan: defaultRecoveryPlan, reviews: [], thoughts: [], urges: [] })
  },
}))
