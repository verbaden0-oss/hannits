import { describe, it, expect, vi } from 'vitest'
import { pocketbaseApi, telegramApi } from './transport.js'
describe('server transports', () => {
  it('does not leak provider credentials in thrown errors', async () => {
    const api = telegramApi('test-secret-value', async () => { throw new Error('URL with credentials') })
    await expect(api('sendMessage', {})).rejects.toMatchObject({ code: 'delivery-uncertain' })
  })
  it('uses Telegram retry_after for explicit rate limits', async () => {
    const api = telegramApi('test-token', async () => Response.json({ ok: false, error_code: 429, parameters: { retry_after: 37 } }, { status: 429 }))
    await expect(api('sendMessage', {})).rejects.toMatchObject({ code: 'rate-limited', retryAfter: 37 })
  })
  it('rejects foreign-account records even if an upstream API is misconfigured', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ items: [{ user: 'another-user', tbl: 'tasks', data: {} }] }))
    await expect(pocketbaseApi('http://127.0.0.1:8090', fetcher).records({ id: 'me', token: 'scoped-token' })).rejects.toMatchObject({ code: 'server-unavailable' })
    expect(fetcher.mock.calls[0][0]).toContain('user+%3D+%22me%22')
  })
  it('rejects missing/expired sessions and unsafe PB URLs', async () => {
    const api = pocketbaseApi('http://127.0.0.1:8090', async () => Response.json({}, { status: 401 }))
    await expect(api.authenticate('expired-user-token')).rejects.toMatchObject({ code: 'auth-required' })
    expect(() => pocketbaseApi('file:///etc/passwd')).toThrow()
  })
})
