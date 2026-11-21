import { describe, it, expect } from 'vitest'
import { generateVapidKeys, createVapidAuthHeader, encryptPayload } from './webpush.js'

function base64UrlEncode(bytes) {
  const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < uint8.length; i++) binary += String.fromCharCode(uint8[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('WebPush crypto', () => {
  it('generates valid VAPID keys', async () => {
    const keys = await generateVapidKeys()
    expect(keys.publicKey).toBeDefined()
    expect(keys.privateKey).toBeDefined()
    expect(typeof keys.publicKey).toBe('string')
    expect(typeof keys.privateKey).toBe('string')
  })

  it('generates a valid VAPID authorization header', async () => {
    const keys = await generateVapidKeys()
    const header = await createVapidAuthHeader('https://web.push.apple.com', 'mailto:admin@example.com', keys.publicKey, keys.privateKey)
    expect(header).toMatch(/^vapid t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+, k=[A-Za-z0-9_-]+$/)
  })

  it('encrypts payload according to RFC 8291', async () => {
    // Generate dummy client keys (similar to browser PushSubscription)
    const clientKeyPair = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits']
    )
    const clientPubRaw = await crypto.subtle.exportKey('raw', clientKeyPair.publicKey)
    const clientAuth = crypto.getRandomValues(new Uint8Array(16))

    const p256dhBase64 = base64UrlEncode(clientPubRaw)
    const authBase64 = base64UrlEncode(clientAuth)

    const payload = JSON.stringify({ title: 'Stride', body: 'Привет из Stride!' })
    const encrypted = await encryptPayload(p256dhBase64, authBase64, payload)

    expect(encrypted.byteLength).toBeGreaterThan(86) // header (86 bytes) + ciphertext + tag
    // Header check
    expect(encrypted[20]).toBe(65) // key_id_len is 65
  })
})
