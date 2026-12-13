import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RELOCK_AFTER_MS, useAppLockStore } from './appLock'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}))

vi.mock('@aparajita/capacitor-biometric-auth', () => ({
  BiometryType: { none: 0, touchId: 1, faceId: 2 },
  BiometricAuth: {
    checkBiometry: vi.fn(async () => ({ isAvailable: true, deviceIsSecure: true, biometryType: 2 })),
    authenticate: vi.fn(async () => undefined),
  },
}))

describe('useAppLockStore', () => {
  beforeEach(() => {
    useAppLockStore.setState({
      supported: true,
      biometryKind: 'faceId',
      enabled: true,
      locked: false,
      authenticating: false,
      backgroundedAt: null,
    })
  })

  it('не блокирует приложение при кратковременном уходе в фон', () => {
    const store = useAppLockStore.getState()
    store.noteBackground(10_000)
    store.noteForeground(10_000 + RELOCK_AFTER_MS - 1)
    expect(useAppLockStore.getState().locked).toBe(false)
    expect(useAppLockStore.getState().backgroundedAt).toBeNull()
  })

  it('блокирует приложение после долгого пребывания в фоне', () => {
    const store = useAppLockStore.getState()
    store.noteBackground(10_000)
    store.noteForeground(10_000 + RELOCK_AFTER_MS)
    expect(useAppLockStore.getState().locked).toBe(true)
    expect(useAppLockStore.getState().backgroundedAt).toBeNull()
  })

  it('не ставит блокировку, если защита выключена', () => {
    useAppLockStore.setState({ enabled: false })
    const store = useAppLockStore.getState()
    store.noteBackground(10_000)
    store.noteForeground(10_000 + RELOCK_AFTER_MS * 2)
    expect(useAppLockStore.getState().locked).toBe(false)
  })
})
