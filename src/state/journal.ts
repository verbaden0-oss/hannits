/**
 * Личный дневник. Записи живут на сервере аккаунта, на устройстве — кэш последних,
 * чтобы экран открывался сразу и без сети. Кэш привязан к аккаунту: чужие записи не показываем.
 */

import { useEffect } from 'react'
import { create } from 'zustand'
import {
  deleteJournalEntry,
  fetchJournal,
  parseJournalEntries,
  saveJournalEntry,
  type JournalEntry,
  type JournalSaveInput,
} from '../db/journal'
import { journalDayContext } from '../engine/journal'
import { today } from '../engine/dates'
import { useGoalStore } from './goals'
import { readJSON, writeJSON } from './local'
import { useSyncStore } from './sync'
import { useTaskStore } from './tasks'

const CACHE_KEY = 'stride:journal-cache'
const CACHE_LIMIT = 50
const NO_ENTRIES: JournalEntry[] = []

export type { JournalEntry, JournalScore } from '../db/journal'
export type JournalDraft = Omit<JournalSaveInput, 'context'>
/** synced — запись уже в Obsidian; saved — на сервере, в Obsidian попадёт позже. */
export type JournalSaveOutcome = 'synced' | 'saved' | 'signed-out' | 'failed'
export type JournalRemoveOutcome = 'removed' | 'failed'

interface JournalCache {
  userId: string
  entries: unknown[]
}

interface JournalState {
  /** Чьи записи сейчас в памяти. */
  userId: string | null
  entries: JournalEntry[]
  loading: boolean
  failed: boolean
  load(): Promise<void>
  save(draft: JournalDraft): Promise<JournalSaveOutcome>
  remove(id: string): Promise<JournalRemoveOutcome>
}

function isCache(value: unknown): value is JournalCache {
  if (typeof value !== 'object' || value === null) return false
  const cache = value as Record<string, unknown>
  return typeof cache.userId === 'string' && Array.isArray(cache.entries)
}

function cachedEntries(userId: string): JournalEntry[] {
  const cache = readJSON(CACHE_KEY, isCache)
  return cache?.userId === userId ? parseJournalEntries(cache.entries) : []
}

/** Растёт при каждой своей правке: ответ на запрос, отправленный до неё, уже устарел. */
let revision = 0

export const useJournalStore = create<JournalState>()((set, get) => {
  const commit = (userId: string, entries: JournalEntry[]) => {
    set({ userId, entries })
    writeJSON(CACHE_KEY, { userId, entries: entries.slice(0, CACHE_LIMIT) })
  }
  const isCurrent = (userId: string) => useSyncStore.getState().session?.userId === userId

  return {
    userId: null,
    entries: [],
    loading: false,
    failed: false,

    async load() {
      const session = useSyncStore.getState().session
      if (!session) {
        set({ userId: null, entries: [], loading: false, failed: false })
        return
      }
      const { userId, token } = session
      if (get().userId !== userId) set({ userId, entries: cachedEntries(userId) })
      set({ loading: true, failed: false })
      const started = revision
      try {
        const entries = await fetchJournal(token)
        if (!isCurrent(userId)) return
        if (started !== revision) return get().load()
        commit(userId, entries)
        set({ loading: false })
      } catch {
        // Без сети остаются записи из кэша; экран предложит повторить.
        if (isCurrent(userId)) set({ loading: false, failed: true })
      }
    },

    async save(draft) {
      const session = useSyncStore.getState().session
      if (!session) return 'signed-out'
      const context = journalDayContext(useGoalStore.getState().goals, useTaskStore.getState().tasks, today())
      try {
        const result = await saveJournalEntry(session.token, { ...draft, context })
        if (!result) return 'failed'
        if (isCurrent(session.userId)) {
          revision++
          const previous = get().userId === session.userId ? get().entries : cachedEntries(session.userId)
          commit(session.userId, [result.entry, ...previous.filter((entry) => entry.id !== result.entry.id)])
        }
        return result.synced ? 'synced' : 'saved'
      } catch {
        return 'failed'
      }
    },

    async remove(id) {
      const session = useSyncStore.getState().session
      if (!session) return 'failed'
      try {
        await deleteJournalEntry(session.token, id)
        if (isCurrent(session.userId)) {
          revision++
          commit(session.userId, get().entries.filter((entry) => entry.id !== id))
        }
        return 'removed'
      } catch {
        return 'failed'
      }
    },
  }
})

export interface JournalView {
  entries: JournalEntry[]
  loading: boolean
  failed: boolean
}

/** Записи текущего аккаунта; обновляются при открытии экрана и смене аккаунта. */
export function useJournal(): JournalView {
  const sessionUser = useSyncStore((s) => s.session?.userId ?? null)
  const owner = useJournalStore((s) => s.userId)
  const entries = useJournalStore((s) => s.entries)
  const loading = useJournalStore((s) => s.loading)
  const failed = useJournalStore((s) => s.failed)

  useEffect(() => {
    void useJournalStore.getState().load()
  }, [sessionUser])

  const ready = owner === sessionUser
  return { entries: ready ? entries : NO_ENTRIES, loading: loading || !ready, failed: ready && failed }
}
