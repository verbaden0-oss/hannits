import { describe, expect, it } from 'vitest'
import { selectAgentDesk, type AgentDeskInput, type AgentLoop, type AgentState } from './agentDesk'

const DAY = 86_400_000
const NOW = 100 * DAY

const loop: AgentLoop = {
  id: 'l1', question: 'question', source: 'chat', private: false,
  createdAt: NOW - DAY, notBefore: NOW - 1, firstShownAt: null, expiresAt: NOW + 5 * DAY, daysAgo: 1,
}
const instrument = (id: string) => ({ id, title: id, reason: 'reason', ctaLabel: 'cta', action: { kind: 'create_task' as const, title: id, date: null } })
const state: AgentState = {
  enabled: true, updatedAt: '', situationSummary: '', surface: { kind: 'focus', body: 'body' }, loop,
  instruments: [instrument('a'), instrument('b'), instrument('c')], autoActions: [],
}
const input = (patch: Partial<AgentDeskInput> = {}): AgentDeskInput => ({
  agentState: state, nowMs: NOW, afterLapse: false, urgentActive: false,
  dismissedLoopIds: new Set(), dismissedActionIds: new Set(), appliedAutoActions: [], ...patch,
})

describe('selectAgentDesk', () => {
  it('сначала незакрытый вопрос, не больше двух инструментов', () => {
    const desk = selectAgentDesk(input())
    expect(desk).toMatchObject({ mode: 'loop', body: 'question' })
    expect(desk?.instruments).toHaveLength(2)
  })

  it('уступает место срочной помощи и молчит, когда агент выключен', () => {
    expect(selectAgentDesk(input({ urgentActive: true }))).toBeNull()
    expect(selectAgentDesk(input({ agentState: { ...state, enabled: false } }))).toBeNull()
    expect(selectAgentDesk(input({ agentState: null }))).toBeNull()
  })

  it('вопрос исчезает, если скрыт, рано, истёк или показан больше двух суток назад', () => {
    const mode = (patch: Partial<AgentLoop>) => selectAgentDesk(input({ agentState: { ...state, loop: { ...loop, ...patch } } }))?.mode
    expect(selectAgentDesk(input({ dismissedLoopIds: new Set(['l1']) }))?.mode).toBe('surface')
    expect(mode({ notBefore: NOW + 1 })).toBe('surface')
    expect(mode({ expiresAt: NOW })).toBe('surface')
    expect(mode({ firstShownAt: NOW - 2 * DAY })).toBe('surface')
    expect(mode({ firstShownAt: NOW - DAY })).toBe('loop')
  })

  it('после срыва остаётся только бережная поддержка', () => {
    expect(selectAgentDesk(input({ afterLapse: true }))).toBeNull()
    const gentle: AgentState = { ...state, surface: { kind: 'gentle_support', body: 'body' } }
    expect(selectAgentDesk(input({ afterLapse: true, agentState: gentle }))).toMatchObject({ surfaceKind: 'gentle_support', instruments: [], loop: null })
  })
})
