/**
 * Локальное хранилище КПТ-терапии: концептуализация случая (CaseFormulation),
 * терапевтические сессии с режимами и поведенческими экспериментами.
 * Dexie: `caseFormulation`, `therapySessions` — личные таблицы (PRIVATE_TABLES в db/changeTracking.ts).
 * Все записи идут через одну очередь: ответ Наставника может прийти, когда человек уже правит карту.
 */

import { create } from 'zustand'
import { db } from '../db/schema'
import { ru } from '../content/ru'
import type {
  BehavioralExperiment,
  CaseFormulation,
  CdMemoryEntry,
  CoreBeliefItem,
  GamblingPathwayId,
  GrcsDomainId,
  GsasEntry,
  IntermediateRuleItem,
  SchemaModeId,
  StageOfChange,
  TherapySession,
  TherapySessionMode,
  TherapyTurnItem,
} from '../db/types'
import { today } from '../engine/dates'
import { rankCdMemory, type RankedCdTarget } from '../engine/coach/cbtStageMachine'
import { useCoachMemoryStore, type StoredChatTurn } from './coachMemory'
import { createSerialQueue } from './serialQueue'

const MAX_SESSIONS = 500
/** Длинная беседа продолжается в новой сессии с тем же названием; старые реплики не обрезаем. */
const MAX_TURNS_PER_SESSION = 160
const MAX_BELIEFS = 20
const MAX_RULES = 25
const MAX_CD_MEMORY = 30
const MAX_GSAS_HISTORY = 26
const MAX_WEAK_SPOTS = 24
const ACTIVE_SESSION_KEY = 'stride:active-therapy-session'

export function defaultFormulation(nowIso = new Date().toISOString()): CaseFormulation {
  return {
    id: 'me',
    stageOfChange: 'action',
    pathway: 'conditioned',
    coreBeliefs: [],
    intermediateRules: [],
    activeModes: [],
    cdMemory: [],
    gsasHistory: [],
    trainerWeakSpots: [],
    updatedAt: nowIso,
  }
}

function summarizeTurns(turns: readonly TherapyTurnItem[]): { summary: string | null; keyInsights: string[] } {
  const userTexts: string[] = []
  const assistantTexts: string[] = []
  for (const turn of turns) {
    const clean = turn.text.trim().replace(/\s+/g, ' ')
    if (!clean) continue
    if (turn.role === 'user') userTexts.push(clean)
    else assistantTexts.push(clean)
  }
  if (userTexts.length === 0) return { summary: null, keyInsights: [] }
  const firstTopic = userTexts[0].slice(0, 120)
  const lastAssistant = assistantTexts.length > 0 ? assistantTexts[assistantTexts.length - 1].slice(0, 140) : ''
  const summary = lastAssistant ? `${firstTopic} — ${lastAssistant}`.slice(0, 240) : firstTopic
  const keyInsights: string[] = []
  for (const turn of turns) {
    if (turn.savedNotes) {
      for (const note of turn.savedNotes) {
        if (note.text && keyInsights.length < 4) keyInsights.push(note.text.slice(0, 120))
      }
    }
  }
  return { summary, keyInsights }
}

function defaultSessionTitle(mode: TherapySessionMode): string {
  const label = ru.coachAi.chat.therapy.modes[mode].label
  return `${label} · ${today()}`
}

function sortSessionsDesc(items: readonly TherapySession[]): TherapySession[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

function readActiveSessionId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY)
  } catch {
    // localStorage недоступен в SSR/тестах
    return null
  }
}

function writeActiveSessionId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_SESSION_KEY, id)
    else localStorage.removeItem(ACTIVE_SESSION_KEY)
  } catch {
    // Игнорируем ошибку доступа к localStorage
  }
}

