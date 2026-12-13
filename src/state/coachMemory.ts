/**
 * Device-only Coach Memory notebook & SmartBridge cooldown store (#114).
 * Stored exclusively in localStorage on this device (never synced to cloud).
 */

import { create } from 'zustand'
import { db, type CoachSource } from '../db/schema'
import { ru } from '../content/ru'
import { today } from '../engine/dates'
import type { AiBridgeProposal } from '../engine/coach/bridges'
import type {
  AutoMemoryFact,
  CoachMemoryAction,
  CoachMemoryCategory,
  CoachMemoryItem,
  CoachMemoryUpdate,
} from '../engine/coach/chatContext'
import { outboxKey } from '../db/changeTracking'
import { readJSON, writeJSON } from './local'

const MEMORY_KEY = 'stride:coach-memory'
const MUTED_AUTO_KEY = 'stride:coach-memory-muted-auto'
const DISMISSED_KEY = 'stride:bridge-dismissed'
const APPLIED_KEY = 'stride:bridge-applied'
const HISTORY_KEY = 'stride:bridge-history'
const CHAT_HISTORY_KEY = 'stride:coach-chat-history'

export const MAX_COACH_MEMORY = 60
const MAX_AUTO_NOTES = 10
const MAX_CUSTOM_NOTES = 50
const MAX_STORED_CHAT_TURNS = 24
const DISMISS_TTL_MS = 7 * 86_400_000
const APPLIED_TTL_MS = 24 * 3_600_000

export interface StoredChatTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** Реплика без личных записей и источников. */
  basicChat?: boolean
  sources?: CoachSource[]
  proposals?: AiBridgeProposal[]
  widgets?: unknown[]
  savedNotes?: Array<{ id: string; text: string }>
}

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
  chatTurns: StoredChatTurn[]
  load(): Promise<void>
  syncAutoFacts(facts: readonly AutoMemoryFact[]): void
  addNote(
    category: CoachMemoryCategory,
    text: string,
    source: 'chat' | 'user',
    opts?: { reasoning?: string; contradictsId?: string },
  ): string | null
  applyMemoryUpdates(
    updates: readonly CoachMemoryUpdate[],
  ): Array<{ id: string; text: string; op: CoachMemoryAction }>
  removeNote(id: string): void
  clearMemory(): void
  setChatTurns(next: StoredChatTurn[] | ((prev: StoredChatTurn[]) => StoredChatTurn[])): void
  clearChatHistory(): void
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

function isChatTurnList(v: unknown): v is StoredChatTurn[] {
  return (
    Array.isArray(v) &&
    v.every(
      (x) =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as Partial<StoredChatTurn>).id === 'string' &&
        ((x as Partial<StoredChatTurn>).role === 'user' || (x as Partial<StoredChatTurn>).role === 'assistant') &&
        typeof (x as Partial<StoredChatTurn>).text === 'string',
    )
  )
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
    case 'psychDistortion': {
      const distName = ru.coachAi.distortions[fact.distortionId].name
      return ru.coachAi.bridge.autoFacts.psychDistortion(distName, fact.count)
    }
    case 'psychContradiction':
      return ru.coachAi.bridge.autoFacts.psychContradiction[fact.contradictionKind]
    case 'psychReframeBoost':
      return ru.coachAi.bridge.autoFacts.psychReframeBoost
    case 'psychTactic':
      return ru.coachAi.bridge.autoFacts.psychTactic[fact.tacticKind]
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

function persistCoachRecord(id: string, data: unknown): void {
  try {
    db.coachMemory.put({ id, data }).catch(() => undefined)
  } catch {
    // ignore
  }
}

