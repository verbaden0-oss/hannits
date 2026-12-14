/**
 * src/db/coach.ts — клиент API ИИ-Наставника.
 * Токены авторизации и запросы передаются строго в PocketBase-сессии.
 */

import { apiUrl } from './apiBase'
import type { Lever, ServerRiskWindow } from '../engine/coach'
import type { AiBridgeProposal, ChatWidgetSpec } from '../engine/coach/bridges'
import type { CoachBriefV1 } from '../engine/coach/brief'
import type { ChatSnapshotV2, CoachMemoryCategory, CoachMemoryUpdate } from '../engine/coach/chatContext'
import type { ClinicalContextV1 } from '../engine/coach/clinicalContext'
import type { AgentState } from '../engine/coach/agentDesk'
import type { MonthlyBriefV1 } from '../engine/coach/monthly'
import type { WeeklyBriefV1, WeeklyInsightCard } from '../engine/coach/weekly'
import type { MungerTendencyId } from '../engine/coach/munger-tendencies'
import { parseGeneratedMungerExample, type GeneratedMungerExample } from '../engine/mungerTraining'
import type { CoachSource } from './types'

/** Развёрнутые ответы с опорой на заметки считаются дольше обычных запросов. */
const LINE_TIMEOUT_MS = 45_000
const ANALYSIS_TIMEOUT_MS = 65_000
const CHAT_TIMEOUT_MS = 125_000
const AGENT_TIMEOUT_MS = 12_000
const MAX_HISTORY_TEXTS = 14
const MAX_HISTORY_TEXT_LENGTH = 1200

export interface CoachSettings {
  enabled: boolean
  push: boolean
  tone: 'soft' | 'direct' | 'hard'
  consent_at?: string | null
  pacing?: string | null
  pacing_at?: string | null
  /** Сервер умеет работать с заметками этого аккаунта. */
  notesAvailable: boolean
  /** Когда человек разрешил Наставнику читать заметки и личные записи; null — не разрешал. */
  notesConsentAt: string | null
  /** Вести «Карту личности» в Obsidian. */
  personaMap: boolean
}

export type CoachSettingsPatch = Partial<CoachSettings> & { notesConsent?: boolean }

export interface CoachLineResult {
  text: string
  lever: Lever | null
}

export interface CoachThoughtResult {
  crisis: boolean
  distortions?: string[]
  payoff?: string
  counter?: string
  action?: {
    text: string
    minutes: number
  }
}

export class CoachError extends Error {
  constructor(
    readonly code: string,
    readonly status: number = 0,
  ) {
    super(code)
    this.name = 'CoachError'
  }
}

function combineSignals(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  if (!signal) return timeoutSignal
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSignal, signal])
  }
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  timeoutSignal.addEventListener('abort', onAbort, { once: true })
  signal.addEventListener('abort', onAbort, { once: true })
  return controller.signal
}

export async function coachRequest<T>(
  token: string,
  path: string,
  method = 'GET',
  body?: unknown,
  timeoutMs = 12_000,
  signal?: AbortSignal,
): Promise<T | null> {
  let response: Response
  try {
    response = await fetch(apiUrl(`/api/telegram/coach/${path}`), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: combineSignals(timeoutMs, signal),
      cache: 'no-store',
    })
  } catch (err: unknown) {
    if (signal?.aborted) {
      throw new CoachError('coach-aborted', 499)
    }
    throw new CoachError('coach-unavailable', 503)
  }

  if (response.status === 204) {
    return null
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    if (response.ok) return null
    throw new CoachError('coach-bad-output', 502)
  }

  if (!response.ok) {
    const code =
      typeof json === 'object' && json !== null && 'error' in json && typeof json.error === 'string'
        ? json.error
        : `http-${response.status}`
    throw new CoachError(code, response.status)
  }

  return json as T
}

export const defaultCoachSettings: CoachSettings = {
  enabled: false,
  push: false,
  tone: 'direct',
  consent_at: null,
  pacing: null,
  pacing_at: null,
  notesAvailable: false,
  notesConsentAt: null,
  personaMap: false,
}

