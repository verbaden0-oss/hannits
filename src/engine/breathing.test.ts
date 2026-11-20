import { describe, expect, it } from 'vitest'
import { breathingPhase } from './breathing'

describe('breathingPhase', () => {
  it('matches the full 4–4–6 cycle, including the six-second exhale', () => {
    expect(breathingPhase(0)).toBe(0)
    expect(breathingPhase(3999)).toBe(0)
    expect(breathingPhase(4000)).toBe(1)
    expect(breathingPhase(7999)).toBe(1)
    expect(breathingPhase(8000)).toBe(2)
    expect(breathingPhase(12000)).toBe(2)
    expect(breathingPhase(13999)).toBe(2)
    expect(breathingPhase(14000)).toBe(0)
    expect(breathingPhase(28000 + 8000)).toBe(2)
    expect(breathingPhase(-1)).toBe(0)
  })
})
