/** О чём говорили в прошлый раз: короткая строка над пустым чатом. Чистая функция. */

import type { TherapySession } from '../../db/types'
import type { DateString } from '../dates'

const MAX_DAYS = 30
const MAX_LENGTH = 180
const DAY_MS = 86_400_000

export interface PreviousSession {
  daysAgo: number
  text: string
}

function clip(value: string | null | undefined): string | null {
  const text = value?.trim()
  if (!text) return null
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text
}

function lastAnswer(session: TherapySession): string | null {
  for (let i = session.turns.length - 1; i >= 0; i--) {
    const text = session.turns[i].role === 'assistant' ? clip(session.turns[i].text) : null
    if (text) return text
  }
  return null
}

export function selectPreviousSession(
  sessions: readonly TherapySession[],
  activeSessionId: string | null,
  today: DateString,
  /** wireSafe — строка для отправки на сервер: только ответ Наставника, без резюме со словами человека. */
  { wireSafe = false }: { wireSafe?: boolean } = {},
): PreviousSession | null {
  let latest: TherapySession | null = null
  for (const session of sessions) {
    if (session.id === activeSessionId || session.archived) continue
    if (latest === null || session.updatedAt > latest.updatedAt) latest = session
  }
  if (!latest) return null
  const daysAgo = Math.max(0, Math.round((Date.parse(`${today}T00:00:00`) - Date.parse(latest.updatedAt)) / DAY_MS))
  if (!Number.isFinite(daysAgo) || daysAgo > MAX_DAYS) return null
  const text = wireSafe ? lastAnswer(latest) : (clip(latest.summary) ?? clip(latest.keyInsights?.[0]) ?? lastAnswer(latest))
  return text ? { daysAgo, text } : null
}