/** Согласие действует, только пока сервер подтверждает доступ к заметкам, а карта личности — только при согласии. */
function normalizeSettings(raw: Partial<CoachSettings> | null | undefined): CoachSettings {
  const notesAvailable = raw?.notesAvailable === true
  const consent = raw?.notesConsentAt
  const notesConsentAt = notesAvailable && typeof consent === 'string' && consent.trim() ? consent : null
  return {
    ...defaultCoachSettings,
    ...raw,
    notesAvailable,
    notesConsentAt,
    personaMap: notesConsentAt !== null && raw?.personaMap === true,
  }
}

export async function getCoachSettings(token: string): Promise<CoachSettings> {
  return normalizeSettings((await coachRequest<{ settings?: Partial<CoachSettings> }>(token, 'settings', 'GET'))?.settings)
}

export async function saveCoachSettings(settings: CoachSettingsPatch, token: string): Promise<CoachSettings> {
  const res = await coachRequest<{ settings?: Partial<CoachSettings> }>(token, 'settings', 'PUT', settings)
  // Без подтверждения сервера нельзя считать, что согласие записано или отозвано.
  if (!res?.settings) throw new CoachError('coach-bad-output', 502)
  return normalizeSettings(res.settings)
}

function parseSources(value: unknown): CoachSource[] | undefined {
  if (!Array.isArray(value)) return undefined
  const filled = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
  const sources: CoachSource[] = []
  for (const item of value as unknown[]) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    if (raw.kind === 'note' && filled(raw.vault) && filled(raw.path)) sources.push({ kind: 'note', vault: raw.vault, path: raw.path })
    else if (raw.kind === 'stride' && filled(raw.table) && filled(raw.id)) sources.push({ kind: 'stride', table: raw.table, id: raw.id })
  }
  return sources.length > 0 ? sources : undefined
}

function withParsedSources<T extends { sources?: CoachSource[] }>(result: T | null): T | null {
  return result?.sources ? { ...result, sources: parseSources(result.sources) } : result
}

export async function deleteCoachSettings(token: string): Promise<void> {
  await coachRequest<{ ok: boolean }>(token, 'settings', 'DELETE')
}

export async function updateCoachState(
  pacing: string | null,
  token: string,
  riskWindows?: readonly ServerRiskWindow[],
): Promise<void> {
  await coachRequest<void>(token, 'state', 'PUT', {
    pacing,
    ...(riskWindows !== undefined ? { riskWindows } : {}),
  })
}

export async function fetchCoachLine(brief: CoachBriefV1, token: string): Promise<CoachLineResult | null> {
  return coachRequest<CoachLineResult>(token, 'line', 'POST', { brief }, LINE_TIMEOUT_MS)
}

export async function fetchCoachThought(
  thought: string,
  token: string,
  signal?: AbortSignal,
): Promise<CoachThoughtResult | null> {
  return coachRequest<CoachThoughtResult>(token, 'thought', 'POST', { thought }, ANALYSIS_TIMEOUT_MS, signal)
}

export interface CoachInsightsResult {
  cards: WeeklyInsightCard[]
  sources?: CoachSource[]
}

export async function fetchCoachInsights(
  week: string,
  brief: WeeklyBriefV1,
  token: string,
  signal?: AbortSignal,
): Promise<CoachInsightsResult | null> {
  return withParsedSources(
    await coachRequest<CoachInsightsResult>(token, 'insights', 'POST', { week, brief }, ANALYSIS_TIMEOUT_MS, signal),
  )
}

export interface CoachClientEvent {
  event:
    | 'nudge_shown'
    | 'nudge_action'
    | 'nudge_dismissed'
    | 'nudge_outcome'
    | 'line_shown'
    | 'bridge_applied'
    | 'bridge_undone'
    | 'bridge_dismissed'
  lever?: Lever | null
  pacing?: string | null
  tone?: 'soft' | 'direct' | 'hard'
  slot?: 'morning' | 'day' | 'evening' | 'night'
  source?: 'ai' | 'local'
  outcome?: string | null
}

