import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/schema'
import { today } from '../engine/dates'
import { useDeviceStore } from './device'
import { useProfileStore } from './profile'
import { defaultRecoveryPlan, useRecoveryStore } from './recovery'
import { selectRankedCdTargets, useTherapyStore } from './therapy'
import { useCoachMemoryStore } from './coachMemory'

function resetTherapyAndRecovery() {
  useTherapyStore.setState({
    loaded: false,
    sessions: [],
    activeSessionId: null,
    activeMode: 'cbt_dialogue',
  })
  useRecoveryStore.setState({
    loaded: true,
    plan: { ...defaultRecoveryPlan, enabled: false },
    reviews: [],
    thoughts: [],
    urges: [],
  })
  useCoachMemoryStore.setState({ notes: [], chatTurns: [] })
  useDeviceStore.setState({ lastSurpriseAt: null, lastRollWon: false })
}

describe('useTherapyStore и анти-геймификация Опоры', () => {
  beforeEach(async () => {
    await db.delete()
    db.open()
    resetTherapyAndRecovery()
  })

  it('инициализирует caseFormulation, первую сессию и обновляет summary при добавлении реплик', async () => {
    await useTherapyStore.getState().load()
    const state1 = useTherapyStore.getState()
    expect(state1.loaded).toBe(true)
    expect(state1.formulation.id).toBe('me')
    expect(state1.sessions.length).toBe(1)

    const urgeSessionId = await useTherapyStore.getState().startNewSession('urge_surfing')
    expect(useTherapyStore.getState().activeSessionId).toBe(urgeSessionId)
    expect(useTherapyStore.getState().activeMode).toBe('urge_surfing')

    await useTherapyStore.getState().appendTurn({
      id: 't-u1',
      role: 'user',
      text: 'Накрыло сильное желание отыграться после ссоры',
    })
    await useTherapyStore.getState().appendTurn({
      id: 't-a1',
      role: 'assistant',
      text: 'Давай переждём пик волны на 3 минуты и проверим цепочку триггера.',
    })

    await useTherapyStore.getState().startNewSession('cbt_dialogue')

    const session = useTherapyStore.getState().sessions.find((s) => s.id === urgeSessionId)
    expect(session?.turns.length).toBe(2)
    expect(session?.summary).toContain('Накрыло сильное желание')
  })

  it('поддерживает битемпоральные убеждения (resolveBelief проставляет invalidatedAt без удаления)', async () => {
    await useTherapyStore.getState().load()
    const { id } = await useTherapyStore.getState().upsertBelief({
      beliefKind: 'core',
      statement: 'Если я проиграл, то я неудачник',
      reframe: 'Проигрыш — факт действия, а не оценка личности',
      convictionPct: 80,
    })

    await useTherapyStore.getState().resolveBelief(id, 'core')
    const belief = useTherapyStore.getState().formulation.coreBeliefs.find((b) => b.id === id)
    expect(belief).toBeDefined()
    expect(typeof belief?.invalidatedAt).toBe('string')
  })

  it('ведет CD Memory, шкалу G-SAS и путь Блащинского', async () => {
    await useTherapyStore.getState().load()
    await useTherapyStore.getState().setPathway('emotional')
    await useTherapyStore.getState().recordGsasScore(24, today())
    await useTherapyStore.getState().recordDistortionObservation({
      distortionId: 'gamblers_fallacy',
      grcsDomain: 'predictive_control',
      triggerQuote: 'После пяти красных точно выпадет чёрное',
      severity: 4,
      technique: 'rng_simulator',
      convictionDrop: 25,
    })

    const state = useTherapyStore.getState()
    expect(state.formulation.pathway).toBe('emotional')
    expect(state.formulation.gsasHistory?.at(-1)?.score).toBe(24)
    const ranked = selectRankedCdTargets(state.formulation)
    expect(ranked.length).toBe(1)
    expect(ranked[0].distortionId).toBe('gamblers_fallacy')
  })

  it('отключает случайную награду rollSurprise в afterCheckin, если включена Опора', async () => {
    await useProfileStore.getState().load()
    useRecoveryStore.setState({
      plan: { ...defaultRecoveryPlan, enabled: true },
    })

    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.01)
    try {
      const { afterCheckin } = await import('./habits')
      await afterCheckin(today())
      expect(useDeviceStore.getState().lastSurpriseAt).toBeNull()
      expect(useDeviceStore.getState().lastRollWon).toBe(false)
    } finally {
      randomSpy.mockRestore()
    }
  })
})
