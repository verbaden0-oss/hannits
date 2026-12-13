import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {
  isNativeMock,
  beforeExitMock,
  finishMock,
  checkPermissionsMock,
  scheduleMock,
  removeListenerMock,
  listeners,
} = vi.hoisted(() => ({
  isNativeMock: vi.fn(() => true),
  beforeExitMock: vi.fn(async (cb: () => void) => {
    void cb()
    return 'task-42'
  }),
  finishMock: vi.fn(),
  checkPermissionsMock: vi.fn(async () => ({ display: 'granted' })),
  scheduleMock: vi.fn(async () => undefined),
  removeListenerMock: vi.fn(async () => undefined),
  listeners: [] as Array<(state: { isActive: boolean }) => void>,
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: isNativeMock },
}))

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (_event: string, cb: (state: { isActive: boolean }) => void) => {
      listeners.push(cb)
      return { remove: removeListenerMock }
    }),
  },
}))

vi.mock('@capawesome/capacitor-background-task', () => ({
  BackgroundTask: {
    beforeExit: beforeExitMock,
    finish: finishMock,
  },
}))

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: checkPermissionsMock,
    schedule: scheduleMock,
  },
}))

import { notifyBackgroundCoachReply, startNativeBackgroundWork } from './nativeBackgroundTask'

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('nativeBackgroundTask', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
    listeners.length = 0
    isNativeMock.mockReturnValue(true)
    beforeExitMock.mockClear()
    finishMock.mockClear()
    checkPermissionsMock.mockResolvedValue({ display: 'granted' })
    checkPermissionsMock.mockClear()
    scheduleMock.mockClear()
    removeListenerMock.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('возвращает no-op вне нативной платформы', () => {
    isNativeMock.mockReturnValue(false)
    const handle = startNativeBackgroundWork()
    expect(handle.isInBackground()).toBe(false)
    handle.finish()
    expect(beforeExitMock).not.toHaveBeenCalled()
  })

  it('запускает iOS BackgroundTask при сворачивании и завершает его после ответа', async () => {
    const handle = startNativeBackgroundWork()
    await flushMicrotasks()
    expect(listeners).toHaveLength(1)

    listeners[0]?.({ isActive: false })
    await flushMicrotasks()

    expect(handle.isInBackground()).toBe(true)
    expect(beforeExitMock).toHaveBeenCalledTimes(1)
    expect(finishMock).not.toHaveBeenCalled()

    handle.finish()
    await flushMicrotasks()

    expect(finishMock).toHaveBeenCalledWith({ taskId: 'task-42' })
    expect(removeListenerMock).toHaveBeenCalledTimes(1)
  })

  it('отправляет локальное уведомление с превью, только если права выданы', async () => {
    await notifyBackgroundCoachReply('  Короткий   совет от наставника  ')
    expect(scheduleMock).toHaveBeenCalledTimes(1)
    expect(scheduleMock).toHaveBeenCalledWith(
      expect.objectContaining({
        notifications: [
          expect.objectContaining({
            body: 'Короткий совет от наставника',
          }),
        ],
      }),
    )

    scheduleMock.mockClear()
    checkPermissionsMock.mockResolvedValueOnce({ display: 'denied' })
    await notifyBackgroundCoachReply('Не показывать')
    expect(scheduleMock).not.toHaveBeenCalled()
  })
})