/** Обезличенная телеметрия кликов/показов Наставника (fire-and-forget, 0 ПДн). */
export async function sendCoachEvent(event: CoachClientEvent, token: string): Promise<void> {
  try {
    await coachRequest<void>(token, 'events', 'POST', event, 5_000)
  } catch {
    // Телеметрия никогда не прерывает работу пользователя
  }
}

export interface CoachLapseInput {
  whatHappened: string
  triggers?: string
  thoughts?: string
  feelings?: string
  whatHelped?: string
}

export interface CoachLapseResult {
  crisis: boolean
  chain?: string[]
  breakPoint?: string
  barrier?: string
}

export async function fetchCoachLapseAnalysis(
  input: CoachLapseInput,
  token: string,
  signal?: AbortSignal,
): Promise<CoachLapseResult | null> {
  return coachRequest<CoachLapseResult>(token, 'lapse', 'POST', input, ANALYSIS_TIMEOUT_MS, signal)
}

export interface SuggestedHabitDraft {
  title: string
  mini: string
  full: string
  anchor: string
  fallback: string
  time: string
}

export interface CoachSuggestHabitsResult {
  crisis: boolean
  habits: SuggestedHabitDraft[]
}

export async function fetchHabitSuggestions(
  goalTitle: string,
  token: string,
  signal?: AbortSignal,
): Promise<CoachSuggestHabitsResult | null> {
  return coachRequest<CoachSuggestHabitsResult>(token, 'suggest-habits', 'POST', { goalTitle }, ANALYSIS_TIMEOUT_MS, signal)
}

export interface CoachChatMessage {
  role: 'user' | 'assistant'
  text: string
}

export interface CoachThoughtPayload {
  date: string
  situation: string
  automaticThought: string
  emotions: string
  evidenceFor?: string
  evidenceAgainst?: string
  balancedThought?: string
  distortions?: string[]
}

export interface CoachChatResult {
  crisis: boolean
  crisisLevel?: 'none' | 'direct' | 'trajectory_high'
  reply?: string
  proposals?: AiBridgeProposal[]
  widgets?: ChatWidgetSpec[]
  memoryNote?: { category: CoachMemoryCategory; text: string } | null
  memoryUpdates?: CoachMemoryUpdate[]
  /** Заметки и записи, на которые опирался ответ. */
  sources?: CoachSource[]
  /** К какому вопросу Наставник предложил вернуться позже. */
  followUp?: CoachFollowUp | null
}

export interface CoachFollowUp {
  question: string
  when: 'tonight' | 'tomorrow' | 'later'
}

function isFollowUp(value: unknown): value is CoachFollowUp {
  if (!value || typeof value !== 'object') return false
  const raw = value as Partial<CoachFollowUp>
  return (
    typeof raw.question === 'string' &&
    raw.question.trim().length > 0 &&
    (raw.when === 'tonight' || raw.when === 'tomorrow' || raw.when === 'later')
  )
}

export interface CoachChatTurnParams {
  message: string
  history: CoachChatMessage[]
  brief?: CoachBriefV1 | null
  snapshot?: ChatSnapshotV2 | null
  clinicalContext?: ClinicalContextV1 | null
  thoughtContext?: CoachThoughtPayload | null
  /** На чём остановились в прошлой сессии — только для первой реплики новой. */
  previousSession?: { daysAgo: number; text: string }
  /** Вопрос Наставника, на который отвечает человек. */
  openLoop?: { question: string; daysAgo: number }
}

/**
 * Что уходит на сервер в одной реплике: только законченные пары «вопрос — ответ» и обезличенный
 * клинический контекст. Личные записи сервер берёт сам и только при согласии на заметки.
 */
