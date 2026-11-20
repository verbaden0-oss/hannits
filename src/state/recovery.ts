/**
 * Восстановление — только на устройстве. Эти таблицы не входят в SYNCED_TABLES,
 * поэтому recovery-данные не уходят на сервер и не попадают в общий бэкап.
 */

import { create } from 'zustand'
import { db } from '../db/schema'
import type { LapseReview, RecoveryPlan, SupportContact, ThoughtRecord, UrgeEntry } from '../db/types'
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
  supportContacts: [],
  emergencyNumber: '112',
}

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
  setEnabled(enabled: boolean): Promise<void>
  addContact(contact: Omit<SupportContact, 'id'>): Promise<void>
  removeContact(id: string): Promise<void>
  addRelapse(date: string): Promise<void>
  saveLapse(review: Omit<LapseReview, 'id' | 'createdAt'>): Promise<void>
  saveThought(record: Omit<ThoughtRecord, 'id' | 'createdAt'>): Promise<void>
  clear(): Promise<void>
}

async function loadPlan(): Promise<RecoveryPlan> {
  const saved = await db.recoveryPlan.get('me')
  if (saved) return saved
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

  async setEnabled(enabled) {
    await get().update({ enabled, startedAt: enabled && !get().plan.startedAt ? today() : get().plan.startedAt })
  },

  async addContact(contact) {
    const name = contact.name.trim()
    const phone = contact.phone.trim()
    if (!name || !phone) return
    const next: SupportContact = { id: crypto.randomUUID(), name, phone, role: contact.role }
    await get().update({ supportContacts: [...get().plan.supportContacts, next] })
  },

  async removeContact(id) {
    await get().update({ supportContacts: get().plan.supportContacts.filter((c) => c.id !== id) })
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