function toTherapyTurn(turn: StoredChatTurn): TherapyTurnItem {
  return {
    id: turn.id,
    role: turn.role,
    text: turn.text,
    createdAt: new Date().toISOString(),
    ...(turn.proposals ? { proposals: turn.proposals } : {}),
    ...(turn.widgets ? { widgets: turn.widgets } : {}),
    ...(turn.savedNotes ? { savedNotes: turn.savedNotes } : {}),
    ...(turn.basicChat !== undefined ? { basicChat: turn.basicChat } : {}),
    ...(turn.sources?.length ? { sources: turn.sources } : {}),
  }
}

interface TherapyState {
  loaded: boolean
  formulation: CaseFormulation
  sessions: TherapySession[]
  activeSessionId: string | null
  activeMode: TherapySessionMode
  /** `seed = false` — перечитать после синхронизации или стирания, не создавая пустую карту и сессию. */
  load(seed?: boolean): Promise<void>
  setMode(mode: TherapySessionMode): Promise<void>
  startNewSession(mode?: TherapySessionMode, customTitle?: string): Promise<string>
  selectSession(sessionId: string): Promise<void>
  deleteSession(sessionId: string): Promise<void>
  /** `sessionId` — в какую беседу дописать (ответ может прийти, когда открыта уже другая). */
  appendTurn(turn: StoredChatTurn, sessionId?: string): Promise<void>
  updateTurnText(turnId: string, text: string, extras?: Partial<StoredChatTurn>): Promise<void>
  removeSavedNoteFromTurn(turnId: string, noteId: string): Promise<void>
  markProposalStatus(turnId: string, proposalId: string, status: 'idle' | 'done'): Promise<void>
  upsertBelief(input: {
    beliefKind: 'core' | 'rule'
    statement: string
    reframe?: string | null
    convictionPct?: number
  }): Promise<{ id: string; undo: () => Promise<void> }>
  resolveBelief(id: string, kind: 'core' | 'rule'): Promise<void>
  setStageOfChange(stage: StageOfChange): Promise<void>
  setPathway(pathway: GamblingPathwayId): Promise<void>
  recordGsasScore(score: number, dateStr?: string): Promise<void>
  recordDistortionObservation(input: {
    distortionId: string
    grcsDomain: GrcsDomainId
    triggerQuote: string
    severity?: number
    technique?: string | null
    convictionDrop?: number | null
  }): Promise<void>
  toggleActiveMode(mode: SchemaModeId): Promise<void>
  recordWeakSpot(spotId: string): Promise<void>
  addExperiment(
    input: Omit<BehavioralExperiment, 'id' | 'createdAt' | 'status'>,
  ): Promise<{ id: string; undo: () => Promise<void> }>
  completeExperiment(
    experimentId: string,
    outcome: { actualOutcome: string; actualAnxiety: number; learning?: string | null },
  ): Promise<void>
  clearAll(): Promise<void>
}