export function chatPayload(params: CoachChatTurnParams) {
  const history: CoachChatMessage[] = []
  const filled = (m: CoachChatMessage | undefined): m is CoachChatMessage =>
    m !== undefined && typeof m.text === 'string' && m.text.trim().length > 0
  for (let i = 1; i < params.history.length; i++) {
    const question = params.history[i - 1]
    const answer = params.history[i]
    if (question?.role !== 'user' || answer?.role !== 'assistant' || !filled(question) || !filled(answer)) continue
    history.push(
      { role: 'user', text: question.text.trim().slice(0, MAX_HISTORY_TEXT_LENGTH) },
      { role: 'assistant', text: answer.text.trim().slice(0, MAX_HISTORY_TEXT_LENGTH) },
    )
  }
  const base = { ...params, history: history.slice(-MAX_HISTORY_TEXTS), historyScope: 'standard' as const }
  const context = params.clinicalContext
  if (!context) return base
  return {
    ...base,
    clinicalContext: {
      v: context.v,
      mode: context.mode,
      cbtStage: context.cbtStage,
      jitaiModule: context.jitaiModule,
      pathway: context.pathway,
      responseBudget: {
        maxSentencesHint: context.responseBudget.maxSentencesHint,
        preferInteractiveWidget: context.responseBudget.preferInteractiveWidget,
      },
      resilience: {
        cleanDays: context.resilience.cleanDays,
        totalDays: context.resilience.totalDays,
        ratioPct: context.resilience.ratioPct,
        hasLapseHistory: context.resilience.hasLapseHistory,
      },
    },
  }
}

export async function sendCoachChatTurn(
  params: CoachChatTurnParams,
  token: string,
  signal?: AbortSignal,
): Promise<CoachChatResult | null> {
  return withParsedSources(
    await coachRequest<CoachChatResult>(token, 'chat', 'POST', chatPayload(params), CHAT_TIMEOUT_MS, signal),
  )
}

/**
 * Потоковый запрос к живому КПТ-психологу (SSE).
 * Принимает `onDelta` для посимвольной/пословной печати ответа;
 * в случае JSON-ответа (кризис или фоллбэк) возвращает результат напрямую.
 */
export async function streamCoachChatTurn(
  params: CoachChatTurnParams,
  token: string,
  onDelta: (delta: string, reset?: boolean) => void,
  signal?: AbortSignal,
): Promise<CoachChatResult | null> {
  let response: Response
  try {
    response = await fetch(apiUrl('/api/telegram/coach/chat'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...chatPayload(params), stream: true }),
      signal: combineSignals(CHAT_TIMEOUT_MS, signal),
      cache: 'no-store',
    })
  } catch {
    if (signal?.aborted) {
      throw new CoachError('coach-aborted', 499)
    }
    throw new CoachError('coach-unavailable', 503)
  }

  const ctype = response.headers.get('content-type') ?? ''
  if (!ctype.includes('text/event-stream')) {
    if (response.status === 204) return null
    let json: unknown
    try {
      json = await response.json()
    } catch {
      if (response.ok) return null
      throw new CoachError('coach-bad-output', 502)
    }
    if (!response.ok) {
      const code =
        typeof json === 'object' && json !== null && 'error' in json && typeof json.error === 'string'
          ? json.error
          : `http-${response.status}`
      throw new CoachError(code, response.status)
    }
    return withParsedSources(json as CoachChatResult)
  }

  const reader = response.body?.getReader()
  if (!reader) return null

  const decoder = new TextDecoder()
  let buffer = ''
  let currentEvent = 'message'
  let finalResult: CoachChatResult | null = null

  const processBlock = (block: string) => {
    const lines = block.split('\n')
    let eventName = currentEvent
    const dataLines: string[] = []
    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '')
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim())
      }
    }
    if (dataLines.length === 0) return
    const payloadStr = dataLines.join('\n')
    let parsed: unknown
    try {
      parsed = JSON.parse(payloadStr)
    } catch {
      return
    }
    if (!parsed || typeof parsed !== 'object') return
    const obj = parsed as Record<string, unknown>

    if (eventName === 'reset') {
      onDelta('', true)
      return
    }
    if (eventName === 'delta' && typeof obj.delta === 'string') {
      onDelta(obj.delta)
    } else if (eventName === 'done') {
      finalResult = {
        crisis: Boolean(obj.crisis),
        sources: parseSources(obj.sources),
        ...(obj.crisisLevel === 'none' || obj.crisisLevel === 'direct' || obj.crisisLevel === 'trajectory_high'
          ? { crisisLevel: obj.crisisLevel }
          : {}),
        ...(typeof obj.reply === 'string' ? { reply: obj.reply } : {}),
        ...(Array.isArray(obj.proposals) ? { proposals: obj.proposals as AiBridgeProposal[] } : {}),
        ...(Array.isArray(obj.widgets) ? { widgets: obj.widgets as ChatWidgetSpec[] } : {}),
        ...(obj.memoryNote && typeof obj.memoryNote === 'object'
          ? { memoryNote: obj.memoryNote as { category: CoachMemoryCategory; text: string } }
          : { memoryNote: null }),
        ...(Array.isArray(obj.memoryUpdates) ? { memoryUpdates: obj.memoryUpdates as CoachMemoryUpdate[] } : {}),
        followUp: isFollowUp(obj.followUp) ? obj.followUp : null,
      }
    } else if (eventName === 'error') {
      const code = typeof obj.error === 'string' ? obj.error : 'coach-unavailable'
      const status = typeof obj.status === 'number' ? obj.status : 503
      throw new CoachError(code, status)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let sepIdx = buffer.indexOf('\n\n')
    while (sepIdx !== -1) {
      const block = buffer.slice(0, sepIdx)
      buffer = buffer.slice(sepIdx + 2)
      if (block.trim()) processBlock(block)
      sepIdx = buffer.indexOf('\n\n')
    }
  }
  if (buffer.trim()) {
    processBlock(buffer)
  }

  return finalResult
}

