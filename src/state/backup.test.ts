import { beforeEach, describe, expect, it, vi } from 'vitest'
import { importData } from './backup'

const mocks = vi.hoisted(() => ({
  importBackup: vi.fn<() => Promise<void>>(),
  validateBackup: vi.fn((value: unknown) => value as { app: string }),
  reload: vi.fn<() => Promise<void>>(),
}))

vi.mock('../db/backup', () => ({
  BackupError: class extends Error {},
  exportBackup: vi.fn(),
  importBackup: mocks.importBackup,
  validateBackup: mocks.validateBackup,
}))
vi.mock('./reload', () => ({ reloadSyncedStores: mocks.reload }))

beforeEach(() => {
  mocks.importBackup.mockReset().mockResolvedValue(undefined)
  mocks.validateBackup.mockReset().mockImplementation((value) => value as { app: string })
  mocks.reload.mockReset().mockResolvedValue(undefined)
})

describe('backup import refresh', () => {
  it('refreshes all synchronized stores, including tasks and goals, after import', async () => {
    const file = new File(['{"app":"stride"}'], 'backup.json', { type: 'application/json' })
    await importData(file, 'merge')
    expect(mocks.importBackup).toHaveBeenCalledWith({ app: 'stride' }, 'merge')
    expect(mocks.reload).toHaveBeenCalledOnce()
    expect(mocks.importBackup.mock.invocationCallOrder[0]).toBeLessThan(mocks.reload.mock.invocationCallOrder[0])
  })

  it('does not refresh stores after a rejected import', async () => {
    mocks.importBackup.mockRejectedValueOnce(new Error('Invalid backup'))
    await expect(importData(new File(['{}'], 'broken.json'), 'replace')).rejects.toThrow('Invalid backup')
    expect(mocks.reload).not.toHaveBeenCalled()
  })
})
