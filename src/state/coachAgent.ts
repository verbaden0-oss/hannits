/**
 * src/state/coachAgent.ts — «стол» Наставника: вопрос из прошлого разговора, инструменты момента
 * и действия, которые агент выполнил сам. Состояние приходит с сервера и кэшируется на устройстве.
 */

import { create } from 'zustand'
import { fetchAgentState, saveAgentDecision, sendAgentFeedback, type AgentDecisionInput, type CoachFollowUp } from '../db/coach'
import { LOOP_LIFETIME_MS, type AgentAutoNotice, type AgentInstrument, type AgentState } from '../engine/coach/agentDesk'
import { executeBridgeAction, type BridgeExecutionResult } from './bridgeExecutor'
import { readJSON, writeJSON } from './local'

const AGENT_KEY = 'stride:coach-agent'
const SYNC_INTERVAL_MS = 30_000
const TONIGHT_HOUR = 18
const MORNING_HOUR = 8

type BridgeTelemetry = (event: 'bridge_applied' | 'bridge_undone', actionKind: string) => void

interface ApplyOptions {
  onNavigate?: (to: string) => void
  onTelemetry?: BridgeTelemetry
}

interface CoachAgentState {
  agentState: AgentState | null
  dismissedLoopIds: string[]
  dismissedActionIds: string[]
  appliedAutoActions: AgentAutoNotice[]
  syncing: boolean
  sync(token: string | null, options?: { force?: boolean; onTelemetry?: BridgeTelemetry }): Promise<void>
  markLoopShown(loopId: string, token: string | null): void
  answerLoop(loopId: string, token: string | null): Promise<void>
  /** Скрыть вопрос; возвращает отмену. */
  dismissLoop(loopId: string, token: string | null): () => Promise<void>
  applyInstrument(instrument: AgentInstrument, token: string | null, options: ApplyOptions): Promise<BridgeExecutionResult>
  dismissInstrument(actionId: string, token: string | null): void
  undoAutoAction(actionId: string, token: string | null): Promise<boolean>
  /** Вопрос «вернёмся к этому», который Наставник задал в чате. */
  recordLocalFollowUp(followUp: CoachFollowUp, isPrivate: boolean, nowMs?: number): void
  dismissWeeklyBrief(weekKey: string, token: string | null): void
  saveDecision(input: AgentDecisionInput, token: string | null): Promise<boolean>
  clear(): void
}

function isAgentState(value: unknown): value is AgentState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const state = value as Partial<AgentState>
  return typeof state.enabled === 'boolean' && Array.isArray(state.instruments) && Array.isArray(state.autoActions)
}

/** Когда снова спросить: сегодня вечером, завтра утром или через три дня утром. */
function followUpTime(when: CoachFollowUp['when'], nowMs: number): number {
  const at = new Date(nowMs)
  if (when === 'tonight') {
    if (at.getHours() >= TONIGHT_HOUR) return nowMs + 2 * 3_600_000
    return at.setHours(TONIGHT_HOUR, 0, 0, 0)
  }
  at.setDate(at.getDate() + (when === 'later' ? 3 : 1))
  return at.setHours(MORNING_HOUR, 0, 0, 0)
}

function withId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids : [...ids, id]
}

// Память текущего запуска: не показывать и не выполнять одно и то же дважды.
const shownLoops = new Set<string>()
const executedAutoActions = new Set<string>()
const undoByAction = new Map<string, () => Promise<void>>()
const applying = new Map<string, Promise<BridgeExecutionResult>>()
let currentSync: Promise<void> | null = null
let lastSyncAt = 0
/** Растёт при выходе и смене согласия: ответы прошлой «эпохи» отбрасываются. */
let epoch = 0

