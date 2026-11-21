/**
 * Device-only Coach Memory notebook & SmartBridge cooldown store (#114).
 * Stored exclusively in localStorage on this device (never synced to cloud).
 */

import { create } from 'zustand'
import { ru } from '../content/ru'
import { today } from '../engine/dates'
import type { AutoMemoryFact, CoachMemoryCategory, CoachMemoryItem } from '../engine/coach/chatContext'
import { readJSON, writeJSON } from './local'

const MEMORY_KEY = 'stride:coach-memory'
const MUTED_AUTO_KEY = 'stride:coach-memory-muted-auto'
const DISMISSED_KEY = 'stride:bridge-dismissed'
const APPLIED_KEY = 'stride:bridge-applied'
const HISTORY_KEY = 'stride:bridge-history'

export const MAX_COACH_MEMORY = 15
const MAX_AUTO_NOTES = 5
const MAX_CUSTOM_NOTES = 10
const DISMISS_TTL_MS = 7 * 86_400_000
const APPLIED_TTL_MS = 24 * 3_600_000

interface BridgeHistory {
  acceptedKinds: string[]
  dismissedKinds: string[]
}

interface CoachMemoryState {
  notes: CoachMemoryItem[]
  mutedAutoIds: string[]
  dismissed: Record<string, number>
  applied: Record<string, number>
  history: BridgeHistory
  syncAutoFacts(facts: readonly AutoMemoryFact[]): void
  addNote(category: CoachMemoryCategory, text: string, source: 'chat' | 'user'): string | null
  removeNote(id: string): void
  clearMemory(): void
  dismissBridge(id: string, actionKind: string, nowMs?: number): void
  markBridgeApplied(id: string, actionKind: string, nowMs?: number): void
  clearBridgeApplied(id: string): void
  activeDismissedIds(nowMs?: number): Set<string>
  activeAppliedIds(nowMs?: number): Set<string>
  resetAll(): void
}

function isNoteList(v: unknown): v is CoachMemoryItem[] {
  return (
    Array.isArray(v) &&
    v.every(
      (x) =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as Partial<CoachMemoryItem>).id === 'string' &&
        typeof (x as Partial<CoachMemoryItem>).text === 'string' &&
        typeof (x as Partial<CoachMemoryItem>).category === 'string',
    )
  )
}

function isStringList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string')
}

function isExpiryMap(v: unknown): v is Record<string, number> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.values(v).every((x) => typeof x === 'number')
}

function isHistory(v: unknown): v is BridgeHistory {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const h = v as Partial<BridgeHistory>
  return isStringList(h.acceptedKinds) && isStringList(h.dismissedKinds)
}

function formatAutoFact(fact: AutoMemoryFact): string {
  switch (fact.kind) {
    case 'habitActualHour':
      return ru.coachAi.bridge.autoFacts.habitActualHour(fact.habitTitle, fact.hour)
    case 'habitPair':
      return ru.coachAi.bridge.autoFacts.habitPair(fact.anchorTitle, fact.targetTitle, fact.ratePct)
    case 'bestWeekday':
      return ru.coachAi.bridge.autoFacts.bestWeekday(ru.weekdaysLong[fact.weekday - 1], fact.ratePct)
    case 'worstWeekday':
      return ru.coachAi.bridge.autoFacts.worstWeekday(ru.weekdaysLong[fact.weekday - 1], fact.ratePct)
    case 'highMiniHabit':
      return ru.coachAi.bridge.autoFacts.highMiniHabit(fact.habitTitle, fact.miniRate)
  }
}

function pruneExpired(map: Record<string, number>, nowMs: number): Record<string, number> {
  const next: Record<string, number> = {}
  for (const [k, exp] of Object.entries(map)) {
    if (exp > nowMs) next[k] = exp
  }
  return next
}

function pushUniqueHead(list: readonly string[], item: string, limit = 8): string[] {
  return [item, ...list.filter((x) => x !== item)].slice(0, limit)
}

