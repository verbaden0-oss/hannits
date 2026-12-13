import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { formatAiName, getSlot, useCoachAiStore } from './coachAi'
import * as coachDb from '../db/coach'
import type { CoachBriefV1 } from '../engine/coach/brief'

const NO_NOTES = { notesAvailable: false, notesConsentAt: null, personaMap: false }

class MemoryStorage {
  private values = new Map<string, string>()
  get length() { return this.values.size }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
  key(index: number) { return [...this.values.keys()][index] ?? null }
  clear() { this.values.clear() }
}

describe('CoachAi State & Engine (#101)', () => {
  let storage: MemoryStorage

  beforeEach(() => {
    storage = new MemoryStorage()
    vi.stubGlobal('localStorage', storage)
    useCoachAiStore.setState({
      settings: null,
      line: null,
      pendingKey: null,
      dismissedSlot: null,
    })
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('formatAiName', () => {
    it('substitutes user name into {name} placeholder', () => {
      const text = '{name}, продолжай серию 5 дней.'
      expect(formatAiName(text, 'Дмитрий')).toBe('Дмитрий, продолжай серию 5 дней.')
    })

    it('cleanly removes {name}, when user name is empty and capitalizes next word', () => {
      const text = '{name}, продолжай серию 5 дней.'
      expect(formatAiName(text, '')).toBe('Продолжай серию 5 дней.')
      expect(formatAiName(text, undefined)).toBe('Продолжай серию 5 дней.')
      expect(formatAiName(text, '   ')).toBe('Продолжай серию 5 дней.')
    })

    it('cleanly removes trailing or standalone {name}', () => {
      expect(formatAiName('Отличный день, {name}!', '')).toBe('Отличный день!')
      expect(formatAiName('{name}', '')).toBe('')
    })
  })

  describe('getSlot', () => {
    it('maps hours to correct day slots', () => {
      expect(getSlot(0)).toBe('night')
      expect(getSlot(4)).toBe('night')
      expect(getSlot(5)).toBe('morning')
      expect(getSlot(11)).toBe('morning')
      expect(getSlot(12)).toBe('day')
      expect(getSlot(17)).toBe('day')
      expect(getSlot(18)).toBe('evening')
      expect(getSlot(23)).toBe('evening')
    })
  })

  describe('useCoachAiStore', () => {
    const sampleBrief: CoachBriefV1 = {
      v: 1,
      date: '2026-11-21',
      weekday: 6,
      hour: 10,
      slot: 'morning',
      tone: 'direct',
      pacing: 'steady',
      message: { kind: 'streakFreeze', streak: 5 },
      lever: 'lossAversion',
      action: null,
      facts: {
        plannedToday: 3,
        doneToday: 1,
        weekDone: 15,
        lastWeekDone: 20,
      },
      limits: {
        maxChars: 120,
        maxSentences: 2,
      },
    }

    it('does not request AI during night hours (00-05)', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachLine')
      useCoachAiStore.setState({ settings: { enabled: true, push: false, tone: 'direct', ...NO_NOTES } })

      const nightBrief: CoachBriefV1 = { ...sampleBrief, hour: 3 }
      await useCoachAiStore.getState().ensureLine(nightBrief, 'test-token', 'Дмитрий')

      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('does not request AI when settings are disabled', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachLine')
      useCoachAiStore.setState({ settings: { enabled: false, push: false, tone: 'direct', ...NO_NOTES } })

      await useCoachAiStore.getState().ensureLine(sampleBrief, 'test-token', 'Дмитрий')

      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('does not request AI when token is missing', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachLine')
      useCoachAiStore.setState({ settings: { enabled: true, push: false, tone: 'direct', ...NO_NOTES } })

      await useCoachAiStore.getState().ensureLine(sampleBrief, null, 'Дмитрий')

      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('fetches line from API, formats name and caches result', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachLine').mockResolvedValue({
        text: '{name}, держи серию 5 дней.',
        lever: 'lossAversion',
      })
      useCoachAiStore.setState({ settings: { enabled: true, push: false, tone: 'direct', ...NO_NOTES } })

      await useCoachAiStore.getState().ensureLine(sampleBrief, 'valid-token', 'Дмитрий')

      expect(fetchSpy).toHaveBeenCalledTimes(1)
      const line = useCoachAiStore.getState().line
      expect(line).not.toBeNull()
      expect(line?.text).toBe('Дмитрий, держи серию 5 дней.')
      expect(line?.lever).toBe('lossAversion')

      // Повторный вызов не запрашивает сеть снова
      await useCoachAiStore.getState().ensureLine(sampleBrief, 'valid-token', 'Дмитрий')
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('disables coach, resets settings and clears cache on disableCoach', async () => {
      const deleteSpy = vi.spyOn(coachDb, 'deleteCoachSettings').mockResolvedValue(undefined)
      useCoachAiStore.setState({
        settings: { enabled: true, push: true, tone: 'hard', ...NO_NOTES },
        line: {
          date: '2026-11-21',
          slot: 'morning',
          key: 'some-key',
          text: 'Текст',
          lever: null,
        },
      })

      await useCoachAiStore.getState().disableCoach('valid-token')

      expect(deleteSpy).toHaveBeenCalledWith('valid-token')
      expect(useCoachAiStore.getState().settings?.enabled).toBe(false)
      expect(useCoachAiStore.getState().line).toBeNull()
    })

    it('tracks dismissed nudge slot state', () => {
      const store = useCoachAiStore.getState()
      expect(store.isNudgeDismissed('2026-11-21:morning')).toBe(false)

      store.dismissNudge('2026-11-21:morning')
      expect(useCoachAiStore.getState().isNudgeDismissed('2026-11-21:morning')).toBe(true)
      expect(useCoachAiStore.getState().isNudgeDismissed('2026-11-21:day')).toBe(false)
    })

    it('records local lever outcomes on impression, action, dismiss, and 1h habit checkin (#108)', () => {
      const sendSpy = vi.spyOn(coachDb, 'sendCoachEvent').mockResolvedValue(undefined)
      useCoachAiStore.getState().reset()
      useCoachAiStore.setState({ settings: { enabled: true, push: false, tone: 'direct', ...NO_NOTES } })

      const t0 = 1_700_000_000_000
      useCoachAiStore.getState().recordImpression(
        { slotKey: '2026-11-21:evening', lever: 'lossAversion', pacing: 'steady', tone: 'direct', slot: 'evening', source: 'ai', habitId: 'h1' },
        'valid-token',
        t0,
      )
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ event: 'nudge_shown', lever: 'lossAversion' }), 'valid-token')

      // Checkin within 60 min counts as a win
      useCoachAiStore.getState().recordHabitCheckinOutcome('h1', t0 + 15 * 60_000)
      expect(useCoachAiStore.getState().outcomes.lossAversion).toEqual({ wins: 1, trials: 1 })
      expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ event: 'nudge_outcome', outcome: 'completed_1h' }), 'valid-token')

      // New impression dismissed counts as trial without win
      useCoachAiStore.getState().recordImpression(
        { slotKey: '2026-11-22:morning', lever: 'futurePacing', pacing: 'steady', tone: 'direct', slot: 'morning', source: 'local' },
        'valid-token',
        t0 + 86_400_000,
      )
      useCoachAiStore.getState().recordNudgeDismiss('2026-11-22:morning', 'valid-token')
      expect(useCoachAiStore.getState().outcomes.futurePacing).toEqual({ wins: 0, trials: 1 })
      expect(useCoachAiStore.getState().isNudgeDismissed('2026-11-22:morning')).toBe(true)

      // Expired impression (> 60 min) does not count
      useCoachAiStore.getState().recordImpression(
        { slotKey: '2026-11-23:morning', lever: 'patternExposure', pacing: 'steady', tone: 'direct', slot: 'morning', source: 'ai', habitId: 'h2' },
        'valid-token',
        t0 + 2 * 86_400_000,
      )
      useCoachAiStore.getState().recordHabitCheckinOutcome('h2', t0 + 2 * 86_400_000 + 61 * 60_000)
      expect(useCoachAiStore.getState().outcomes.patternExposure).toBeUndefined()
    })
  })
})
