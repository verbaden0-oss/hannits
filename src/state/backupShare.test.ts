import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
  registerPlugin: () => ({}),
}))
vi.mock('../db/backup', () => ({
  BackupError: class extends Error {},
  exportBackup: vi.fn(async () => ({ app: 'stride' })),
  importBackup: vi.fn(),
  validateBackup: vi.fn(),
}))
vi.mock('./reload', () => ({ reloadSyncedStores: vi.fn() }))

import { exportData } from './backup'

describe('сохранение копии в приложении для iPhone', () => {
  const share = vi.fn<(data: { files: File[] }) => Promise<void>>()
  const canShare = vi.fn(() => true)

  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined)
    canShare.mockReturnValue(true)
    vi.stubGlobal('navigator', { share, canShare })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('отдаёт JSON-файл в системное меню', async () => {
    await expect(exportData()).resolves.toBe(true)
    const file = share.mock.calls[0]?.[0].files[0]
    expect(file?.name).toMatch(/^stride-\d{4}-\d{2}-\d{2}\.json$/)
    expect(await file?.text()).toContain('stride')
  })

  it('не считает копию сохранённой, если меню закрыли', async () => {
    share.mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'))
    await expect(exportData()).resolves.toBe(false)
  })

  it('сообщает об ошибке, если поделиться файлом нельзя', async () => {
    canShare.mockReturnValue(false)
    await expect(exportData()).rejects.toThrow('share-unavailable')
  })
})