export const useCoachMemoryStore = create<CoachMemoryState>()((set, get) => ({
  notes: readJSON<CoachMemoryItem[]>(MEMORY_KEY, isNoteList) ?? [],
  mutedAutoIds: readJSON<string[]>(MUTED_AUTO_KEY, isStringList) ?? [],
  dismissed: readJSON<Record<string, number>>(DISMISSED_KEY, isExpiryMap) ?? {},
  applied: readJSON<Record<string, number>>(APPLIED_KEY, isExpiryMap) ?? {},
  history: readJSON<BridgeHistory>(HISTORY_KEY, isHistory) ?? { acceptedKinds: [], dismissedKinds: [] },

  syncAutoFacts(facts) {
    const state = get()
    const muted = new Set(state.mutedAutoIds)
    const customNotes = state.notes.filter((n) => n.source !== 'auto')
    const date = today()
    const nextAuto: CoachMemoryItem[] = facts
      .filter((f) => !muted.has(f.id))
      .slice(0, MAX_AUTO_NOTES)
      .map((f) => ({
        id: f.id,
        category: f.category,
        text: formatAutoFact(f),
        source: 'auto',
        createdAt: date,
      }))

    const currentAuto = state.notes.filter((n) => n.source === 'auto')
    const same =
      currentAuto.length === nextAuto.length &&
      currentAuto.every((c, idx) => c.id === nextAuto[idx].id && c.text === nextAuto[idx].text)
    if (same) return

    const combined = [...customNotes.slice(0, MAX_CUSTOM_NOTES), ...nextAuto].slice(0, MAX_COACH_MEMORY)
    writeJSON(MEMORY_KEY, combined)
    set({ notes: combined })
  },

  addNote(category, text, source) {
    const clean = text.trim().replace(/\s+/g, ' ').slice(0, 90)
    if (clean.length < 3) return null
    const norm = clean.toLowerCase().replace(/\u0451/g, '\u0435')
    const state = get()
    if (state.notes.some((n) => n.text.toLowerCase().replace(/\u0451/g, '\u0435') === norm)) {
      return null
    }

    const id = `${source}:${crypto.randomUUID().slice(0, 8)}`
    const item: CoachMemoryItem = {
      id,
      category,
      text: clean,
      source,
      createdAt: today(),
    }
    const custom = [item, ...state.notes.filter((n) => n.source !== 'auto')].slice(0, MAX_CUSTOM_NOTES)
    const auto = state.notes.filter((n) => n.source === 'auto').slice(0, MAX_AUTO_NOTES)
    const next = [...custom, ...auto].slice(0, MAX_COACH_MEMORY)
    writeJSON(MEMORY_KEY, next)
    set({ notes: next })
    return id
  },

  removeNote(id) {
    const state = get()
    const target = state.notes.find((n) => n.id === id)
    const nextNotes = state.notes.filter((n) => n.id !== id)
    let nextMuted = state.mutedAutoIds
    if (target?.source === 'auto' && !nextMuted.includes(id)) {
      nextMuted = [...nextMuted, id].slice(-40)
      writeJSON(MUTED_AUTO_KEY, nextMuted)
    }
    writeJSON(MEMORY_KEY, nextNotes)
    set({ notes: nextNotes, mutedAutoIds: nextMuted })
  },

  clearMemory() {
    const autoIds = get().notes.filter((n) => n.source === 'auto').map((n) => n.id)
    const nextMuted = [...new Set([...get().mutedAutoIds, ...autoIds])].slice(-40)
    writeJSON(MEMORY_KEY, [])
    writeJSON(MUTED_AUTO_KEY, nextMuted)
    set({ notes: [], mutedAutoIds: nextMuted })
  },

  dismissBridge(id, actionKind, nowMs = Date.now()) {
    const nextDismissed = { ...pruneExpired(get().dismissed, nowMs), [id]: nowMs + DISMISS_TTL_MS }
    const h = get().history
    const nextHistory: BridgeHistory = {
      acceptedKinds: h.acceptedKinds,
      dismissedKinds: pushUniqueHead(h.dismissedKinds, actionKind),
    }
    writeJSON(DISMISSED_KEY, nextDismissed)
    writeJSON(HISTORY_KEY, nextHistory)
    set({ dismissed: nextDismissed, history: nextHistory })
  },

  markBridgeApplied(id, actionKind, nowMs = Date.now()) {
    const nextApplied = { ...pruneExpired(get().applied, nowMs), [id]: nowMs + APPLIED_TTL_MS }
    const h = get().history
    const nextHistory: BridgeHistory = {
      acceptedKinds: pushUniqueHead(h.acceptedKinds, actionKind),
      dismissedKinds: h.dismissedKinds,
    }
    writeJSON(APPLIED_KEY, nextApplied)
    writeJSON(HISTORY_KEY, nextHistory)
    set({ applied: nextApplied, history: nextHistory })
  },

  clearBridgeApplied(id) {
    const nextApplied = { ...get().applied }
    delete nextApplied[id]
    writeJSON(APPLIED_KEY, nextApplied)
    set({ applied: nextApplied })
  },

  activeDismissedIds(nowMs = Date.now()) {
    const active = new Set<string>()
    for (const [k, exp] of Object.entries(get().dismissed)) {
      if (exp > nowMs) active.add(k)
    }
    return active
  },

  activeAppliedIds(nowMs = Date.now()) {
    const active = new Set<string>()
    for (const [k, exp] of Object.entries(get().applied)) {
      if (exp > nowMs) active.add(k)
    }
    return active
  },

  resetAll() {
    writeJSON(MEMORY_KEY, null)
    writeJSON(MUTED_AUTO_KEY, null)
    writeJSON(DISMISSED_KEY, null)
    writeJSON(APPLIED_KEY, null)
    writeJSON(HISTORY_KEY, null)
    set({
      notes: [],
      mutedAutoIds: [],
      dismissed: {},
      applied: {},
      history: { acceptedKinds: [], dismissedKinds: [] },
    })
  },
}))
