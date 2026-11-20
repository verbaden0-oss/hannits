/** Real SQLite/handlers with synthetic sessions only. No network or actual Telegram credentials. */
import assert from 'node:assert/strict'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStore } from './store.js'
import { createService } from './service.js'
import { DEFAULT_SETTINGS } from './schedule.js'
import { ServiceError } from './transport.js'

const directory = mkdtempSync(join(tmpdir(), 'stride-history-'))
const path = join(directory, 'history.sqlite')
// Exercise an existing installation, not just a new database.
const legacy = new Database(path)
legacy.exec(`CREATE TABLE deliveries (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(user_id,key));
  INSERT INTO deliveries VALUES ('alice','task:legacy-private-id','failed',1000,1);`)
legacy.close()
let store = openStore(path)
let now = Date.parse('2026-11-20T08:30:00Z')
let failure = null
let recordTime = '08:00'
const settings = { ...DEFAULT_SETTINGS, daily: false, habits: false }
const vault = { encrypt: (value) => value, decrypt: (value) => value }
const pocketbase = {
  async authenticate(token) {
    if (!['alice', 'bob', 'new-user'].includes(token)) throw new ServiceError('auth-required', 401)
    return { id: token, token }
  },
  async records() {
    return [{ tbl: 'tasks', data: { id: 'private-task-id', title: 'Private message content',
      status: 'open', date: '2026-11-20', time: recordTime } }]
  },
}
const telegram = async () => { if (failure) throw new ServiceError(failure, 503, 30); return {} }
let service = createService({ store, vault, pocketbase, telegram, configured: true, clock: () => now })
async function read(token, suffix = '', method = 'GET', handler = service) {
  const response = await handler.handle(new Request(`http://example.test/api/telegram/history${suffix}`, {
    method, headers: { Authorization: token },
  }))
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  return { status: response.status, body: await response.json() }
}
function put(id) {
  store.put({ id, credential: id, chat: `private-chat-${id}`, settings, state: 'linked' })
}
function record(key, state, result = null) {
  assert.equal(store.claim('alice', key, now), true)
  store.finish('alice', key, state, now + 30_000, result, now)
}
try {
  put('alice')
  put('bob')
  assert.equal((await read('')).status, 401)
  assert.equal((await read('expired')).status, 401)
  assert.deepEqual((await read('new-user')).body, { items: [] })
  assert.equal(store.get('new-user'), null, 'reading must not create an account')
  assert.deepEqual((await read('alice')).body.items, [
    { kind: 'task', state: 'failed', at: 1000, attempts: 1 },
  ], 'legacy errors remain generic; migration preserves the journal')
  record('habit:private-habit-id', 'sent')
  now++
  record('task:blocked', 'failed', 'bot-blocked')
  now++
  record('task:uncertain', 'failed', 'delivery-uncertain')
  now++
  record('daily:retry', 'retry', 'rate-limited')
  now++
  assert.equal(store.claim('alice', 'task:interrupted', now), true)
  const history = (await read('alice', '?user_id=bob&limit=999999')).body.items
  assert.deepEqual(history.map((item) => item.state), ['uncertain', 'rate-limited', 'uncertain', 'blocked', 'sent', 'failed'])
  assert.equal(history[1].at, now - 1, 'retry timestamp is the attempt, not the future deadline')
  assert.deepEqual((await read('bob', '?user_id=alice')).body.items, [], 'query parameters cannot select another user')
  assert.equal((await read('alice', '', 'POST')).status, 405)
  const disabled = createService({ store, vault, pocketbase, telegram, configured: false })
  assert.deepEqual((await read('alice', '', 'GET', disabled)).body.items, history)
  for (const item of history) {
    assert.deepEqual(Object.keys(item).sort(), ['at', 'attempts', 'kind', 'state'])
    assert.equal(JSON.stringify(item).includes('private'), false)
  }
  store.skipRetries('alice', [], now)
  assert.equal((await read('alice')).body.items.find((item) => item.kind === 'daily').state, 'skipped')
  assert.equal(store.claim('alice', 'daily:retry', now + 60_000), false, 'skipped reminders cannot be sent later')
  for (let index = 0; index < 15; index++) {
    now++
    record(`task:bounded-${index}`, 'sent')
  }
  const limited = await read('alice')
  assert.equal(limited.body.items.length, 10)
  assert.equal(limited.body.items[0].at, now)
  assert.equal(limited.body.items[9].at, now - 9)
  store.close()
  store = openStore(path)
  assert.equal(store.history('alice').length, 10, 'history survives restart and repeated migration')

  // Scheduler outcomes reach the same private projection, not just manually seeded rows.
  store.remove('alice')
  put('alice')
  store.remove('bob')
  for (const [code, expected] of [['bot-blocked', 'blocked'], ['delivery-uncertain', 'uncertain'],
    ['server-unavailable', 'failed'], ['rate-limited', 'rate-limited']]) {
    store.remove('alice')
    put('alice')
    failure = code
    service = createService({ store, vault, pocketbase, telegram, configured: true, clock: () => now })
    await service.runNotifications()
    assert.equal(store.history('alice')[0].state, expected, code)
    assert.equal(store.history('alice')[0].at, now)
    store.setMeta('backoff', 0)
  }
  for (let attempt = 2; attempt <= 4; attempt++) {
    now += 31_000
    await service.runNotifications()
    store.setMeta('backoff', 0)
  }
  assert.equal(store.history('alice')[0].state, 'skipped', 'four rate limits exhaust retry budget')
  assert.equal(store.history('alice')[0].attempts, 4)
  assert.equal(store.claim('alice', 'task:private-task-id:2026-11-20:08:00', now + 60_000), false)

  store.remove('alice')
  put('alice')
  await service.runNotifications()
  store.setMeta('backoff', 0)
  recordTime = '12:00'
  now += 31_000
  await service.runNotifications()
  assert.equal(store.history('alice')[0].state, 'skipped', 'no longer eligible retry is skipped')
  store.setMeta('backoff', 0)
  recordTime = '08:00'
  failure = null
  store.remove('alice')
  put('alice')
  await service.runNotifications()
  assert.equal(store.history('alice')[0].state, 'sent')
  const count = store.history('alice').length
  await service.runNotifications()
  assert.equal(store.history('alice').length, count, 'deduplication does not create fake skip entries')
  store.clean(now + 46 * 86400_000)
  assert.deepEqual(store.history('alice'), [], 'retention remains bounded to 45 days')
  store.claim('alice', 'daily:disconnect', now)
  const disconnected = await service.handle(new Request('http://example.test/api/telegram/connection', {
    method: 'DELETE', headers: { Authorization: 'alice' },
  }))
  assert.equal(disconnected.status, 200)
  assert.deepEqual((await read('alice')).body.items, [], 'disconnect deletes history with the user')
  console.log('PASS: private bounded history, authentication, safe fields, migration, retention, restart, scheduler outcomes and disconnect.')
} finally {
  store.close()
  rmSync(directory, { recursive: true, force: true })
}
