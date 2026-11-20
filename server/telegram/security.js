import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export function hash(value) { return createHash('sha256').update(value).digest('hex') }
export function challenge() { return randomBytes(24).toString('base64url') }

export function tokenVault(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters')
  const key = createHash('sha256').update(secret).digest()
  return {
    encrypt(value) {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
      return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.')
    },
    decrypt(value) {
      const [iv, tag, ciphertext] = value.split('.').map((part) => Buffer.from(part, 'base64url'))
      const cipher = createDecipheriv('aes-256-gcm', key, iv)
      cipher.setAuthTag(tag)
      return Buffer.concat([cipher.update(ciphertext), cipher.final()]).toString('utf8')
    },
  }
}
