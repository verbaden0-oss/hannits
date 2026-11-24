import { describe, expect, it } from 'vitest'
import { analyzeMotivationProgress } from './motivationInterview'
import type { MotivationInterviewSession } from '../db/types'

function session(
  id: string,
  createdAt: string,
  patch: Partial<MotivationInterviewSession> = {},
): MotivationInterviewSession {
  return {
    id,
    date: createdAt.slice(0, 10),
    createdAt,
    focus: 'Азартная игра',
    whatItGives: '',
    whatItCosts: '',
    importance: 6,
    importanceReason: '',
    confidence: 4,
    confidenceSupport: '',
    value: null,
    nextStep: 'casinoDeconstructor',
    nextStepText: '',
    followUp: null,
    ...patch,
  }
}

describe('мотивационный прогресс', () => {
  it('считает динамику по времени, не меняя входной список', () => {
    const later = session('later', '2026-11-24T10:00:00.000Z', {
      importance: 8,
      confidence: 7,
    })
    const earlier = session('earlier', '2026-11-23T10:00:00.000Z', {
      importance: 6,
      confidence: 4,
      followUp: 'partial',
    })
    const source = [later, earlier]

    const result = analyzeMotivationProgress(source)

    expect(result.latest).toBe(later)
    expect(result.previous).toBe(earlier)
    expect(result.importanceDelta).toBe(2)
    expect(result.confidenceDelta).toBe(3)
    expect(result.partialSteps).toBe(1)
    expect(source).toEqual([later, earlier])
  })

  it('не объявляет отсутствие шага невыполнением и не показывает лишний follow-up', () => {
    const result = analyzeMotivationProgress([
      session('no-step', '2026-11-24T10:00:00.000Z', {
        nextStep: 'none',
        followUp: null,
      }),
    ])

    expect(result.pendingFollowUp).toBeNull()
    expect(result.completedSteps).toBe(0)
    expect(result.confidenceDelta).toBeNull()
  })

  it('предлагает мягко отметить выбранный шаг, не превращая задачу в обязательство', () => {
    const result = analyzeMotivationProgress([
      session('task', '2026-11-24T10:00:00.000Z', {
        nextStep: 'task',
        nextStepText: 'Позвонить другу',
      }),
    ])

    expect(result.pendingFollowUp?.nextStepText).toBe('Позвонить другу')
  })
})
