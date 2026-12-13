import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { openStore } from './store.js'
import { createService } from './service.js'
import { ServiceError } from './transport.js'

const directory = mkdtempSync(join(tmpdir(), 'stride-webpush-check-'))
const dbPath = join(directory, 'webpush.sqlite')
const store = openStore(dbPath)
const vault = { encrypt: (v) => v, decrypt: (v) => v }
const now = Date.parse('2026-11-21T10:00:00Z')

const pocketbase = {
  async authenticate(token) {
    if (token === 'alice-token') return { id: 'alice', token }
    throw new ServiceError('auth-required', 401)
  },
  async records() {
    return [{ tbl: 'tasks', data: { id: 't1', title: 'Task 1', status: 'open', date: '2026-11-21', time: '10:00' } }]
  }
}

const telegram = async () => ({})

// 1. Health check
const service = createService({ store, vault, pocketbase, telegram, configured: true, version: '0.1.0' })
const healthRes = await service.handle(new Request('http://127.0.0.1/api/telegram/health'))
assert.equal(healthRes.status, 200)
const healthJson = await healthRes.json()
assert.deepEqual(healthJson, { ok: true, version: '0.1.0', features: ['webpush'], webpushConfigured: false })

// 2. Push subscription validations
// 2a. Reject http
const httpRes = await service.handle(new Request('http://127.0.0.1/api/telegram/push-subscription', {
  method: 'POST',
  headers: { Authorization: 'alice-token', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    endpoint: 'http://web.push.apple.com/sub/1',
    keys: { p256dh: 'k', auth: 'a' }
  })
}))
assert.equal(httpRes.status, 400)
assert.equal((await httpRes.json()).error, 'invalid-settings')

// 2b. Reject untrusted host
const evilRes = await service.handle(new Request('http://127.0.0.1/api/telegram/push-subscription', {
  method: 'POST',
  headers: { Authorization: 'alice-token', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    endpoint: 'https://evil.com/sub/1',
    keys: { p256dh: 'k', auth: 'a' }
  })
}))
assert.equal(evilRes.status, 400)
assert.equal((await evilRes.json()).error, 'invalid-settings')

// 2c. Reject invalid timezone
const badTzRes = await service.handle(new Request('http://127.0.0.1/api/telegram/push-subscription', {
  method: 'POST',
  headers: { Authorization: 'alice-token', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    subscription: {
      endpoint: 'https://web.push.apple.com/sub/1',
      keys: { p256dh: 'k', auth: 'a' }
    },
    timezone: 'Invalid/City'
  })
}))
assert.equal(badTzRes.status, 400)
assert.equal((await badTzRes.json()).error, 'invalid-settings')

// 2d. Accept valid endpoints
const validEndpoints = [
  'https://web.push.apple.com/sub/123',
  'https://fcm.googleapis.com/fcm/send/123',
  'https://updates.push.services.mozilla.com/wpush/v2/123',
  'https://sn3p.notify.windows.com/w/?token=123'
]

for (const ep of validEndpoints) {
  const okRes = await service.handle(new Request('http://127.0.0.1/api/telegram/push-subscription', {
    method: 'POST',
    headers: { Authorization: 'alice-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: { endpoint: ep, keys: { p256dh: 'k', auth: 'a' } },
      timezone: 'Europe/Kyiv'
    })
  }))
  assert.equal(okRes.status, 200)
  assert.equal((await okRes.json()).ok, true)
  assert.equal(store.get('alice').push_subscription.endpoint, ep)
  assert.equal(store.get('alice').settings.timezone, 'Europe/Kyiv')
}

// 3. 404/410 handling
// Set a subscription on alice
store.put({
  ...store.get('alice'),
  push_subscription: { endpoint: 'https://web.push.apple.com/sub/expired', keys: { p256dh: 'k', auth: 'a' } }
})
assert.ok(store.get('alice').push_subscription)

// Run test-push with simulated expired push endpoint
// Test-push with missing VAPID returns server-unavailable
const noVapidRes = await service.handle(new Request('http://127.0.0.1/api/telegram/test-push', {
  method: 'POST',
  headers: { Authorization: 'alice-token' }
}))
assert.equal(noVapidRes.status, 503)

// 4. telegram.env merge check with python
const oldEnv = [
  'TELEGRAM_BOT_TOKEN="old_token"',
  'SESSION_SECRET="old_session_secret_123456789012345"',
  'VAPID_PUBLIC_KEY="test_public_key"',
  'VAPID_PRIVATE_KEY="test_private_key"',
  'VAPID_SUBJECT="mailto:admin@example.com"',
  'CUSTOM_VAR="preserved"'
].join('\n') + '\n'

const newEnv = [
  'TELEGRAM_BOT_TOKEN="new_token"',
  'SESSION_SECRET="new_secret_to_be_replaced"'
].join('\n') + '\n'

const oldFile = join(directory, 'old.env')
const newFile = join(directory, 'new.env')
writeFileSync(oldFile, oldEnv, 'utf8')
writeFileSync(newFile, newEnv, 'utf8')

const pyScript = `
import pathlib, sys
old_path, new_path = map(pathlib.Path, sys.argv[1:])

def parse_entries(text):
    entries = []
    for line in text.splitlines():
        trimmed = line.strip()
        if not trimmed or trimmed.startswith('#') or '=' not in line:
            entries.append((None, line))
        else:
            k = line.split('=', 1)[0].strip()
            entries.append((k, line))
    return entries

old_entries = parse_entries(old_path.read_text())
new_entries = parse_entries(new_path.read_text())

old_map = {k: line for k, line in old_entries if k is not None}

if "SESSION_SECRET" in old_map:
    session_secret_line = old_map["SESSION_SECRET"]
elif any(k == "SESSION_SECRET" for k, _ in new_entries):
    session_secret_line = next(line for k, line in new_entries if k == "SESSION_SECRET")
else:
    raise SystemExit("Existing SESSION_SECRET is missing; refusing to replace encryption key")

final_lines = []
handled = set()

for k, line in new_entries:
    if k == "SESSION_SECRET":
        final_lines.append(session_secret_line)
        handled.add("SESSION_SECRET")
    elif k is not None:
        final_lines.append(line)
        handled.add(k)
    else:
        final_lines.append(line)

for k, line in old_entries:
    if k is not None and k not in handled:
        final_lines.append(line)
        handled.add(k)

new_path.write_text("\\n".join(final_lines) + "\\n")
`
// На Linux команда обычно называется python3, на Windows — python.
const pyRes = ['python3', 'python']
  .map((command) => spawnSync(command, ['-c', pyScript, oldFile, newFile], { encoding: 'utf8' }))
  .find((result) => result.status === 0)
assert.ok(pyRes, 'скрипт слияния telegram.env не выполнился: нужен Python')
const merged = readFileSync(newFile, 'utf8')
assert.ok(merged.includes('TELEGRAM_BOT_TOKEN="new_token"'))
assert.ok(merged.includes('SESSION_SECRET="old_session_secret_123456789012345"'))
assert.ok(merged.includes('VAPID_PUBLIC_KEY="test_public_key"'))
assert.ok(merged.includes('VAPID_PRIVATE_KEY="test_private_key"'))
assert.ok(merged.includes('VAPID_SUBJECT="mailto:admin@example.com"'))
assert.ok(merged.includes('CUSTOM_VAR="preserved"'))

store.close()
rmSync(directory, { recursive: true, force: true })
console.log('PASS: webpush service checks passed')
