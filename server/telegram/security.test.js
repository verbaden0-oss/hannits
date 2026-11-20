import { describe, it, expect } from 'vitest'
import { challenge, hash, tokenVault } from './security.js'
describe('notification credentials', () => {
  it('encrypts scoped auth tokens with integrity protection', () => {
    const vault = tokenVault('test-key-for-notifications-only-123456789')
    const encrypted = vault.encrypt('scoped-user-token')
    expect(encrypted).not.toContain('scoped-user-token')
    expect(vault.decrypt(encrypted)).toBe('scoped-user-token')
    expect(() => tokenVault('different-test-key-12345678901234567890').decrypt(encrypted)).toThrow()
    expect(() => tokenVault('short')).toThrow()
  })
  it('uses non-predictable one-time tokens and only stores their hashes', () => {
    const a = challenge()
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(challenge()).not.toBe(a)
    expect(hash(a)).toHaveLength(64)
    expect(hash(a)).not.toContain(a)
  })
})