export interface CoachMonthlyResult {
  month: string
  letter: string
  sources?: CoachSource[]
}

export async function fetchCoachMonthly(
  month: string,
  brief: MonthlyBriefV1,
  token: string,
  signal?: AbortSignal,
): Promise<CoachMonthlyResult | null> {
  return withParsedSources(
    await coachRequest<CoachMonthlyResult>(token, 'monthly', 'POST', { month, brief }, ANALYSIS_TIMEOUT_MS, signal),
  )
}

/** Что «стол» Наставника показывает на «Сегодня». */
export async function fetchAgentState(token: string, signal?: AbortSignal): Promise<AgentState | null> {
  return coachRequest<AgentState>(token, 'agent/state', 'GET', undefined, 10_000, signal)
}

export type AgentFeedback =
  | { type: 'loop_shown' | 'loop_answered' | 'loop_dismissed' | 'loop_reopened'; loopId: string }
  | { type: 'action_applied' | 'action_dismissed' | 'action_undone'; actionId: string }
  | { type: 'weekly_brief_dismiss'; weekKey: string }

/** Сообщить серверу, что стало с подсказкой. Ошибка сети не мешает работе: возвращается null. */
export async function sendAgentFeedback(feedback: AgentFeedback, token: string): Promise<AgentState | null> {
  try {
    const res = await coachRequest<{ state?: AgentState | null }>(token, 'agent/feedback', 'POST', feedback, AGENT_TIMEOUT_MS)
    return res?.state ?? null
  } catch {
    return null
  }
}

export interface AgentDecisionInput {
  title: string
  chosenOption: string
  alternatives: string[]
  rationale: string
  premortemRisk: string
  expectedOutcome: string
  reviewDays: 14 | 30
}

/** Записать решение в «Дневник решений»; true — сервер подтвердил запись. */
export async function saveAgentDecision(input: AgentDecisionInput, token: string): Promise<boolean> {
  try {
    const res = await coachRequest<{ decision?: unknown }>(token, 'agent/decisions', 'POST', input, AGENT_TIMEOUT_MS)
    return Boolean(res?.decision)
  } catch {
    return false
  }
}

/** Requests a fictional example using only the chosen Munger tendency ID, never personal diary text. */
export async function fetchCoachDistortionExercise(
  tendencyId: MungerTendencyId,
  token: string,
  signal?: AbortSignal,
): Promise<GeneratedMungerExample | null> {
  const result = await coachRequest<{ exercise?: unknown }>(
    token,
    'distortion-exercise',
    'POST',
    { tendencyId },
    ANALYSIS_TIMEOUT_MS,
    signal,
  )
  return parseGeneratedMungerExample(result?.exercise)
}
