import { describe, expect, it } from 'vitest'
import {
  distortionQuizRound,
  isDistortionQuizQuestion,
  parseGeneratedDistortionExercise,
  type DistortionQuizQuestion,
} from './cognitiveDistortions'

const question: DistortionQuizQuestion = {
  id: 'all-or-nothing',
  prompt: 'Один пропуск значит, что весь план провален.',
  correctId: 'allOrNothing',
  options: ['allOrNothing', 'fortuneTelling', 'labeling'],
  explanation: 'Один отдельный случай здесь превращается в общий вывод.',
}

describe('тренажёр когнитивных искажений', () => {
  it('принимает только короткое упражнение с двумя текстовыми полями', () => {
    expect(parseGeneratedDistortionExercise({
      scenario: 'Один перенос задачи кажется концом всего плана.',
      reflectionPrompt: 'Какие факты подтверждают эту мысль?',
      extra: 'ignored',
    })).toEqual({
      scenario: 'Один перенос задачи кажется концом всего плана.',
      reflectionPrompt: 'Какие факты подтверждают эту мысль?',
    })
    expect(parseGeneratedDistortionExercise(null)).toBeNull()
    expect(parseGeneratedDistortionExercise({ scenario: 'Коротко', reflectionPrompt: 'Что думаешь?' })).toBeNull()
    expect(parseGeneratedDistortionExercise({ scenario: 'x'.repeat(221), reflectionPrompt: 'Что думаешь?' })).toBeNull()
    expect(parseGeneratedDistortionExercise({ scenario: 'Достаточно длинный сценарий.', reflectionPrompt: 'x'.repeat(161) })).toBeNull()
  })

  it('проверяет варианты ответа и наличие правильной категории', () => {
    expect(isDistortionQuizQuestion(question)).toBe(true)
    expect(isDistortionQuizQuestion({ ...question, options: ['allOrNothing', 'allOrNothing', 'labeling'] })).toBe(false)
    expect(isDistortionQuizQuestion({ ...question, options: ['fortuneTelling', 'labeling', 'mindReading'] })).toBe(false)
    expect(isDistortionQuizQuestion({ ...question, correctId: 'unknown' })).toBe(false)
  })

  it('строит предсказуемый раунд и корректно переходит через конец списка', () => {
    const items = [
      question,
      { ...question, id: 'future', correctId: 'fortuneTelling' as const, options: ['fortuneTelling', 'labeling', 'mindReading'] as const },
      { ...question, id: 'label', correctId: 'labeling' as const, options: ['labeling', 'mindReading', 'allOrNothing'] as const },
    ]
    expect(distortionQuizRound(items, 2, 2).map((item) => item.id)).toEqual(['label', 'all-or-nothing'])
    expect(distortionQuizRound(items, -1, 2).map((item) => item.id)).toEqual(['label', 'all-or-nothing'])
    expect(distortionQuizRound([], 0)).toEqual([])
    expect(distortionQuizRound(items, 0, 0)).toEqual([])
  })
})
