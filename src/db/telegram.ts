import { apiUrl } from './apiBase'

/** Authenticated notification-service API. Bot credentials never enter the browser. */
export interface TelegramSettings {
  habits: boolean
  tasks: boolean
  daily: boolean
  commands: boolean
  dailyTime: string
  timezone: string
}
export interface TelegramStatus {
  configured: boolean
  initialized: boolean
  connected: boolean
  state: 'unlinked' | 'linked' | 'blocked' | 'auth-required'
  settings: TelegramSettings
  error: string | null
}
export interface TelegramLink extends TelegramStatus { link: string; expires: number }
export interface TelegramDelivery {
  kind: 'habit' | 'task' | 'daily' | 'other'
  state: 'sent' | 'skipped' | 'rate-limited' | 'uncertain' | 'blocked' | 'failed'
  at: number
  attempts: number
}
export interface TelegramHistory { items: TelegramDelivery[] }

export class TelegramError extends Error {
  constructor(readonly code: string) { super(code) }
}

export async function telegramRequest<T>(token: string, path: string, method = 'GET', body?: TelegramSettings): Promise<T> {
  let response: Response
  try {
    response = await fetch(apiUrl(`/api/telegram/${path}`), {
      method, headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000), cache: 'no-store',
    })
  } catch { throw new TelegramError('server-unavailable') }
  let json: unknown
  try { json = await response.json() } catch { throw new TelegramError('server-unavailable') }
  if (!response.ok) {
    const code = typeof json === 'object' && json !== null && 'error' in json && typeof json.error === 'string' ? json.error : 'server-unavailable'
    throw new TelegramError(code)
  }
  if (typeof json !== 'object' || json === null) throw new TelegramError('server-unavailable')
  return json as T
}
