import { describe, expect, it } from 'vitest'
import { AvatarError, processAvatarFile } from './avatar'

describe('processAvatarFile', () => {
  it('rejects non-image files with invalid-type', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await expect(processAvatarFile(file)).rejects.toMatchObject({
      code: 'invalid-type',
    })
    await expect(processAvatarFile(file)).rejects.toBeInstanceOf(AvatarError)
  })

  it('rejects oversized image files with too-large', async () => {
    const oversized = new File([new Uint8Array(16 * 1024 * 1024)], 'huge.png', { type: 'image/png' })
    await expect(processAvatarFile(oversized)).rejects.toMatchObject({
      code: 'too-large',
    })
  })
})
