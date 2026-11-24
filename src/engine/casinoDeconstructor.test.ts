import { describe, expect, it } from 'vitest'
import {
  CASINO_BRIDGE_STEPS,
  CASINO_DRILLS,
  CASINO_TRAPS,
  REFRAME_BELIEFS,
  calculateDepositReality,
  casinoBridgeShieldPct,
  evaluateCasinoDrill,
  isCasinoBridgeStepId,
  isCasinoDrillId,
  isCasinoTrapId,
  isReframeBeliefId,
  reframeProgress,
  toggleCasinoBridgeStep,
  toggleReframeBelief,
} from './casinoDeconstructor'

describe('casinoDeconstructor engine', () => {
  it('validates casino trap and drill ids', () => {
    for (const id of CASINO_TRAPS) {
      expect(isCasinoTrapId(id)).toBe(true)
    }
    for (const id of CASINO_DRILLS) {
      expect(isCasinoDrillId(id)).toBe(true)
    }
    expect(isCasinoTrapId('unknown')).toBe(false)
    expect(isCasinoDrillId('unknown')).toBe(false)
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

  it('evaluates 2-step casino drill answers accurately', () => {
    expect(
      evaluateCasinoDrill({
        expectedTrap: 'freebetBait',
        pickedTrap: 'freebetBait',
        expectedActionIndex: 2,
        pickedActionIndex: 2,
      }),
    ).toEqual({ trapCorrect: true, actionCorrect: true, fullyDefused: true })

    expect(
      evaluateCasinoDrill({
        expectedTrap: 'freebetBait',
        pickedTrap: 'nearMiss',
        expectedActionIndex: 2,
        pickedActionIndex: 2,
      }),
    ).toEqual({ trapCorrect: false, actionCorrect: true, fullyDefused: false })
  })

  it('tracks 15-minute bridge-burning shield protocol steps', () => {
    expect(isCasinoBridgeStepId('freezeMoney')).toBe(true)
    expect(isCasinoBridgeStepId('nope')).toBe(false)
    let steps = toggleCasinoBridgeStep([], 'freezeMoney')
    expect(casinoBridgeShieldPct(steps, CASINO_BRIDGE_STEPS.length)).toBe(25)
    steps = toggleCasinoBridgeStep(steps, 'killAccess')
    steps = toggleCasinoBridgeStep(steps, 'bodyShock')
    steps = toggleCasinoBridgeStep(steps, 'morningAnchor')
    expect(casinoBridgeShieldPct(steps, CASINO_BRIDGE_STEPS.length)).toBe(100)
  })
})
