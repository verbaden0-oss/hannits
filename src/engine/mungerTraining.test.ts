import { describe, expect, it } from 'vitest'
import {
  CBT_REFRAME_EXERCISES,
  evaluateCbtReframeExercise,
  evaluateLollapaloozaCase,
  isCbtReframeExerciseId,
  isMungerQuizQuestion,
  mungerQuizRound,
  parseGeneratedMungerExample,
  toggleLollapaloozaTendency,
  type MungerQuizQuestion,
} from './mungerTraining'

const sampleQuestions: MungerQuizQuestion[] = [
  {
    id: 'q1',
    prompt: 'После одного яркого успеха я резко увеличил объём работы.',
    correctId: 'rewardPunishmentSuperresponse',
    options: ['rewardPunishmentSuperresponse', 'overoptimismTendency', 'deprivalSuperreaction'],
    explanation: 'Награда резко меняет поведение.',
  },
  {
    id: 'q2',
    prompt: 'Я доверяю совету друга без проверки аргументов.',
    correctId: 'likingLovingTendency',
    options: ['dislikingHatingTendency', 'likingLovingTendency', 'reciprocationTendency'],
    explanation: 'Симпатия снижает критичность.',
  },
  {
    id: 'q3',
    prompt: 'Мне не нравится автор идеи, поэтому я отвергаю предложение.',
    correctId: 'dislikingHatingTendency',
    options: ['likingLovingTendency', 'mereAssociationTendency', 'dislikingHatingTendency'],
    explanation: 'Неприязнь искажает оценку.',
  },
]

describe('mungerTraining engine', () => {
  it('validates generated Munger examples within character bounds', () => {
    expect(
      parseGeneratedMungerExample({
        scenario: 'Коллега предложил новый план на встрече, и все сразу кивнули без проверки цифр.',
        reflectionPrompt: 'Какие факты стоит проверить отдельно от мнения группы?',
      }),
    ).toEqual({
      scenario: 'Коллега предложил новый план на встрече, и все сразу кивнули без проверки цифр.',
      reflectionPrompt: 'Какие факты стоит проверить отдельно от мнения группы?',
    })
    expect(parseGeneratedMungerExample({ scenario: 'Коротко', reflectionPrompt: 'Вопрос?' })).toBeNull()
    expect(parseGeneratedMungerExample(null)).toBeNull()
  })

  it('validates quiz question shape and unique options containing correctId', () => {
    expect(isMungerQuizQuestion(sampleQuestions[0])).toBe(true)
    expect(
      isMungerQuizQuestion({
        ...sampleQuestions[0],
        options: ['likingLovingTendency', 'overoptimismTendency', 'deprivalSuperreaction'],
      }),
    ).toBe(false)
  })

  it('selects deterministic wraparound rounds', () => {
    const round = mungerQuizRound(sampleQuestions, 2, 2)
    expect(round.map((q) => q.id)).toEqual(['q3', 'q1'])
    expect(mungerQuizRound([], 0, 5)).toEqual([])
  })

  it('evaluates 2-step CBT reframe exercises', () => {
    for (const id of CBT_REFRAME_EXERCISES) {
      expect(isCbtReframeExerciseId(id)).toBe(true)
    }
    expect(
      evaluateCbtReframeExercise({
        expectedDistortion: 'allOrNothing',
        pickedDistortion: 'allOrNothing',
        expectedReframeIndex: 1,
        pickedReframeIndex: 1,
      }),
    ).toEqual({
      distortionCorrect: true,
      reframeCorrect: true,
      completedBoth: true,
    })
  })

  it('evaluates Lollapalooza multi-tendency cases', () => {
    const drivers = ['deprivalSuperreaction', 'doubtAvoidanceTendency', 'stressInfluenceTendency'] as const
    let picked = toggleLollapaloozaTendency([], 'deprivalSuperreaction')
    picked = toggleLollapaloozaTendency(picked, 'doubtAvoidanceTendency')
    expect(evaluateLollapaloozaCase(drivers, picked).solved).toBe(false)

    picked = toggleLollapaloozaTendency(picked, 'stressInfluenceTendency')
    expect(evaluateLollapaloozaCase(drivers, picked)).toEqual({
      foundCount: 3,
      totalRequired: 3,
      falsePositives: 0,
      solved: true,
    })
  })
})
