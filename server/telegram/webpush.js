// Pure Web Push implementation according to RFC 8291 & RFC 8292 using Web Crypto API.

function base64UrlEncode(bytes) {
  let str = ''
  if (typeof bytes === 'string') {
    str = btoa(bytes)
  } else {
    const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    let binary = ''
    for (let i = 0; i < uint8.length; i++) binary += String.fromCharCode(uint8[i])
    str = btoa(binary)
  }
  return str.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str) {
  if (typeof str !== 'string') return new Uint8Array(0)
  const cleaned = str.trim().replace(/^["']|["']$/g, '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = cleaned.length % 4 === 0 ? '' : '='.repeat(4 - (cleaned.length % 4))
  const binary = atob(cleaned + pad)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function generateVapidKeys() {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  )
  const rawPublic = await crypto.subtle.exportKey('raw', keyPair.publicKey)
  const jwkPrivate = await crypto.subtle.exportKey('jwk', keyPair.privateKey)
  return {
    publicKey: base64UrlEncode(rawPublic),
    privateKey: jwkPrivate.d,
  }
}

export async function createVapidAuthHeader(audience, subject, publicKeyBase64, privateKeyD) {
  const header = { alg: 'ES256', typ: 'JWT' }
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    aud: audience,
    exp: now + 12 * 3600,
    sub: subject,
  }
  const unsignedToken = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`

  const pubBytes = base64UrlDecode(publicKeyBase64)
  const x = base64UrlEncode(pubBytes.slice(1, 33))
  const y = base64UrlEncode(pubBytes.slice(33, 65))

  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x,
    y,
    d: privateKeyD,
  }

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  )

  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    privateKey,
    new TextEncoder().encode(unsignedToken)
  )

  const jwt = `${unsignedToken}.${base64UrlEncode(signature)}`
  return `vapid t=${jwt}, k=${publicKeyBase64}`
}

export async function encryptPayload(clientP256dhBase64, clientAuthBase64, payloadText) {
  const clientPublicKeyBytes = base64UrlDecode(clientP256dhBase64)
  const clientAuthBytes = base64UrlDecode(clientAuthBase64)

  const localKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )
  const localPublicKeyRaw = new Uint8Array(await crypto.subtle.exportKey('raw', localKeyPair.publicKey))

  const clientKey = await crypto.subtle.importKey(
    'raw',
    clientPublicKeyBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  )

  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: clientKey },
    localKeyPair.privateKey,
    256
  ))

  const authKey = await crypto.subtle.importKey(
    'raw',
    clientAuthBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const prk = new Uint8Array(await crypto.subtle.sign('HMAC', authKey, sharedSecret))

  const prkKey = await crypto.subtle.importKey(
    'raw',
    prk,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const infoPrefix = new TextEncoder().encode('WebPush: info\0')
  const ikmInfo = new Uint8Array(infoPrefix.length + clientPublicKeyBytes.length + localPublicKeyRaw.length + 1)
  ikmInfo.set(infoPrefix, 0)
  ikmInfo.set(clientPublicKeyBytes, infoPrefix.length)
  ikmInfo.set(localPublicKeyRaw, infoPrefix.length + clientPublicKeyBytes.length)
  ikmInfo[ikmInfo.length - 1] = 1
  const ikm = new Uint8Array(await crypto.subtle.sign('HMAC', prkKey, ikmInfo))

  const salt = crypto.getRandomValues(new Uint8Array(16))

  const saltKey = await crypto.subtle.importKey(
    'raw',
    salt,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const prk2 = new Uint8Array(await crypto.subtle.sign('HMAC', saltKey, ikm))
  const prk2Key = await crypto.subtle.importKey(
    'raw',
    prk2,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const cekInfo = new Uint8Array([...new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 1])
  const cekFull = new Uint8Array(await crypto.subtle.sign('HMAC', prk2Key, cekInfo))
  const cek = cekFull.slice(0, 16)

  const nonceInfo = new Uint8Array([...new TextEncoder().encode('Content-Encoding: nonce\0'), 1])
  const nonceFull = new Uint8Array(await crypto.subtle.sign('HMAC', prk2Key, nonceInfo))
  const nonce = nonceFull.slice(0, 12)

  const payloadBytes = new TextEncoder().encode(payloadText)
  const record = new Uint8Array(payloadBytes.length + 1)
  record.set(payloadBytes, 0)
  record[record.length - 1] = 2

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    aesKey,
    record
  ))

  const header = new Uint8Array(16 + 4 + 1 + 65)
  header.set(salt, 0)
  header[16] = 0; header[17] = 0; header[18] = 16; header[19] = 0
  header[20] = 65
  header.set(localPublicKeyRaw, 21)

  const body = new Uint8Array(header.length + ciphertext.length)
  body.set(header, 0)
  body.set(ciphertext, header.length)
  return body
}

export async function sendWebPush(subscription, payload, { publicKey, privateKey, subject }) {
  if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
    throw new Error('Invalid subscription')
  }
  const endpointUrl = new URL(subscription.endpoint)
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`
  const authHeader = await createVapidAuthHeader(audience, subject, publicKey, privateKey)

  const payloadText = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const body = await encryptPayload(subscription.keys.p256dh, subscription.keys.auth, payloadText)

  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      'Authorization': authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': '86400',
    },
    body,
    signal: AbortSignal.timeout(10_000),
    redirect: 'error',
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    const err = new Error(`Web Push failed with status ${response.status}: ${text}`)
    err.status = response.status
    if (response.status === 404 || response.status === 410) {
      err.code = 'push-expired'
    }
    throw err
  }
  return true
}