export const useCoachAgentStore = create<CoachAgentState>()((set, get) => {
  const save = (agentState: AgentState) => {
    writeJSON(AGENT_KEY, agentState)
    set({ agentState })
  }

  const applyOnce = async (instrument: AgentInstrument, token: string | null, options: ApplyOptions): Promise<BridgeExecutionResult> => {
    const result = await executeBridgeAction(instrument.action, { bridgeId: instrument.id, ...options })
    if (!result.ok) return result
    set((s) => ({ dismissedActionIds: withId(s.dismissedActionIds, instrument.id) }))
    if (token) void sendAgentFeedback({ type: 'action_applied', actionId: instrument.id }, token)
    const undo = result.undo
    if (!undo) return result
    return {
      ...result,
      undo: async () => {
        await undo()
        set((s) => ({ dismissedActionIds: s.dismissedActionIds.filter((id) => id !== instrument.id) }))
        if (token) void sendAgentFeedback({ type: 'action_undone', actionId: instrument.id }, token)
      },
    }
  }

  return {
    agentState: readJSON(AGENT_KEY, isAgentState),
    dismissedLoopIds: [],
    dismissedActionIds: [],
    appliedAutoActions: [],
    syncing: false,

    async sync(token, options) {
      if (!token) return
      if (!options?.force && lastSyncAt > 0 && Date.now() - lastSyncAt < SYNC_INTERVAL_MS) return
      if (currentSync) return currentSync
      const started = epoch
      const run = (async () => {
        set({ syncing: true })
        try {
          const fresh = await fetchAgentState(token)
          if (started !== epoch) return
          lastSyncAt = Date.now()
          if (!isAgentState(fresh)) return
          save(fresh)
          for (const auto of fresh.autoActions) {
            if (executedAutoActions.has(auto.id)) continue
            executedAutoActions.add(auto.id)
            const result = await executeBridgeAction(auto.action, { bridgeId: auto.id, onTelemetry: options?.onTelemetry }).catch(
              (): BridgeExecutionResult => ({ ok: false, label: '' }),
            )
            if (started !== epoch) return
            if (!result.ok) continue
            if (result.undo) undoByAction.set(auto.id, result.undo)
            set((s) => ({
              appliedAutoActions: [...s.appliedAutoActions.filter((a) => a.id !== auto.id), { id: auto.id, label: result.label }],
            }))
            void sendAgentFeedback({ type: 'action_applied', actionId: auto.id }, token)
          }
        } catch {
          // Нет сети — остаётся сохранённое состояние.
        } finally {
          if (started === epoch) {
            set({ syncing: false })
            currentSync = null
          }
        }
      })()
      currentSync = run
      return run
    },

    markLoopShown(loopId, token) {
      if (!loopId || shownLoops.has(loopId)) return
      shownLoops.add(loopId)
      const state = get().agentState
      if (state?.loop?.id === loopId && state.loop.firstShownAt === null) {
        save({ ...state, loop: { ...state.loop, firstShownAt: Date.now() } })
      }
      if (token) void sendAgentFeedback({ type: 'loop_shown', loopId }, token)
    },

    async answerLoop(loopId, token) {
      const state = get().agentState
      if (state?.loop?.id === loopId) save({ ...state, loop: null })
      if (!token) return
      const started = epoch
      const fresh = await sendAgentFeedback({ type: 'loop_answered', loopId }, token)
      if (isAgentState(fresh) && started === epoch) save(fresh)
    },

    dismissLoop(loopId, token) {
      set((s) => ({ dismissedLoopIds: withId(s.dismissedLoopIds, loopId) }))
      if (token) void sendAgentFeedback({ type: 'loop_dismissed', loopId }, token)
      return async () => {
        set((s) => ({ dismissedLoopIds: s.dismissedLoopIds.filter((id) => id !== loopId) }))
        if (!token) return
        const started = epoch
        const fresh = await sendAgentFeedback({ type: 'loop_reopened', loopId }, token)
        if (isAgentState(fresh) && started === epoch) save(fresh)
      }
    },

    async applyInstrument(instrument, token, options) {
      // Двойное касание не должно создать две задачи.
      const pending = applying.get(instrument.id)
      if (pending) return pending
      const run = applyOnce(instrument, token, options).finally(() => applying.delete(instrument.id))
      applying.set(instrument.id, run)
      return run
    },

    dismissInstrument(actionId, token) {
      set((s) => ({ dismissedActionIds: withId(s.dismissedActionIds, actionId) }))
      if (token) void sendAgentFeedback({ type: 'action_dismissed', actionId }, token)
    },

    async undoAutoAction(actionId, token) {
      const undo = undoByAction.get(actionId)
      if (!undo) return false
      await undo()
      undoByAction.delete(actionId)
      set((s) => ({ appliedAutoActions: s.appliedAutoActions.filter((a) => a.id !== actionId) }))
      if (token) void sendAgentFeedback({ type: 'action_undone', actionId }, token)
      return true
    },

    recordLocalFollowUp(followUp, isPrivate, nowMs = Date.now()) {
      const base: AgentState = get().agentState ?? {
        enabled: true,
        updatedAt: new Date(nowMs).toISOString(),
        situationSummary: '',
        surface: null,
        loop: null,
        instruments: [],
        autoActions: [],
      }
      save({
        ...base,
        loop: {
          id: `local:${nowMs}`,
          question: followUp.question,
          source: 'chat',
          private: isPrivate,
          createdAt: nowMs,
          notBefore: followUpTime(followUp.when, nowMs),
          firstShownAt: null,
          expiresAt: nowMs + LOOP_LIFETIME_MS,
          daysAgo: 0,
        },
      })
    },

    dismissWeeklyBrief(weekKey, token) {
      const state = get().agentState
      if (state?.weeklyBrief?.weekKey === weekKey) save({ ...state, weeklyBrief: null })
      if (token) void sendAgentFeedback({ type: 'weekly_brief_dismiss', weekKey }, token)
    },

    async saveDecision(input, token) {
      if (!token || !(await saveAgentDecision(input, token))) return false
      const state = get().agentState
      if (state) save({ ...state, openDecisionsCount: (state.openDecisionsCount ?? 0) + 1 })
      return true
    },

    clear() {
      epoch++
      currentSync = null
      shownLoops.clear()
      executedAutoActions.clear()
      undoByAction.clear()
      lastSyncAt = 0
      writeJSON(AGENT_KEY, null)
      set({ agentState: null, dismissedLoopIds: [], dismissedActionIds: [], appliedAutoActions: [], syncing: false })
    },
  }
})
