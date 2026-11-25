import { describe, expect, it } from 'vitest'
import {
  LOGIC_CONCEPTS,
  LOGIC_DEDUCTION_CASES,
  LOGIC_FALLACY_DRILLS,
  LOGIC_RAZOR_ITEMS,
  LOGIC_SCHEMAS,
  appendUniqueSolved,
  conceptStudyProgress,
  evaluateDeductionCase,
  evaluateFallacyDrill,
  evaluateRazorItem,
  isLogicConceptId,
  isLogicFallacyTypeId,
  isLogicSchemaId,
  markConceptStudied,
} from './logicTrainer'

describe('logicTrainer engine', () => {
  it('validates concept, schema, and fallacy identifiers', () => {
    expect(LOGIC_CONCEPTS).toHaveLength(8)
    expect(LOGIC_SCHEMAS).toHaveLength(4)
    expect(LOGIC_DEDUCTION_CASES).toHaveLength(6)
    expect(LOGIC_FALLACY_DRILLS).toHaveLength(6)
    expect(LOGIC_RAZOR_ITEMS).toHaveLength(6)

    expect(isLogicConceptId('identity')).toBe(true)
    expect(isLogicConceptId('unknown')).toBe(false)
    expect(isLogicSchemaId('modusTollens')).toBe(true)
    expect(isLogicSchemaId('nope')).toBe(false)
    expect(isLogicFallacyTypeId('strawMan')).toBe(true)
    expect(isLogicFallacyTypeId('none')).toBe(false)
  })

  it('tracks studied theory concepts without duplicates and computes progress', () => {
    const step1 = markConceptStudied([], 'identity')
    const step2 = markConceptStudied(step1, 'identity')
    const step3 = markConceptStudied(step2, 'sufficientReason')

    expect(step2).toEqual(['identity'])
    expect(step3).toEqual(['identity', 'sufficientReason'])
    expect(conceptStudyProgress(step3, 8)).toBe(0.25)
    expect(conceptStudyProgress([], 0)).toBe(0)
  })

  it('evaluates deductive syllogism cases strictly', () => {
    expect(evaluateDeductionCase({ expectedIndex: 2, pickedIndex: null })).toEqual({
      answered: false,
      correct: false,
    })
    expect(evaluateDeductionCase({ expectedIndex: 2, pickedIndex: 1 })).toEqual({
      answered: true,
      correct: false,
    })
    expect(evaluateDeductionCase({ expectedIndex: 2, pickedIndex: 2 })).toEqual({
      answered: true,
      correct: true,
    })
  })

  it('evaluates two-step fallacy drills', () => {
    expect(
      evaluateFallacyDrill({
        expectedFallacy: 'falseDilemma',
        pickedFallacy: 'falseDilemma',
        expectedCounterIndex: 1,
        pickedCounterIndex: 1,
      }),
    ).toEqual({
      fallacyCorrect: true,
      counterCorrect: true,
      fullySolved: true,
    })

    expect(
      evaluateFallacyDrill({
        expectedFallacy: 'falseDilemma',
        pickedFallacy: 'postHoc',
        expectedCounterIndex: 1,
        pickedCounterIndex: 1,
      }),
    ).toEqual({
      fallacyCorrect: false,
      counterCorrect: true,
      fullySolved: false,
    })
  })

  it('evaluates logical razor classification and unique solved lists', () => {
    expect(evaluateRazorItem({ expectedKind: 'fact', pickedKind: null })).toEqual({
      answered: false,
      correct: false,
    })
    expect(evaluateRazorItem({ expectedKind: 'hypothesis', pickedKind: 'hypothesis' })).toEqual({
      answered: true,
      correct: true,
    })

    const solved = appendUniqueSolved(appendUniqueSolved([], 'missedMessage'), 'missedMessage')
    expect(solved).toEqual(['missedMessage'])
  })
})
