import { describe, expect, it, vi } from 'vitest'
import { retryableInitialization } from './initialization'

describe('retryableInitialization', () => {
  it('shares an in-flight and successful attempt', async () => {
    const load = vi.fn(async () => undefined)
    const initialize = retryableInitialization(load)
    const first = initialize()
    expect(initialize()).toBe(first)
    await first
    await initialize()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('allows retry after failure without resetting data', async () => {
    const load = vi.fn()
      .mockRejectedValueOnce(new Error('Temporary storage failure'))
      .mockResolvedValueOnce(undefined)
    const initialize = retryableInitialization(load)
    await expect(initialize()).rejects.toThrow('Temporary storage failure')
    await expect(initialize()).resolves.toBeUndefined()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('also handles synchronous initialization errors', async () => {
    const load = vi.fn((): Promise<void> => { throw new Error('Chunk unavailable') })
    const initialize = retryableInitialization(load)
    await expect(initialize()).rejects.toThrow('Chunk unavailable')
    await expect(initialize()).rejects.toThrow('Chunk unavailable')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