export const useCoachMemoryStore = create<CoachMemoryState>()((set, get) => ({
  notes: readJSON<CoachMemoryItem[]>(MEMORY_KEY, isNoteList) ?? [],
  mutedAutoIds: readJSON<string[]>(MUTED_AUTO_KEY, isStringList) ?? [],
  dismissed: readJSON<Record<string, number>>(DISMISSED_KEY, isExpiryMap) ?? {},
  applied: readJSON<Record<string, number>>(APPLIED_KEY, isExpiryMap) ?? {},
  history: readJSON<BridgeHistory>(HISTORY_KEY, isHistory) ?? { acceptedKinds: [], dismissedKinds: [] },
  chatTurns: readJSON<StoredChatTurn[]>(CHAT_HISTORY_KEY, isChatTurnList) ?? [],

  async load() {
    try {
      const rows = await db.coachMemory.toArray()
      if (rows.length > 0) {
        let notes = get().notes
        let chatTurns = get().chatTurns
        let history = get().history
        let mutedAutoIds = get().mutedAutoIds
        let dismissed = get().dismissed
        let applied = get().applied

        for (const row of rows) {
          if (row.id === 'notes' && isNoteList(row.data)) {
            notes = row.data
            writeJSON(MEMORY_KEY, notes)
          } else if (row.id === 'chatTurns' && isChatTurnList(row.data)) {
            chatTurns = row.data
            writeJSON(CHAT_HISTORY_KEY, chatTurns)
          } else if (row.id === 'history' && isHistory(row.data)) {
            history = row.data
            writeJSON(HISTORY_KEY, history)
          } else if (row.id === 'mutedAuto' && isStringList(row.data)) {
            mutedAutoIds = row.data
            writeJSON(MUTED_AUTO_KEY, mutedAutoIds)
          } else if (row.id === 'dismissed' && isExpiryMap(row.data)) {
            dismissed = row.data
            writeJSON(DISMISSED_KEY, dismissed)
          } else if (row.id === 'applied' && isExpiryMap(row.data)) {
            applied = row.data
            writeJSON(APPLIED_KEY, applied)
          }
        }
        set({ notes, chatTurns, history, mutedAutoIds, dismissed, applied })
      } else {
        const state = get()
        if (state.notes.length > 0) persistCoachRecord('notes', state.notes)
        if (state.chatTurns.length > 0) persistCoachRecord('chatTurns', state.chatTurns)
        if (state.history.acceptedKinds.length > 0 || state.history.dismissedKinds.length > 0) {
          persistCoachRecord('history', state.history)
        }
        if (state.mutedAutoIds.length > 0) persistCoachRecord('mutedAuto', state.mutedAutoIds)
      }
    } catch {
      // ignore
    }
  },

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
        updatedAt: date,
        ...('contradictsId' in f && f.contradictsId ? { contradictsId: f.contradictsId } : {}),
      }))

    const currentAuto = state.notes.filter((n) => n.source === 'auto')
    const same =
      currentAuto.length === nextAuto.length &&
      currentAuto.every(
        (c, idx) =>
          c.id === nextAuto[idx].id &&
          c.text === nextAuto[idx].text &&
          c.contradictsId === nextAuto[idx].contradictsId,
      )
    if (same) return

    const combined = [...customNotes.slice(0, MAX_CUSTOM_NOTES), ...nextAuto].slice(0, MAX_COACH_MEMORY)
    writeJSON(MEMORY_KEY, combined)
    persistCoachRecord('notes', combined)
    set({ notes: combined })
  },

  addNote(category, text, source, opts) {
    const clean = text.trim().replace(/\s+/g, ' ').slice(0, 140)
    if (clean.length < 3) return null
    const norm = clean.toLowerCase().replace(/\u0451/g, '\u0435')
    const nowDate = today()
    const state = get()
    const existing = state.notes.find(
      (n) => n.text.toLowerCase().replace(/\u0451/g, '\u0435') === norm,
    )
    if (existing) {
      const nextNotes = state.notes.map((n) =>
        n.id === existing.id
          ? {
              ...n,
              evidenceCount: (n.evidenceCount ?? 1) + 1,
              updatedAt: nowDate,
              ...(opts?.reasoning ? { reasoning: opts.reasoning.trim().slice(0, 160) } : {}),
              ...(opts?.contradictsId ? { contradictsId: opts.contradictsId } : {}),
            }
          : n,
      )
      writeJSON(MEMORY_KEY, nextNotes)
      persistCoachRecord('notes', nextNotes)
      set({ notes: nextNotes })
      return existing.id
    }

    const id = `${source}:${crypto.randomUUID().slice(0, 8)}`
    const item: CoachMemoryItem = {
      id,
      category,
      text: clean,
      source,
      ...(source === 'chat' ? { basicChat: true } : {}),
      createdAt: nowDate,
      updatedAt: nowDate,
      evidenceCount: 1,
      ...(opts?.reasoning ? { reasoning: opts.reasoning.trim().slice(0, 160) } : {}),
      ...(opts?.contradictsId ? { contradictsId: opts.contradictsId } : {}),
    }
    const custom = [item, ...state.notes.filter((n) => n.source !== 'auto')].slice(0, MAX_CUSTOM_NOTES)
    const auto = state.notes.filter((n) => n.source === 'auto').slice(0, MAX_AUTO_NOTES)
    const next = [...custom, ...auto].slice(0, MAX_COACH_MEMORY)
    writeJSON(MEMORY_KEY, next)
    persistCoachRecord('notes', next)
    set({ notes: next })
    return id
  },

  applyMemoryUpdates(updates) {
    const appliedResults: Array<{ id: string; text: string; op: CoachMemoryAction }> = []
    if (!updates || updates.length === 0) return appliedResults

    const nowDate = today()
    let workingNotes = [...get().notes]

    for (const u of updates.slice(0, 3)) {
      const clean = u.text.trim().replace(/\s+/g, ' ').slice(0, 140)
      if (clean.length < 3) continue
      const cleanReasoning = u.reasoning ? u.reasoning.trim().replace(/\s+/g, ' ').slice(0, 160) : undefined
      const norm = clean.toLowerCase().replace(/\u0451/g, '\u0435')

      if (u.op === 'replace' && u.targetId) {
        const targetIdx = workingNotes.findIndex((n) => n.id === u.targetId)
        if (targetIdx !== -1) {
          const old = workingNotes[targetIdx]
          const updated: CoachMemoryItem = {
            ...old,
            category: u.category,
            text: clean,
            source: 'chat',
            basicChat: true,
            reasoning: cleanReasoning,
            updatedAt: nowDate,
            evidenceCount: (old.evidenceCount ?? 1) + 1,
          }
          workingNotes = workingNotes.map((n, idx) => (idx === targetIdx ? updated : n))
          appliedResults.push({ id: updated.id, text: updated.text, op: 'replace' })
          continue
        }
      }

      if (u.op === 'contradict') {
        const target = u.targetId ? workingNotes.find((n) => n.id === u.targetId) : undefined
        const existingDup = workingNotes.find(
          (n) => n.text.toLowerCase().replace(/\u0451/g, '\u0435') === norm,
        )
        if (existingDup) {
          workingNotes = workingNotes.map((n) =>
            n.id === existingDup.id
              ? {
                  ...n,
                  evidenceCount: (n.evidenceCount ?? 1) + 1,
                  updatedAt: nowDate,
                  ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
                }
              : n,
          )
          appliedResults.push({ id: existingDup.id, text: existingDup.text, op: 'contradict' })
          continue
        }
        const id = `chat:${crypto.randomUUID().slice(0, 8)}`
        const contraItem: CoachMemoryItem = {
          id,
          category: 'contradiction',
          text: clean,
          source: 'chat',
          basicChat: true,
          createdAt: nowDate,
          updatedAt: nowDate,
          evidenceCount: 1,
          ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
          ...(target ? { contradictsId: target.id } : {}),
        }
        workingNotes = [contraItem, ...workingNotes]
        appliedResults.push({ id, text: clean, op: 'contradict' })
        continue
      }

      const existing = workingNotes.find(
        (n) => n.text.toLowerCase().replace(/\u0451/g, '\u0435') === norm,
      )
      if (existing) {
        workingNotes = workingNotes.map((n) =>
          n.id === existing.id
            ? {
                ...n,
                evidenceCount: (n.evidenceCount ?? 1) + 1,
                updatedAt: nowDate,
                ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
              }
            : n,
        )
        appliedResults.push({ id: existing.id, text: existing.text, op: 'add' })
      } else {
        const id = `chat:${crypto.randomUUID().slice(0, 8)}`
        const newItem: CoachMemoryItem = {
          id,
          category: u.category,
          text: clean,
          source: 'chat',
          basicChat: true,
          createdAt: nowDate,
          updatedAt: nowDate,
          evidenceCount: 1,
          ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
        }
        workingNotes = [newItem, ...workingNotes]
        appliedResults.push({ id, text: clean, op: 'add' })
      }
    }

    const custom = workingNotes.filter((n) => n.source !== 'auto').slice(0, MAX_CUSTOM_NOTES)
    const auto = workingNotes.filter((n) => n.source === 'auto').slice(0, MAX_AUTO_NOTES)
    const next = [...custom, ...auto].slice(0, MAX_COACH_MEMORY)
    writeJSON(MEMORY_KEY, next)
    persistCoachRecord('notes', next)
    set({ notes: next })
    return appliedResults
  },

  removeNote(id) {
    const state = get()
    const target = state.notes.find((n) => n.id === id)
    const nextNotes = state.notes.filter((n) => n.id !== id)
    let nextMuted = state.mutedAutoIds
    if (target?.source === 'auto' && !nextMuted.includes(id)) {
      nextMuted = [...nextMuted, id].slice(-40)
      writeJSON(MUTED_AUTO_KEY, nextMuted)
      persistCoachRecord('mutedAuto', nextMuted)
    }
    writeJSON(MEMORY_KEY, nextNotes)
    persistCoachRecord('notes', nextNotes)
    set({ notes: nextNotes, mutedAutoIds: nextMuted })
  },

  clearMemory() {
    const autoIds = get().notes.filter((n) => n.source === 'auto').map((n) => n.id)
    const nextMuted = [...new Set([...get().mutedAutoIds, ...autoIds])].slice(-40)
    writeJSON(MEMORY_KEY, [])
    writeJSON(MUTED_AUTO_KEY, nextMuted)
    persistCoachRecord('notes', [])
    persistCoachRecord('mutedAuto', nextMuted)
    set({ notes: [], mutedAutoIds: nextMuted })
  },

  setChatTurns(next) {
    const resolved = typeof next === 'function' ? next(get().chatTurns) : next
    const trimmed = resolved.slice(-MAX_STORED_CHAT_TURNS)
    writeJSON(CHAT_HISTORY_KEY, trimmed)
    persistCoachRecord('chatTurns', trimmed)
    set({ chatTurns: trimmed })
  },

  clearChatHistory() {
    writeJSON(CHAT_HISTORY_KEY, null)
    persistCoachRecord('chatTurns', [])
    set({ chatTurns: [] })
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
    persistCoachRecord('dismissed', nextDismissed)
    persistCoachRecord('history', nextHistory)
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
    persistCoachRecord('applied', nextApplied)
    persistCoachRecord('history', nextHistory)
    set({ applied: nextApplied, history: nextHistory })
  },

  clearBridgeApplied(id) {
    const nextApplied = { ...get().applied }
    delete nextApplied[id]
    writeJSON(APPLIED_KEY, nextApplied)
    persistCoachRecord('applied', nextApplied)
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
    writeJSON(CHAT_HISTORY_KEY, null)
    set({
      notes: [],
      mutedAutoIds: [],
      dismissed: {},
      applied: {},
      history: { acceptedKinds: [], dismissedKinds: [] },
      chatTurns: [],
    })
  },
}))

