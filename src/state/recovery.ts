/**
 * Восстановление — только на устройстве. Эти таблицы не входят в SYNCED_TABLES;
 * личные данные попадают только в отдельную ручную JSON-копию.
 */

import { create } from 'zustand'
import { db } from '../db/schema'
import type { CopingCard, LapseReview, PracticeKey, RecoveryPlan, RecoveryPracticeEvent, ThoughtRecord, UrgeEntry } from '../db/types'
import { today } from '../engine/dates'
import { clearUrges, loadUrgesFromDb, urgeLog } from './urges'

export const defaultRecoveryPlan: RecoveryPlan = {
  id: 'me',
  enabled: false,
  startedAt: null,
  relapses: [],
  dailySpend: null,
  currency: '₴',
  values: [],
  warningSigns: [],
  triggers: [],
  barriers: [],
  practiceHistory: [],
  copingCards: [],
}

const MAX_RECOVERY_PRACTICE_HISTORY = 200
const MAX_COPING_CARDS = 100

export type CopingCardInput = Omit<CopingCard, 'id' | 'createdAt' | 'updatedAt'>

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
  saveLapse(review: Omit<LapseReview, 'id' | 'createdAt'>): Promise<string>
  removeLapse(id: string): Promise<void>
  saveThought(record: Omit<ThoughtRecord, 'id' | 'createdAt'>): Promise<string>
  removeThought(id: string): Promise<void>
  addCopingCard(input: CopingCardInput): Promise<string>
  updateCopingCard(id: string, patch: Partial<CopingCardInput>): Promise<void>
  recordCopingCardUsage(id: string, helpful: boolean): Promise<void>
  removeCopingCard(id: string): Promise<void>
  clear(): Promise<void>
}

async function loadPlan(): Promise<RecoveryPlan> {
  const saved = await db.recoveryPlan.get('me')
  if (saved) {
    return {
      ...saved,
      practiceHistory: saved.practiceHistory ?? [],
      copingCards: saved.copingCards ?? [],
    }
  }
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
    const [plan, reviews, thoughts, dbUrges] = await Promise.all([
      loadPlan(),
      db.lapseReviews.toArray(),
      db.thoughtRecords.toArray(),
      loadUrgesFromDb(),
    ])
    const urges = dbUrges.length > 0 ? dbUrges : urgeLog()
    set({ plan, reviews, thoughts, urges, loaded: true })
  },

  refreshUrges() {
    set({ urges: urgeLog() })
    void loadUrgesFromDb()
      .then((dbUrges) => {
        if (dbUrges.length > 0) set({ urges: dbUrges })
      })
      .catch(() => {
        // Если БД ещё не готова, остаёмся на данных localStorage
      })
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
    return saved.id
  },

  async removeLapse(id) {
    const existing = get().reviews.find((r) => r.id === id)
    await db.lapseReviews.delete(id)
    const remainingReviews = get().reviews.filter((r) => r.id !== id)
    if (existing && !remainingReviews.some((r) => r.date === existing.date)) {
      const nextRelapses = get().plan.relapses.filter((d) => d !== existing.date)
      await get().update({ relapses: nextRelapses })
    }
    set({ reviews: remainingReviews })
  },

  async saveThought(record) {
    const saved: ThoughtRecord = { ...record, id: crypto.randomUUID(), createdAt: today() }
    await db.thoughtRecords.add(saved)
    set({ thoughts: [...get().thoughts, saved] })
    return saved.id
  },

  async removeThought(id) {
    await db.thoughtRecords.delete(id)
    set({ thoughts: get().thoughts.filter((t) => t.id !== id) })
  },

  async addCopingCard(input) {
    const nowDate = today()
    const card: CopingCard = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      trigger: input.trigger.trim(),
      thought: input.thought.trim(),
      action: input.action.trim(),
      color: input.color,
      icon: input.icon,
      source: input.source,
      createdAt: nowDate,
      updatedAt: nowDate,
    }
    let next: RecoveryPlan | undefined
    await db.transaction('rw', db.recoveryPlan, async () => {
      const current = (await db.recoveryPlan.get('me')) ?? get().plan
      const nextCards = [card, ...(current.copingCards ?? [])].slice(0, MAX_COPING_CARDS)
      next = { ...current, copingCards: nextCards, id: 'me' }
      await db.recoveryPlan.put(next)
    })
    if (!next) throw new Error('Coping card was not saved')
    set({ plan: next })
    return card.id
  },

  async updateCopingCard(id, patch) {
    const nowDate = today()
    let next: RecoveryPlan | undefined
    await db.transaction('rw', db.recoveryPlan, async () => {
      const current = (await db.recoveryPlan.get('me')) ?? get().plan
      const cards = (current.copingCards ?? []).map((card) =>
        card.id === id
          ? {
              ...card,
              ...(patch.title !== undefined ? { title: patch.title.trim() || card.title } : {}),
              ...(patch.trigger !== undefined ? { trigger: patch.trigger.trim() } : {}),
              ...(patch.thought !== undefined ? { thought: patch.thought.trim() } : {}),
              ...(patch.action !== undefined ? { action: patch.action.trim() } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
              ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
              ...(patch.source !== undefined ? { source: patch.source } : {}),
              updatedAt: nowDate,
            }
          : card,
      )
      next = { ...current, copingCards: cards, id: 'me' }
      await db.recoveryPlan.put(next)
    })
    if (next) set({ plan: next })
  },

  async recordCopingCardUsage(id, helpful) {
    const nowDate = today()
    let next: RecoveryPlan | undefined
    await db.transaction('rw', db.recoveryPlan, async () => {
      const current = (await db.recoveryPlan.get('me')) ?? get().plan
      const cards = (current.copingCards ?? []).map((card) =>
        card.id === id
          ? {
              ...card,
              timesUsed: (card.timesUsed ?? 0) + 1,
              helpfulCount: (card.helpfulCount ?? 0) + (helpful ? 1 : 0),
              lastUsedAt: nowDate,
            }
          : card,
      )
      next = { ...current, copingCards: cards, id: 'me' }
      await db.recoveryPlan.put(next)
    })
    if (next) set({ plan: next })
  },

  async removeCopingCard(id) {
    let next: RecoveryPlan | undefined
    await db.transaction('rw', db.recoveryPlan, async () => {
      const current = (await db.recoveryPlan.get('me')) ?? get().plan
      const cards = (current.copingCards ?? []).filter((card) => card.id !== id)
      next = { ...current, copingCards: cards, id: 'me' }
      await db.recoveryPlan.put(next)
    })
    if (next) set({ plan: next })
  },

  async clear() {
    await db.transaction('rw', [db.recoveryPlan, db.lapseReviews, db.thoughtRecords, db.urgesLog], async () => {
      await Promise.all([db.recoveryPlan.clear(), db.lapseReviews.clear(), db.thoughtRecords.clear(), db.urgesLog.clear()])
    })
    clearUrges()
    set({ plan: defaultRecoveryPlan, reviews: [], thoughts: [], urges: [] })
  },
}))
