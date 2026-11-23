import { describe, expect, it } from 'vitest'
import { ru } from '../content/ru'
import {
  MUNGER_TENDENCIES,
  MUNGER_TENDENCY_GROUPS,
  isMungerTendencyId,
} from './coach/munger-tendencies'
import {
  isMungerQuizQuestion,
  mungerQuizRound,
  parseGeneratedMungerExample,
  type MungerQuizQuestion,
} from './mungerTraining'

const question: MungerQuizQuestion = {
  id: 'rewardPunishmentSuperresponse',
  prompt: 'Сильная награда резко меняет решение.',
  correctId: 'rewardPunishmentSuperresponse',
  options: ['rewardPunishmentSuperresponse', 'overoptimismTendency', 'deprivalSuperreaction'],
  explanation: 'Ожидаемая награда может влиять на поведение сильнее, чем предполагается.',
}

describe('тренажёр тенденций Мангера', () => {
  it('содержит 25 уникальных тенденций и группирует каждую ровно один раз', () => {
    const grouped = Object.values(MUNGER_TENDENCY_GROUPS).flat()
    expect(MUNGER_TENDENCIES).toHaveLength(25)
    expect(new Set(MUNGER_TENDENCIES).size).toBe(25)
    expect(new Set(grouped).size).toBe(25)
    expect([...grouped].sort()).toEqual([...MUNGER_TENDENCIES].sort())
  })

  it('создаёт корректное задание для каждой тенденции с тремя различными вариантами', () => {
    const questions = MUNGER_TENDENCIES.map((id) => {
      const item = ru.munger.tendencies[id]
      return {
        id,
        prompt: item.example,
        correctId: id,
        options: item.options,
        explanation: item.hint,
      }
    })
    expect(questions).toHaveLength(25)
    expect(questions.every(isMungerQuizQuestion)).toBe(true)
    expect(questions.every((item) => new Set(item.options).size === 3)).toBe(true)
    expect(isMungerTendencyId('allOrNothing')).toBe(false)
  })

  it('принимает только короткий вымышленный пример с двумя текстовыми полями', () => {
    expect(parseGeneratedMungerExample({
      scenario: 'Я соглашаюсь на план, потому что его поддержали все вокруг.',
      reflectionPrompt: 'Какие факты помогают проверить это решение?',
      extra: 'ignored',
    })).toEqual({
      scenario: 'Я соглашаюсь на план, потому что его поддержали все вокруг.',
      reflectionPrompt: 'Какие факты помогают проверить это решение?',
    })
    expect(parseGeneratedMungerExample(null)).toBeNull()
    expect(parseGeneratedMungerExample({ scenario: 'Коротко', reflectionPrompt: 'Что думаешь?' })).toBeNull()
    expect(parseGeneratedMungerExample({ scenario: 'x'.repeat(221), reflectionPrompt: 'Что думаешь?' })).toBeNull()
    expect(parseGeneratedMungerExample({ scenario: 'Достаточно длинный сценарий.', reflectionPrompt: 'x'.repeat(161) })).toBeNull()
  })

  it('проверяет правильный ответ и уникальность вариантов', () => {
    expect(isMungerQuizQuestion(question)).toBe(true)
    expect(isMungerQuizQuestion({ ...question, options: ['rewardPunishmentSuperresponse', 'rewardPunishmentSuperresponse', 'deprivalSuperreaction'] })).toBe(false)
    expect(isMungerQuizQuestion({ ...question, options: ['likingLovingTendency', 'overoptimismTendency', 'deprivalSuperreaction'] })).toBe(false)
    expect(isMungerQuizQuestion({ ...question, correctId: 'unknown' })).toBe(false)
  })

  it('строит предсказуемый раунд и корректно переходит через конец списка', () => {
    const items = [
      question,
      { ...question, id: 'liking', correctId: 'likingLovingTendency' as const, options: ['likingLovingTendency', 'dislikingHatingTendency', 'reciprocationTendency'] as const },
      { ...question, id: 'disliking', correctId: 'dislikingHatingTendency' as const, options: ['dislikingHatingTendency', 'mereAssociationTendency', 'likingLovingTendency'] as const },
    ]
    expect(mungerQuizRound(items, 2, 2).map((item) => item.id)).toEqual(['disliking', 'rewardPunishmentSuperresponse'])
    expect(mungerQuizRound(items, -1, 2).map((item) => item.id)).toEqual(['disliking', 'rewardPunishmentSuperresponse'])
    expect(mungerQuizRound([], 0)).toEqual([])
    expect(mungerQuizRound(items, 0, 0)).toEqual([])
  })
})
