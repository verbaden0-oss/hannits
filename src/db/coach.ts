/**
 * src/db/coach.ts — клиент API ИИ-Наставника.
 * Токены авторизации и запросы передаются строго в PocketBase-сессии.
 */

import type { Lever, ServerRiskWindow } from '../engine/coach'
import type { AiBridgeProposal, ChatWidgetSpec } from '../engine/coach/bridges'
import type { CoachBriefV1 } from '../engine/coach/brief'
import type { ChatSnapshotV2, CoachMemoryCategory, CoachMemoryUpdate } from '../engine/coach/chatContext'
import type { ClinicalContextV1 } from '../engine/coach/clinicalContext'
import type { MonthlyBriefV1 } from '../engine/coach/monthly'
import type { WeeklyBriefV1, WeeklyInsightCard } from '../engine/coach/weekly'
import type { MungerTendencyId } from '../engine/coach/munger-tendencies'
import { parseGeneratedMungerExample, type GeneratedMungerExample } from '../engine/mungerTraining'

export interface CoachSettings {
  enabled: boolean
  push: boolean
  tone: 'soft' | 'direct' | 'hard'
  consent_at?: string | null
  pacing?: string | null
  pacing_at?: string | null
}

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
    response = await fetch(`/api/telegram/coach/${path}`, {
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

export async function getCoachSettings(token: string): Promise<CoachSettings> {
  const res = await coachRequest<{ settings: CoachSettings }>(token, 'settings', 'GET')
  return (
    res?.settings ?? {
      enabled: false,
      push: false,
      tone: 'direct',
      consent_at: null,
      pacing: null,
      pacing_at: null,
    }
  )
}

export async function saveCoachSettings(settings: Partial<CoachSettings>, token: string): Promise<CoachSettings> {
  const res = await coachRequest<{ settings: CoachSettings }>(token, 'settings', 'PUT', settings)
  return (
    res?.settings ?? {
      enabled: Boolean(settings.enabled),
      push: Boolean(settings.push),
      tone: settings.tone ?? 'direct',
      consent_at: settings.consent_at ?? null,
      pacing: settings.pacing ?? null,
      pacing_at: null,
    }
  )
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
  return coachRequest<CoachLineResult>(token, 'line', 'POST', { brief }, 12_000)
}

export async function fetchCoachThought(
  thought: string,
  token: string,
  signal?: AbortSignal,
): Promise<CoachThoughtResult | null> {
  return coachRequest<CoachThoughtResult>(token, 'thought', 'POST', { thought }, 20_000, signal)
}

export interface CoachInsightsResult {
  cards: WeeklyInsightCard[]
}

export async function fetchCoachInsights(
  week: string,
  brief: WeeklyBriefV1,
  token: string,
  signal?: AbortSignal,
): Promise<CoachInsightsResult | null> {
  return coachRequest<CoachInsightsResult>(token, 'insights', 'POST', { week, brief }, 20_000, signal)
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
  return coachRequest<CoachLapseResult>(token, 'lapse', 'POST', input, 20_000, signal)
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
  return coachRequest<CoachSuggestHabitsResult>(token, 'suggest-habits', 'POST', { goalTitle }, 20_000, signal)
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
}

export interface CoachChatTurnParams {
  message: string
  history: CoachChatMessage[]
  brief?: CoachBriefV1 | null
  snapshot?: ChatSnapshotV2 | null
  clinicalContext?: ClinicalContextV1 | null
  thoughtContext?: CoachThoughtPayload | null
}

export async function sendCoachChatTurn(
  params: CoachChatTurnParams,
  token: string,
  signal?: AbortSignal,
): Promise<CoachChatResult | null> {
  return coachRequest<CoachChatResult>(token, 'chat', 'POST', params, 32_000, signal)
}

/**
 * Потоковый запрос к живому КПТ-психологу (SSE).
 * Принимает `onDelta` для посимвольной/пословной печати ответа;
 * в случае JSON-ответа (кризис или фоллбэк) возвращает результат напрямую.
 */
export async function streamCoachChatTurn(
  params: CoachChatTurnParams,
  token: string,
  onDelta: (delta: string) => void,
  signal?: AbortSignal,
): Promise<CoachChatResult | null> {
  let response: Response
  try {
    response = await fetch('/api/telegram/coach/chat', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...params, stream: true }),
      signal: combineSignals(38_000, signal),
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
    return json as CoachChatResult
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

    if (eventName === 'delta' && typeof obj.delta === 'string') {
      onDelta(obj.delta)
    } else if (eventName === 'done') {
      finalResult = {
        crisis: Boolean(obj.crisis),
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
}

export async function fetchCoachMonthly(
  month: string,
  brief: MonthlyBriefV1,
  token: string,
  signal?: AbortSignal,
): Promise<CoachMonthlyResult | null> {
  return coachRequest<CoachMonthlyResult>(token, 'monthly', 'POST', { month, brief }, 25_000, signal)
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
    18_000,
    signal,
  )
  return parseGeneratedMungerExample(result?.exercise)
}
