import { describe, expect, it, vi } from 'vitest'

const sw = vi.hoisted(() => ({
  refresh: null as (() => void) | null,
  apply: vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined),
}))

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh: () => void }) => {
    sw.refresh = options.onNeedRefresh
    return sw.apply
  },
}))

describe('PWA update guard', () => {
  it('waits for initialization and a safe screen before applying a pending update', async () => {
    const { maybeApplyUpdate, setUpdateGuard } = await import('./pwa')
    sw.refresh?.()
    expect(sw.apply).not.toHaveBeenCalled()
    setUpdateGuard(() => false)
    maybeApplyUpdate()
    expect(sw.apply).not.toHaveBeenCalled()
    setUpdateGuard(() => true)
    maybeApplyUpdate()
    expect(sw.apply).toHaveBeenCalledExactlyOnceWith(true)
    maybeApplyUpdate()
    expect(sw.apply).toHaveBeenCalledTimes(1)
    setUpdateGuard(() => false)
  })
})
