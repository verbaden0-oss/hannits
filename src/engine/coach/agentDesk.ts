/**
 * «Стол» Наставника на экране «Сегодня»: что из присланного сервером показать прямо сейчас.
 * Чистая функция: ноль Date/DOM/DB и ноль кириллицы.
 */

import type { BridgeAction } from './bridges'

export const LOOP_LIFETIME_MS = 7 * 86_400_000
/** После первого показа вопрос живёт двое суток, чтобы не стал упрёком. */
const LOOP_SHOWN_WINDOW_MS = 2 * 86_400_000
const MAX_INSTRUMENTS = 2

export type AgentSurfaceKind = 'loop' | 'focus' | 'gentle_support' | 'silence_welcome' | 'instrument' | 'quiet'

/** Незакрытый вопрос из прошлого разговора. */
export interface AgentLoop {
  id: string
  question: string
  source: string
  private: boolean
  createdAt: number
  notBefore: number
  firstShownAt: number | null
  expiresAt: number
  daysAgo: number
}

export interface AgentInstrument {
  id: string
  title: string
  reason: string
  ctaLabel: string
  action: BridgeAction
}

export interface AgentWeeklyBrief {
  weekKey: string
  headline: string
  synthesis: string
  mainLever: string
  strategicQuestion: string
}

export interface AgentState {
  enabled: boolean
  updatedAt: string
  situationSummary: string
  surface: {
    kind: Exclude<AgentSurfaceKind, 'loop'>
    headline?: string | null
    body: string
    ctaLabel?: string | null
    chatPrompt?: string | null
    primaryActionId?: string | null
  } | null
  loop: AgentLoop | null
  instruments: AgentInstrument[]
  autoActions: Array<{ id: string; action: BridgeAction }>
  weeklyBrief?: AgentWeeklyBrief | null
  openDecisionsCount?: number
}

/** Действие, которое агент уже выполнил сам; его можно отменить. */
export interface AgentAutoNotice {
  id: string
  label: string
}

export interface AgentDesk {
  mode: 'loop' | 'surface' | 'instruments'
  surfaceKind: AgentSurfaceKind
  headline: string | null
  body: string
  ctaLabel: string | null
  chatPrompt: string | null
  primaryActionId: string | null
  loop: AgentLoop | null
  instruments: AgentInstrument[]
  autoNotice: AgentAutoNotice | null
  weeklyBrief: AgentWeeklyBrief | null
}

function loopDeadline(loop: AgentLoop): number {
  return typeof loop.firstShownAt === 'number' && Number.isFinite(loop.firstShownAt)
    ? Math.min(loop.expiresAt, loop.firstShownAt + LOOP_SHOWN_WINDOW_MS)
    : loop.expiresAt
}

export interface AgentDeskInput {
  agentState: AgentState | null
  nowMs: number
  afterLapse: boolean
  /** Показана срочная подсказка «Нужна помощь»: стол уступает место. */
  urgentActive: boolean
  dismissedLoopIds: ReadonlySet<string>
  dismissedActionIds: ReadonlySet<string>
  appliedAutoActions: readonly AgentAutoNotice[]
}

export function selectAgentDesk(input: AgentDeskInput): AgentDesk | null {
  const { agentState, nowMs, afterLapse, urgentActive } = input
  if (urgentActive || !agentState || !agentState.enabled) return null

  const open = agentState.loop
  const loopVisible =
    open !== null && !afterLapse && !input.dismissedLoopIds.has(open.id) && nowMs >= open.notBefore && nowMs < loopDeadline(open)
  const loop = loopVisible ? open : null
  // После срыва — только бережная поддержка: без дел, отчётов и вопросов.
  const instruments = afterLapse ? [] : agentState.instruments.filter((i) => !input.dismissedActionIds.has(i.id)).slice(0, MAX_INSTRUMENTS)
  const autoNotice = afterLapse ? null : (input.appliedAutoActions[input.appliedAutoActions.length - 1] ?? null)
  const weeklyBrief = afterLapse ? null : (agentState.weeklyBrief ?? null)
  const surface = agentState.surface
  const common = { instruments, autoNotice, weeklyBrief, loop: null, chatPrompt: null, primaryActionId: null }

  if (loop) {
    return { ...common, mode: 'loop', surfaceKind: 'loop', headline: null, body: loop.question, ctaLabel: null, loop }
  }
  if (surface && surface.kind !== 'quiet' && surface.body.trim().length > 0 && (!afterLapse || surface.kind === 'gentle_support')) {
    return {
      ...common,
      mode: 'surface',
      surfaceKind: surface.kind,
      headline: surface.headline || null,
      body: surface.body,
      ctaLabel: surface.ctaLabel || null,
      chatPrompt: surface.chatPrompt ?? null,
      primaryActionId: surface.primaryActionId ?? null,
    }
  }
  if (instruments.length > 0 || autoNotice) {
    const first = instruments[0]
    return {
      ...common,
      mode: 'instruments',
      surfaceKind: 'instrument',
      headline: first?.title ?? null,
      body: first?.reason ?? '',
      ctaLabel: first?.ctaLabel ?? null,
      primaryActionId: first?.id ?? null,
    }
  }
  if (weeklyBrief) {
    return {
      ...common,
      mode: 'surface',
      surfaceKind: 'focus',
      headline: weeklyBrief.headline,
      body: weeklyBrief.synthesis,
      ctaLabel: null,
      chatPrompt: weeklyBrief.strategicQuestion,
    }
  }
  return null
}
