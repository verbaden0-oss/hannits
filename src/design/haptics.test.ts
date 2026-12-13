import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { selectionChanged, impact, notification } = vi.hoisted(() => ({
  selectionChanged: vi.fn(async () => undefined),
  impact: vi.fn(async () => undefined),
  notification: vi.fn(async () => undefined),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
}))

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM', Heavy: 'HEAVY' },
  NotificationType: { Success: 'SUCCESS', Warning: 'WARNING', Error: 'ERROR' },
  Haptics: { selectionChanged, impact, notification },
}))

import { haptic, hapticError, hapticSelection, hapticSuccess, hapticWarning } from './haptics'

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('haptics (native Taptic Engine)', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
    selectionChanged.mockClear()
    impact.mockClear()
    notification.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('вызывает системные методы Taptic Engine для именованных стилей', async () => {
    hapticSelection()
    hapticSuccess()
    hapticWarning()
    hapticError()
    haptic('heavy')

    await flushMicrotasks()

    expect(selectionChanged).toHaveBeenCalledTimes(1)
    expect(notification).toHaveBeenNthCalledWith(1, { type: 'SUCCESS' })
    expect(notification).toHaveBeenNthCalledWith(2, { type: 'WARNING' })
    expect(notification).toHaveBeenNthCalledWith(3, { type: 'ERROR' })
    expect(impact).toHaveBeenCalledWith({ style: 'HEAVY' })
  })

  it('сохраняет обратную совместимость для числовых паттернов', async () => {
    haptic(10)
    haptic(15)
    haptic([12, 40, 18])

    await flushMicrotasks()

    expect(impact).toHaveBeenNthCalledWith(1, { style: 'LIGHT' })
    expect(impact).toHaveBeenNthCalledWith(2, { style: 'MEDIUM' })
    expect(notification).toHaveBeenCalledWith({ type: 'SUCCESS' })
  })
})