export const useTherapyStore = create<TherapyState>()((set, get) => ({
  loaded: false,
  formulation: defaultFormulation(),
  sessions: [],
  activeSessionId: null,
  activeMode: 'cbt_dialogue',

  async load(seed = true) {
    const [savedFormulation, savedSessions] = await Promise.all([
      db.caseFormulation.get('me'),
      db.therapySessions.toArray(),
    ])
    let formulation = savedFormulation
    if (!formulation) {
      formulation = defaultFormulation()
      if (seed) await db.caseFormulation.put(formulation)
    }

    let sessions = sortSessionsDesc(savedSessions).slice(0, MAX_SESSIONS)
    if (seed && sessions.length === 0) {
      const legacyTurns = useCoachMemoryStore.getState().chatTurns
      const nowIso = new Date().toISOString()
      const initial: TherapySession = {
        id: crypto.randomUUID(),
        title: defaultSessionTitle('cbt_dialogue'),
        mode: 'cbt_dialogue',
        startedAt: nowIso,
        updatedAt: nowIso,
        turns: legacyTurns.map(toTherapyTurn),
        experiments: [],
      }
      await db.therapySessions.put(initial)
      sessions = [initial]
    }

    const storedActiveId = readActiveSessionId()
    const active: TherapySession | undefined = sessions.find((s) => s.id === storedActiveId) ?? sessions[0]
    writeActiveSessionId(active?.id ?? null)
    set({
      loaded: true,
      formulation,
      sessions,
      activeSessionId: active?.id ?? null,
      activeMode: active?.mode ?? 'cbt_dialogue',
    })
  },

  async setMode(mode) {
    const { sessions, activeSessionId } = get()
    set({ activeMode: mode })
    if (!activeSessionId) return
    const target = sessions.find((s) => s.id === activeSessionId)
    if (!target) return
    if (target.turns.length === 0 && target.mode !== mode) {
      const updated: TherapySession = {
        ...target,
        mode,
        title: defaultSessionTitle(mode),
        updatedAt: new Date().toISOString(),
      }
      await db.therapySessions.put(updated)
      set({ sessions: sortSessionsDesc(sessions.map((s) => (s.id === activeSessionId ? updated : s))) })
    }
  },

  async startNewSession(mode, customTitle) {
    const prevState = get()
    const nextMode = mode ?? prevState.activeMode
    const nowIso = new Date().toISOString()
    let updatedList = [...prevState.sessions]

    if (prevState.activeSessionId) {
      const prevSession = updatedList.find((s) => s.id === prevState.activeSessionId)
      if (prevSession && prevSession.turns.length >= 2 && !prevSession.summary) {
        const { summary, keyInsights } = summarizeTurns(prevSession.turns)
        const finalized: TherapySession = {
          ...prevSession,
          summary,
          keyInsights: keyInsights.length > 0 ? keyInsights : prevSession.keyInsights,
        }
        await db.therapySessions.put(finalized)
        updatedList = updatedList.map((s) => (s.id === finalized.id ? finalized : s))
      }
    }

    const created: TherapySession = {
      id: crypto.randomUUID(),
      title: customTitle?.trim() || defaultSessionTitle(nextMode),
      mode: nextMode,
      startedAt: nowIso,
      updatedAt: nowIso,
      turns: [],
      experiments: [],
    }
    await db.therapySessions.put(created)

    const trimmed = sortSessionsDesc([created, ...updatedList])
    if (trimmed.length > MAX_SESSIONS) {
      const dropped = trimmed.slice(MAX_SESSIONS)
      await db.therapySessions.bulkDelete(dropped.map((d) => d.id))
    }
    const kept = trimmed.slice(0, MAX_SESSIONS)
    writeActiveSessionId(created.id)
    set({ sessions: kept, activeSessionId: created.id, activeMode: nextMode })
    return created.id
  },

  async selectSession(sessionId) {
    const target = get().sessions.find((s) => s.id === sessionId)
    if (!target) return
    writeActiveSessionId(target.id)
    set({ activeSessionId: target.id, activeMode: target.mode })
  },

  async deleteSession(sessionId) {
    await db.therapySessions.delete(sessionId)
    const remaining = get().sessions.filter((s) => s.id !== sessionId)
    if (remaining.length === 0) {
      set({ sessions: [], activeSessionId: null })
      await direct.startNewSession(get().activeMode)
      return
    }
    const nextActive = get().activeSessionId === sessionId ? remaining[0] : remaining.find((s) => s.id === get().activeSessionId) ?? remaining[0]
    writeActiveSessionId(nextActive.id)
    set({ sessions: remaining, activeSessionId: nextActive.id, activeMode: nextActive.mode })
  },

  async appendTurn(turn, sessionId) {
    const find = (id: string | null | undefined) => get().sessions.find((s) => s.id === id)
    // Ответ для удалённой беседы некуда дописать: в чужую беседу он попасть не должен.
    let target = sessionId ? find(sessionId) : find(get().activeSessionId)
    if (!target && !sessionId) target = find(await direct.startNewSession(get().activeMode))
    if (!target) return
    // Продолжаем в новой сессии только с новой реплики человека: ответ остаётся рядом со своим вопросом.
    if (!sessionId && turn.role === 'user' && target.turns.length >= MAX_TURNS_PER_SESSION) {
      target = find(await direct.startNewSession(target.mode, target.title))
      if (!target) return
    }
    const id = target.id
    const updated: TherapySession = {
      ...target,
      turns: [...target.turns, toTherapyTurn(turn)],
      updatedAt: new Date().toISOString(),
    }
    await db.therapySessions.put(updated)
    set({ sessions: sortSessionsDesc(get().sessions.map((s) => (s.id === id ? updated : s))) })
  },

  async updateTurnText(turnId, text, extras) {
    const { sessions, activeSessionId } = get()
    if (!activeSessionId) return
    const target = sessions.find((s) => s.id === activeSessionId)
    if (!target) return
    const nextTurns = target.turns.map((t) =>
      t.id === turnId
        ? {
            ...t,
            text,
            ...(extras?.proposals !== undefined ? { proposals: extras.proposals } : {}),
            ...(extras?.widgets !== undefined ? { widgets: extras.widgets } : {}),
            ...(extras?.sources !== undefined ? { sources: extras.sources } : {}),
            ...(extras?.savedNotes !== undefined ? { savedNotes: extras.savedNotes } : {}),
          }
        : t,
    )
    const updated: TherapySession = { ...target, turns: nextTurns, updatedAt: new Date().toISOString() }
    await db.therapySessions.put(updated)
    set({ sessions: sortSessionsDesc(sessions.map((s) => (s.id === activeSessionId ? updated : s))) })
  },

  async removeSavedNoteFromTurn(turnId, noteId) {
    const { sessions, activeSessionId } = get()
    if (!activeSessionId) return
    const target = sessions.find((s) => s.id === activeSessionId)
    if (!target) return
    const nextTurns = target.turns.map((t) =>
      t.id === turnId && t.savedNotes
        ? { ...t, savedNotes: t.savedNotes.filter((n) => n.id !== noteId) }
        : t,
    )
    const updated: TherapySession = { ...target, turns: nextTurns }
    await db.therapySessions.put(updated)
    set({ sessions: sessions.map((s) => (s.id === activeSessionId ? updated : s)) })
  },

  async markProposalStatus(turnId, proposalId, status) {
    const { sessions, activeSessionId } = get()
    if (!activeSessionId) return
    const target = sessions.find((s) => s.id === activeSessionId)
    if (!target) return
    const nowIso = new Date().toISOString()
    const nextTurns = target.turns.map((t) => {
      if (t.id !== turnId) return t
      const nextStatuses = {
        ...(t.proposalStatuses ?? {}),
        [proposalId]: { status, ...(status === 'done' ? { appliedAt: nowIso } : {}) },
      }
      return { ...t, proposalStatuses: nextStatuses }
    })
    const updated: TherapySession = { ...target, turns: nextTurns }
    await db.therapySessions.put(updated)
    set({ sessions: sessions.map((s) => (s.id === activeSessionId ? updated : s)) })
  },

  async upsertBelief({ beliefKind, statement, reframe = null, convictionPct = 70 }) {
    const prev = get().formulation
    const nowIso = new Date().toISOString()
    const cleanStatement = statement.trim().slice(0, 180)
    const cleanReframe = reframe ? reframe.trim().slice(0, 220) : null
    const clampedPct = Math.max(0, Math.min(100, Math.round(convictionPct)))
    const norm = (s: string) => s.trim().toLowerCase().replace(/\u0451/g, '\u0435')

    let createdId = ''
    let nextFormulation: CaseFormulation

    if (beliefKind === 'core') {
      const existing = prev.coreBeliefs.find((b) => norm(b.statement) === norm(cleanStatement))
      createdId = existing?.id ?? crypto.randomUUID()
      const item: CoreBeliefItem = {
        id: createdId,
        statement: cleanStatement,
        reframe: cleanReframe ?? existing?.reframe ?? null,
        convictionPct: clampedPct,
        updatedAt: nowIso,
        validFrom: existing?.validFrom ?? today(),
        invalidatedAt: null,
      }
      const rest = prev.coreBeliefs.filter((b) => b.id !== createdId)
      nextFormulation = {
        ...prev,
        coreBeliefs: [item, ...rest].slice(0, MAX_BELIEFS),
        updatedAt: nowIso,
      }
    } else {
      const existing = prev.intermediateRules.find((r) => norm(r.assumption) === norm(cleanStatement))
      createdId = existing?.id ?? crypto.randomUUID()
      const item: IntermediateRuleItem = {
        id: createdId,
        assumption: cleanStatement,
        alternative: cleanReframe ?? existing?.alternative ?? null,
        updatedAt: nowIso,
        validFrom: existing?.validFrom ?? today(),
        invalidatedAt: null,
      }
      const rest = prev.intermediateRules.filter((r) => r.id !== createdId)
      nextFormulation = {
        ...prev,
        intermediateRules: [item, ...rest].slice(0, MAX_RULES),
        updatedAt: nowIso,
      }
    }

    await db.caseFormulation.put(nextFormulation)
    set({ formulation: nextFormulation })
    return {
      id: createdId,
      // Откатываем только это убеждение: остальную карту могли изменить позже.
      undo: () =>
        enqueue(async () => {
          const restore = <T extends { id: string }>(current: T[], before: T | undefined): T[] =>
            before ? current.map((item) => (item.id === createdId ? before : item)) : current.filter((item) => item.id !== createdId)
          const latest = get().formulation
          const reverted: CaseFormulation = {
            ...latest,
            ...(beliefKind === 'core'
              ? { coreBeliefs: restore(latest.coreBeliefs, prev.coreBeliefs.find((b) => b.id === createdId)) }
              : { intermediateRules: restore(latest.intermediateRules, prev.intermediateRules.find((r) => r.id === createdId)) }),
            updatedAt: new Date().toISOString(),
          }
          await db.caseFormulation.put(reverted)
          set({ formulation: reverted })
        }),
    }
  },

  async resolveBelief(id, kind) {
    const prev = get().formulation
    const nowIso = new Date().toISOString()
    const resolvedAt = today()
    const next: CaseFormulation = {
      ...prev,
      coreBeliefs:
        kind === 'core'
          ? prev.coreBeliefs.map((b) => (b.id === id ? { ...b, invalidatedAt: resolvedAt, convictionPct: Math.min(b.convictionPct, 20), updatedAt: nowIso } : b))
          : prev.coreBeliefs,
      intermediateRules:
        kind === 'rule'
          ? prev.intermediateRules.map((r) => (r.id === id ? { ...r, invalidatedAt: resolvedAt, updatedAt: nowIso } : r))
          : prev.intermediateRules,
      updatedAt: nowIso,
    }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async setStageOfChange(stage) {
    const next: CaseFormulation = {
      ...get().formulation,
      stageOfChange: stage,
      updatedAt: new Date().toISOString(),
    }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async setPathway(pathway) {
    const next: CaseFormulation = {
      ...get().formulation,
      pathway,
      updatedAt: new Date().toISOString(),
    }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async recordGsasScore(score, dateStr) {
    const prev = get().formulation
    const d = dateStr ?? today()
    const clamped = Math.max(0, Math.min(48, Math.round(score)))
    const filtered = (prev.gsasHistory ?? []).filter((entry) => entry.date !== d)
    const nextHistory: GsasEntry[] = [...filtered, { date: d, score: clamped }]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-MAX_GSAS_HISTORY)
    const next: CaseFormulation = {
      ...prev,
      gsasHistory: nextHistory,
      updatedAt: new Date().toISOString(),
    }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async recordDistortionObservation({ distortionId, grcsDomain, triggerQuote, severity = 3, technique = null, convictionDrop = null }) {
    const prev = get().formulation
    const nowDate = today()
    const cleanQuote = triggerQuote.trim().slice(0, 160)
    const clampedSev = Math.max(1, Math.min(5, Math.round(severity)))
    const list = prev.cdMemory ?? []
    const existing = list.find((e) => e.distortionId === distortionId && !e.invalidatedAt)
    let updatedItem: CdMemoryEntry
    if (existing) {
      const nextFreq = existing.frequency + 1
      const prevDrop = existing.avgConvictionDrop ?? 0
      const nextDrop =
        typeof convictionDrop === 'number' && Number.isFinite(convictionDrop)
          ? Math.round((prevDrop * existing.frequency + convictionDrop) / nextFreq)
          : existing.avgConvictionDrop
      updatedItem = {
        ...existing,
        grcsDomain,
        triggerQuote: cleanQuote || existing.triggerQuote,
        severity: Math.max(existing.severity, clampedSev),
        frequency: nextFreq,
        lastSeenAt: nowDate,
        ...(technique ? { bestTechnique: technique } : {}),
        ...(nextDrop !== undefined ? { avgConvictionDrop: nextDrop } : {}),
      }
    } else {
      updatedItem = {
        id: crypto.randomUUID(),
        distortionId,
        grcsDomain,
        triggerQuote: cleanQuote,
        severity: clampedSev,
        frequency: 1,
        validFrom: nowDate,
        lastSeenAt: nowDate,
        invalidatedAt: null,
        ...(technique ? { bestTechnique: technique } : {}),
        ...(typeof convictionDrop === 'number' && Number.isFinite(convictionDrop) ? { avgConvictionDrop: Math.round(convictionDrop) } : {}),
      }
    }
    const rest = list.filter((e) => e.id !== updatedItem.id)
    const next: CaseFormulation = {
      ...prev,
      cdMemory: [updatedItem, ...rest].slice(0, MAX_CD_MEMORY),
      updatedAt: new Date().toISOString(),
    }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async toggleActiveMode(mode) {
    const prev = get().formulation
    const exists = prev.activeModes.includes(mode)
    const activeModes = exists ? prev.activeModes.filter((m) => m !== mode) : [...prev.activeModes, mode]
    const next: CaseFormulation = { ...prev, activeModes, updatedAt: new Date().toISOString() }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async recordWeakSpot(spotId) {
    const clean = spotId.trim()
    if (!clean) return
    const prev = get().formulation
    const current = prev.trainerWeakSpots ?? []
    const nextSpots = [clean, ...current.filter((item) => item !== clean)].slice(0, MAX_WEAK_SPOTS)
    const next: CaseFormulation = { ...prev, trainerWeakSpots: nextSpots, updatedAt: new Date().toISOString() }
    await db.caseFormulation.put(next)
    set({ formulation: next })
  },

  async addExperiment(input) {
    let { sessions, activeSessionId, activeMode } = get()
    if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
      activeSessionId = await direct.startNewSession(activeMode)
      sessions = get().sessions
    }
    const target = sessions.find((s) => s.id === activeSessionId)
    if (!target) throw new Error('Active session missing')
    const id = crypto.randomUUID()
    const item: BehavioralExperiment = {
      ...input,
      id,
      status: 'open',
      createdAt: today(),
    }
    const updated: TherapySession = {
      ...target,
      experiments: [item, ...(target.experiments ?? [])].slice(0, 15),
      updatedAt: new Date().toISOString(),
    }
    await db.therapySessions.put(updated)
    set({ sessions: sortSessionsDesc(sessions.map((s) => (s.id === target.id ? updated : s))) })
    return {
      id,
      undo: () =>
        enqueue(async () => {
          const latest = get().sessions.find((s) => s.id === target.id)
          if (!latest) return
          const rolled: TherapySession = {
            ...latest,
            experiments: (latest.experiments ?? []).filter((e) => e.id !== id),
          }
          await db.therapySessions.put(rolled)
          set({ sessions: get().sessions.map((s) => (s.id === target.id ? rolled : s)) })
        }),
    }
  },

  async completeExperiment(experimentId, outcome) {
    const sessions = get().sessions
    for (const session of sessions) {
      const hasExp = (session.experiments ?? []).some((e) => e.id === experimentId)
      if (!hasExp) continue
      const updated: TherapySession = {
        ...session,
        experiments: (session.experiments ?? []).map((e) =>
          e.id === experimentId
            ? {
                ...e,
                status: 'done',
                actualOutcome: outcome.actualOutcome.trim(),
                actualAnxiety: Math.max(0, Math.min(10, Math.round(outcome.actualAnxiety))),
                learning: outcome.learning?.trim() ?? null,
              }
            : e,
        ),
        updatedAt: new Date().toISOString(),
      }
      await db.therapySessions.put(updated)
      set({ sessions: sortSessionsDesc(sessions.map((s) => (s.id === session.id ? updated : s))) })
      break
    }
  },

  async clearAll() {
    await db.transaction('rw', [db.caseFormulation, db.therapySessions], async () => {
      await Promise.all([db.caseFormulation.clear(), db.therapySessions.clear()])
    })
    writeActiveSessionId(null)
    set({ loaded: true, formulation: defaultFormulation(), sessions: [], activeSessionId: null, activeMode: 'cbt_dialogue' })
    await direct.load()
  },
}))

/** Действия без очереди — для вызовов изнутри других действий, иначе очередь ждала бы саму себя. */
const direct = useTherapyStore.getState()
const enqueue = createSerialQueue()

function queued<A extends unknown[], R>(action: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return (...args) => enqueue(() => action(...args))
}

useTherapyStore.setState({
  load: queued(direct.load),
  setMode: (mode) => {
    // Переключатель реагирует сразу, запись в базу ждёт своей очереди.
    useTherapyStore.setState({ activeMode: mode })
    return enqueue(() => direct.setMode(mode))
  },
  startNewSession: queued(direct.startNewSession),
  deleteSession: queued(direct.deleteSession),
  appendTurn: queued(direct.appendTurn),
  updateTurnText: queued(direct.updateTurnText),
  removeSavedNoteFromTurn: queued(direct.removeSavedNoteFromTurn),
  markProposalStatus: queued(direct.markProposalStatus),
  upsertBelief: queued(direct.upsertBelief),
  resolveBelief: queued(direct.resolveBelief),
  setStageOfChange: queued(direct.setStageOfChange),
  setPathway: queued(direct.setPathway),
  recordGsasScore: queued(direct.recordGsasScore),
  recordDistortionObservation: queued(direct.recordDistortionObservation),
  toggleActiveMode: queued(direct.toggleActiveMode),
  recordWeakSpot: queued(direct.recordWeakSpot),
  addExperiment: queued(direct.addExperiment),
  completeExperiment: queued(direct.completeExperiment),
  clearAll: queued(direct.clearAll),
})

export interface OpenExperimentView {
  sessionId: string
  experiment: BehavioralExperiment
}

/** Чистые выборки для UI без `.filter`/`.sort` внутри React-компонентов. */
export function selectOpenExperiments(sessions: readonly TherapySession[]): OpenExperimentView[] {
  const out: OpenExperimentView[] = []
  for (const s of sessions) {
    for (const exp of s.experiments ?? []) {
      if (exp.status === 'open') out.push({ sessionId: s.id, experiment: exp })
    }
  }
  return out
}

export function selectRankedCdTargets(formulation: CaseFormulation): RankedCdTarget[] {
  return rankCdMemory(formulation.cdMemory ?? [], today())
}

export function selectActiveSession(
  sessions: readonly TherapySession[],
  activeSessionId: string | null,
): TherapySession | null {
  for (const s of sessions) {
    if (s.id === activeSessionId) return s
  }
  return sessions[0] ?? null
}