/** Записи, которые можно оставить без личного контекста: свои, автоматические и из обычной беседы. */
export function withoutPrivateNotes(notes: readonly CoachMemoryItem[]): CoachMemoryItem[] {
  return notes
    .filter((n) => n.source === 'user' || n.source === 'auto' || n.basicChat === true)
    .map((n) => (n.basicChat ? n : { ...n, reasoning: undefined }))
}

/** Убрать из памяти всё, что выросло из личных бесед (вход в другой аккаунт без переноса личного). */
export async function dropPrivateMemory(): Promise<void> {
  const notes = await db.transaction('rw', db.coachMemory, db._outbox, db._sync, async () => {
    const saved = await db.coachMemory.get('notes')
    const kept = withoutPrivateNotes(isNoteList(saved?.data) ? saved.data : useCoachMemoryStore.getState().notes)
    if (saved) await db.coachMemory.put({ ...saved, data: kept })
    await db.coachMemory.delete('chatTurns')
    await db._outbox.delete(outboxKey('coachMemory', 'chatTurns'))
    return kept
  })
  writeJSON(CHAT_HISTORY_KEY, null)
  writeJSON(MEMORY_KEY, notes)
  useCoachMemoryStore.setState({ chatTurns: [], notes })
}

void useCoachMemoryStore.getState().load()
