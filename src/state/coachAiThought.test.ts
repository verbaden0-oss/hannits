import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  acceptThoughtConsent,
  hasThoughtConsent,
  THOUGHT_CONSENT_KEY,
  useCoachAiStore,
} from './coachAi'
import * as coachDb from '../db/coach'
import { DISTORTIONS, isDistortionId, toggleDistortion } from '../engine/coach/distortions'
import { detectCrisis } from '../engine/coach/crisis'
import { ru } from '../content/ru'

const NO_NOTES = { notesAvailable: false, notesConsentAt: null, personaMap: false }

class MemoryStorage {
  private values = new Map<string, string>()
  get length() {
    return this.values.size
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  clear() {
    this.values.clear()
  }
}

describe('Thought AI & Crisis Guard (#102)', () => {
  let storage: MemoryStorage

  beforeEach(() => {
    storage = new MemoryStorage()
    vi.stubGlobal('localStorage', storage)
    useCoachAiStore.setState({
      settings: {
        enabled: true,
        push: false,
        tone: 'direct',
        ...NO_NOTES,
      },
      hasThoughtConsent: false,
    })
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('Согласие на разбор мысли (Уровень 2)', () => {
    it('по умолчанию согласие отсутствует', () => {
      expect(hasThoughtConsent()).toBe(false)
      expect(useCoachAiStore.getState().hasThoughtConsent).toBe(false)
    })

    it('сохраняет согласие и записывает его в localStorage', () => {
      acceptThoughtConsent()
      expect(hasThoughtConsent()).toBe(true)

      useCoachAiStore.getState().setThoughtConsent(true)
      expect(useCoachAiStore.getState().hasThoughtConsent).toBe(true)
      expect(storage.getItem(THOUGHT_CONSENT_KEY)).toBe('true')
    })
  })

  describe('Кризисный фильтр (detectCrisis)', () => {
    it('блокирует сетевой запрос и возвращает crisis: true при суицидальных маркерах', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachThought')

      const result = await useCoachAiStore
        .getState()
        .analyzeThought('Мне кажется, лучше бы меня не было', 'test-token')

      expect(result).toEqual({ crisis: true })
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('фраза «Вскрыть мысль» или обычная тревожная мысль не считается кризисной', () => {
      expect(detectCrisis('Вскрыть мысль', ru.coachAi.lexicon.crisis)).toBe(false)
      expect(detectCrisis('Я всё испортил и ничего не успеваю', ru.coachAi.lexicon.crisis)).toBe(false)
    })
  })

  describe('analyzeThought', () => {
    it('не вызывает сеть, если нет токена сессии', async () => {
      const fetchSpy = vi.spyOn(coachDb, 'fetchCoachThought')

      const result = await useCoachAiStore
        .getState()
        .analyzeThought('Ничего не успеваю сделать вовремя', null)

      expect(result).toBeNull()
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('успешно вызывает fetchCoachThought и возвращает результат', async () => {
      const mockResult: coachDb.CoachThoughtResult = {
        crisis: false,
        distortions: ['catastrophizing', 'allOrNothing'],
        payoff: 'Позволяет не начинать сложную задачу',
        counter: 'Я могу сделать хотя бы один шаг',
        action: {
          text: 'Сделать 2 минуты черновика',
          minutes: 2,
        },
      }

      const fetchSpy = vi
        .spyOn(coachDb, 'fetchCoachThought')
        .mockResolvedValueOnce(mockResult)

      const result = await useCoachAiStore
        .getState()
        .analyzeThought('Я никогда ничего не добьюсь', 'valid-token')

      expect(fetchSpy).toHaveBeenCalledWith(
        'Я никогда ничего не добьюсь',
        'valid-token',
        undefined,
      )
      expect(result).toEqual(mockResult)
    })
  })

  describe('Когнитивные искажения (distortions)', () => {
    it('содержит ровно 15 валидных искажений', () => {
      expect(DISTORTIONS.length).toBe(15)
      for (const id of DISTORTIONS) {
        expect(isDistortionId(id)).toBe(true)
        expect(ru.coachAi.distortions[id]).toBeDefined()
        expect(ru.coachAi.distortions[id].name.length).toBeGreaterThan(0)
      }
    })

    it('отклоняет неизвестные идентификаторы', () => {
      expect(isDistortionId('invalidDistortion')).toBe(false)
      expect(isDistortionId('')).toBe(false)
      expect(isDistortionId(null)).toBe(false)
    })

    it('toggleDistortion корректно добавляет и удаляет искажение из списка', () => {
      const initial = ['catastrophizing']
      const added = toggleDistortion(initial, 'allOrNothing')
      expect(added).toEqual(['catastrophizing', 'allOrNothing'])
      const removed = toggleDistortion(added, 'catastrophizing')
      expect(removed).toEqual(['allOrNothing'])
    })
  })
})
