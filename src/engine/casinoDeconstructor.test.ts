import { describe, expect, it } from 'vitest'
import {
  CASINO_TRAPS,
  REFRAME_BELIEFS,
  calculateDepositReality,
  isCasinoTrapId,
  isReframeBeliefId,
  reframeProgress,
  toggleReframeBelief,
} from './casinoDeconstructor'

describe('casinoDeconstructor engine', () => {
  it('validates casino trap ids', () => {
    for (const id of CASINO_TRAPS) {
      expect(isCasinoTrapId(id)).toBe(true)
    }
    expect(isCasinoTrapId('unknown')).toBe(false)
    expect(isCasinoTrapId(null)).toBe(false)
  })

  it('calculates deposit reality in work hours, clean days, and RTP decay', () => {
    const result = calculateDepositReality(4000, 1600)
    expect(result.depositAmount).toBe(4000)
    expect(result.hourlyRate).toBe(200)
    expect(result.workHours).toBe(20)
    expect(result.workShifts).toBe(2.5)
    expect(result.equivalentCleanDays).toBe(2.5)
    expect(result.balanceAfterSpins.cycles5).toBeLessThan(4000)
    expect(result.balanceAfterSpins.cycles15).toBeLessThan(result.balanceAfterSpins.cycles5)
    expect(result.balanceAfterSpins.cycles40).toBeLessThan(result.balanceAfterSpins.cycles15)
  })

  it('handles zero or invalid deposit amounts safely', () => {
    const zero = calculateDepositReality(-500, null)
    expect(zero.depositAmount).toBe(0)
    expect(zero.workHours).toBe(0)
    expect(zero.balanceAfterSpins.cycles40).toBe(0)
  })

  it('toggles reframe beliefs and computes progress', () => {
    expect(isReframeBeliefId('noWinOnlyLoan')).toBe(true)
    expect(isReframeBeliefId('fake')).toBe(false)

    const step1 = toggleReframeBelief([], 'noWinOnlyLoan')
    expect(step1).toEqual(['noWinOnlyLoan'])
    expect(reframeProgress(step1, REFRAME_BELIEFS.length)).toBeCloseTo(1 / REFRAME_BELIEFS.length)

    const step2 = toggleReframeBelief(step1, 'nothingDeprived')
    expect(step2).toEqual(['noWinOnlyLoan', 'nothingDeprived'])

    const toggledBack = toggleReframeBelief(step2, 'noWinOnlyLoan')
    expect(toggledBack).toEqual(['nothingDeprived'])
  })
})
