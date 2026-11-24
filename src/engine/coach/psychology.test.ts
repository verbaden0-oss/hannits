import { describe, expect, it } from 'vitest'
import { analyzePsychology } from './psychology'

const BASE_INPUT = {
  today: '2026-11-21',
  pacing: 'steady' as const,
  habits: [],
  checkins: [],
  tasks: [],
  goals: [],
  thoughts: [],
  urges: [],
  copingCardsCount: 1,
  riskWindows: [],
  memory: [],
}

describe('analyzePsychology', () => {
  it('returns momentum_celebration with empty signals', () => {
    const res = analyzePsychology(BASE_INPUT)
    expect(res.topDistortions).toEqual([])
    expect(res.contradictions).toEqual([])
    expect(res.recommendedTactic).toBe('momentum_celebration')
    expect(res.reframedThoughtsCount).toBe(0)
    expect(res.factSeeds).toEqual([])
  })

  it('weights recent cognitive distortions higher and recommends cognitive_reframe', () => {
    const res = analyzePsychology({
      ...BASE_INPUT,
      thoughts: [
        { date: '2026-11-20', distortions: ['catastrophizing'], hasBalancedThought: true },
        { date: '2026-11-18', distortions: ['catastrophizing', 'mindReading'], hasBalancedThought: true },
        { date: '2026-10-01', distortions: ['labeling'], hasBalancedThought: true },
      ],
    })
    expect(res.topDistortions[0]).toEqual({ id: 'catastrophizing', count: 4 })
    expect(res.recentThoughtsCount).toBe(2)
    expect(res.reframedThoughtsCount).toBe(2)
    expect(res.recommendedTactic).toBe('cognitive_reframe')
    expect(res.factSeeds.some((s) => s.id === 'psych:dist:catastrophizing')).toBe(true)
    expect(res.factSeeds.some((s) => s.id === 'psych:pattern:reframe-boost')).toBe(true)
  })

  it('detects high_urge_no_coping contradiction and selects implementation_intention', () => {
    const res = analyzePsychology({
      ...BASE_INPUT,
      copingCardsCount: 0,
      urges: [{ date: '2026-11-21', intensity: 8, hour: 21 }],
    })
    expect(res.contradictions).toContain('high_urge_no_coping')
    expect(res.recommendedTactic).toBe('implementation_intention')
  })

  it('detects ambition_vs_overload contradiction and selects micro_step', () => {
    const res = analyzePsychology({
      ...BASE_INPUT,
      pacing: 'overload',
      goals: [{ status: 'active' }, { status: 'active' }],
      tasks: [
        { status: 'open', postponedCount: 3 },
        { status: 'open', postponedCount: 2 },
      ],
    })
    expect(res.contradictions).toContain('ambition_vs_overload')
    expect(res.recommendedTactic).toBe('micro_step')
  })

  it('detects all_or_nothing_streak_drop and declared_evening_vs_risk contradictions', () => {
    const res = analyzePsychology({
      ...BASE_INPUT,
      habits: [{ id: 'h1', time: '21:00', archived: false }],
      checkins: [
        { habitId: 'h1', date: '2026-11-20', status: 'miss' },
        { habitId: 'h1', date: '2026-11-19', status: 'miss' },
      ],
      thoughts: [{ date: '2026-11-20', distortions: ['allOrNothing'] }],
      riskWindows: [{ startHour: 20 }],
      memory: [{ id: 'm1', category: 'like', text: 'Evening focus works best', source: 'chat' }],
      eveningKeywords: ['evening'],
    })
    expect(res.contradictions).toContain('all_or_nothing_streak_drop')
    expect(res.contradictions).toContain('declared_evening_vs_risk')
    expect(res.recommendedTactic).toBe('contrast_reflection')
  })

  it('computes CBT therapy practiceCadence and identifies overdue recovery practices', () => {
    const res = analyzePsychology({
      ...BASE_INPUT,
      thoughts: [{ date: '2026-11-14', distortions: ['chasingLosses'] }],
      urges: [{ date: '2026-11-20', intensity: 6 }],
      practiceHistory: [
        { date: '2026-11-16', practiceKey: 'casinoDeconstructor' },
        { date: '2026-11-20', practiceKey: 'halt' },
      ],
    })
    expect(res.practiceCadence).toBeDefined()
    expect(res.practiceCadence?.casinoDaysAgo).toBe(5)
    expect(res.practiceCadence?.distortionsDaysAgo).toBeNull()
    expect(res.practiceCadence?.thoughtDaysAgo).toBe(7)
    expect(res.practiceCadence?.haltDaysAgo).toBe(1)
    expect(res.practiceCadence?.duePractices).toContain('casinoDeconstructor')
    expect(res.practiceCadence?.duePractices).toContain('cognitiveDistortions')
    expect(res.practiceCadence?.duePractices).toContain('thought')
    expect(res.practiceCadence?.duePractices).not.toContain('halt')
  })
})
