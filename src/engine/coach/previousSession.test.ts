import { describe, expect, it } from 'vitest'
import type { TherapySession } from '../../db/types'
import { inferChatMode } from './chatMode'
import { selectPreviousSession } from './previousSession'

const session = (id: string, updatedAt: string, patch: Partial<TherapySession> = {}): TherapySession => ({
  id, title: id, mode: 'cbt_dialogue', startedAt: updatedAt, updatedAt,
  turns: [{ id: 'u', role: 'user', text: 'private words' }, { id: 'a', role: 'assistant', text: 'answer' }],
  ...patch,
} as TherapySession)

describe('selectPreviousSession', () => {
  const today = '2026-11-17'

  it('берёт последнюю беседу, кроме открытой и архивных', () => {
    const list = [
      session('old', '2026-11-10T10:00:00', { summary: 'old' }),
      session('last', '2026-11-15T10:00:00', { summary: 'last' }),
      session('archived', '2026-11-16T10:00:00', { archived: true }),
      session('open', '2026-11-17T10:00:00'),
    ]
    expect(selectPreviousSession(list, 'open', today)?.text).toBe('last')
  })

  it('на сервер уходит только ответ Наставника, без резюме', () => {
    const list = [session('s', '2026-11-16T10:00:00', { summary: 'private summary' })]
    expect(selectPreviousSession(list, null, today, { wireSafe: true })?.text).toBe('answer')
  })

  it('старше месяца не вспоминает', () => {
    expect(selectPreviousSession([session('s', '2026-10-01T10:00:00')], null, today)).toBeNull()
  })
})

describe('inferChatMode', () => {
  const patterns = [{ mode: 'urge_surfing' as const, pattern: /urge/i }, { mode: 'checkin' as const, pattern: /day/i }]

  it('первое совпадение побеждает, разбор мысли — всегда диалог', () => {
    expect(inferChatMode('urge all day', false, patterns)).toBe('urge_surfing')
    expect(inferChatMode('my day', false, patterns)).toBe('checkin')
    expect(inferChatMode('hello', false, patterns)).toBe('cbt_dialogue')
    expect(inferChatMode('urge', true, patterns)).toBe('cbt_dialogue')
  })
})
