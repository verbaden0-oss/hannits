/** Local integration check: real SQLite + HTTP handlers, fake providers, no external messages. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStore } from './store.js'
import { tokenVault } from './security.js'
import { createService } from './service.js'
import { DEFAULT_SETTINGS } from './schedule.js'
import { ServiceError } from './transport.js'

const directory = mkdtempSync(join(tmpdir(), 'stride-notification-check-'))
const path = join(directory, 'test.sqlite')
let store = openStore(path)
let now = Date.parse('2026-11-20T08:30:00Z')
let updates = []
const sent = []
const settings = { ...DEFAULT_SETTINGS, timezone: 'UTC', daily: false, habits: false }
const aliceToken = 'alice-test-credential'
const bobToken = 'bob-test-credential'
const vault = tokenVault('integration-check-secret-123456789012345')
const pocketbase = {
  async authenticate(token) {
    if (token === aliceToken) return { id: 'alice', token }
    if (token === bobToken) return { id: 'bob', token }
    throw new ServiceError('auth-required', 401)
  },
  async records(user) {
    return [{ user: user.id, tbl: 'tasks', data: { id: `task-${user.id}`, title: `Private ${user.id}`,
      status: 'open', date: '2026-11-20', time: '08:00' } }]
  },
}
const telegram = async (method, body) => {
  if (method === 'getMe') return { username: 'stride_notification_bot' }
  if (method === 'getUpdates') { const batch = updates; updates = []; return batch }
  if (method === 'sendMessage') { sent.push(body); return { message_id: sent.length } }
  throw new Error('unexpected provider call')
}
const makeService = () => createService({ store, vault, pocketbase, telegram, configured: true, clock: () => now })
let service = makeService()
async function call(path, token, method = 'GET', body) {
  const result = await service.handle(new Request(`http://127.0.0.1/api/telegram/${path}`, {
    method, headers: { Authorization: token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { code: result.status, body: await result.json() }
}
function start(link, chat, id) {
  const code = new URL(link).searchParams.get('start')
  return { update_id: id, message: { text: `/start ${code}`, from: { id: chat }, chat: { id: chat, type: 'private' } } }
}
try {
  assert.equal((await call('status', '')).code, 401)
  assert.equal((await call('status', aliceToken)).body.connected, false)
  const aliceLink = await call('link', aliceToken, 'POST', settings)
  assert.equal(aliceLink.code, 200)
  assert.equal((await call('link', aliceToken, 'POST', settings)).code, 429)
  assert.equal(store.get('alice').credential.includes(aliceToken), false)
  assert.equal((await call('status', bobToken)).body.connected, false)
  updates = [start(aliceLink.body.link, 1001, 1)]
  await service.pollUpdates()
  assert.equal(store.get('alice').chat, '1001')
  assert.equal((await call('status', bobToken)).body.connected, false)
  updates = [start(aliceLink.body.link, 2002, 2)]
  await service.pollUpdates()
  assert.equal(store.get('alice').chat, '1001', 'a used challenge cannot be replayed')
  const bobLink = await call('link', bobToken, 'POST', settings)
  updates = [start(bobLink.body.link, 1001, 3)]
  await service.pollUpdates()
  assert.equal(store.get('bob').chat, null, 'one chat cannot receive two users data')
  now += 600_001
  updates = [start(bobLink.body.link, 2002, 4)]
  await service.pollUpdates()
  assert.equal(store.get('bob').chat, null, 'expired challenges must not bind')
  const newBobLink = await call('link', bobToken, 'POST', settings)
  const grouped = start(newBobLink.body.link, 2002, 5)
  grouped.message.chat.type = 'group'
  updates = [grouped]
  await service.pollUpdates()
  assert.equal(store.get('bob').chat, null, 'group chats are rejected')
  updates = [start(newBobLink.body.link, 2002, 6)]
  await service.pollUpdates()
  assert.equal(store.get('bob').chat, '2002')
  sent.length = 0
  await service.runNotifications()
  await service.runNotifications()
  assert.equal(sent.length, 2, 'two users, one reminder each, no duplicates')
  assert.equal(sent.find((m) => m.chat_id === '1001').text.includes('Private alice'), true)
  assert.equal(sent.find((m) => m.chat_id === '1001').text.includes('Private bob'), false)
  store.close()
  store = openStore(path)
  service = makeService()
  await service.runNotifications()
  assert.equal(sent.length, 2, 'deduplication survives process restart')
  assert.equal((await call('connection', bobToken, 'DELETE')).code, 200)
  assert.equal(store.get('alice').chat, '1001')
  assert.equal(store.get('bob'), null, 'disconnect deletes credentials and chat')
  assert.equal((await call('test', bobToken, 'POST')).code, 409)
  assert.equal((await call('test', aliceToken, 'POST')).code, 200)
  assert.equal((await call('test', aliceToken, 'POST')).code, 429)
  assert.equal((await call('settings', aliceToken, 'PUT', { ...settings, timezone: 'invalid' })).code, 400)
  assert.equal(store.claim('alice', 'rate-limit-check', now), true)
  store.finish('alice', 'rate-limit-check', 'retry', now + 30_000)
  assert.equal(store.claim('alice', 'rate-limit-check', now), false)
  assert.equal(store.claim('alice', 'rate-limit-check', now + 30_001), true)
  console.log('PASS: auth, isolation, encrypted credentials, one-time/expired/private-chat binding, scheduling, durable dedupe, disconnect, rate limits.')
} finally {
  store.close()
  rmSync(directory, { recursive: true, force: true })
}
