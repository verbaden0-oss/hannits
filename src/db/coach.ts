/**
 * src/db/coach.ts — клиент API ИИ-Наставника.
 * Токены авторизации и запросы передаются строго в PocketBase-сессии.
 */

import type { Lever, ServerRiskWindow } from '../engine/coach'
import type { CoachBriefV1 } from '../engine/coach/brief'
import type { WeeklyBriefV1, WeeklyInsightCard } from '../engine/coach/weekly'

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
  event: 'nudge_shown' | 'nudge_action' | 'nudge_dismissed' | 'nudge_outcome' | 'line_shown'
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
