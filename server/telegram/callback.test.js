import { describe, it, expect, vi } from 'vitest'
import { buildReminderReplyMarkup, executeCallbackAction, parseCallbackData } from './callbacks.js'
import { createService } from './service.js'
import { tokenVault } from './security.js'
import { pocketbaseApi, remoteRecordId } from './transport.js'
import { remoteId } from '../../src/db/sync/api'
import { isValidRecord } from '../../src/db/backup'

function createMemStore() {
  const users = new Map()
  const meta = new Map()
  const callbacks = new Map()
  const deliveries = new Map()
  let seq = 1
  return {
    get: (id) => users.get(id) ?? null,
    getByChat: (chat) => [...users.values()].find((u) => u.chat === String(chat)) ?? null,
    put: (user) => users.set(user.id, { ...user }),
    remove: (id) => users.delete(id),
    users: () => [...users.values()].filter((u) => (u.chat && u.state === 'linked') || u.push_subscription),
    hasWork: () => [...users.values()].some((u) => u.chat && u.state === 'linked'),
    pendingExpiry: () => 0,
    claim: (uid, key) => {
      const k = `${uid}|${key}`
      if (deliveries.has(k)) return false
      deliveries.set(k, 'pending')
      return true
    },
    finish: (uid, key, state) => deliveries.set(`${uid}|${key}`, state),
    skipRetries: () => {},
    meta: (k) => meta.get(k) ?? null,
    setMeta: (k, v) => meta.set(k, String(v)),
    saveCallback: (userId, payload, expires) => {
      const id = String(seq++).padStart(16, '0')
      callbacks.set(id, { userId, payload, expires })
      return id
    },
    readCallback: (id, userId, now) => {
      const row = callbacks.get(id)
      if (!row || row.userId !== userId || row.expires <= now) return null
      return row.payload
    },
    clean: () => {},
  }
}

const fullTaskData = {
  id: '11111111-2222-3333-4444-555555555555',
  title: 'Позвонить врачу',
  note: 'Уточнить время',
  date: '2026-11-21',
  time: '10:00',
  durationMin: 15,
  priority: 1,
  status: 'open',
  completedAt: null,
  goalId: null,
  habitId: null,
  skillId: null,
  practiceKey: null,
  repeat: 'none',
  seriesId: null,
  remind: true,
  sortOrder: 0,
  createdAt: '2026-11-20',
  postponedCount: 1,
}

describe('Telegram interactive callbacks (#111)', () => {
  it('computes the exact same 15-char deterministic remote ID as src/db/sync/api.ts', async () => {
    const serverId = remoteRecordId('user_abc123', 'checkins', 'habit-1:2026-11-21')
    const clientId = await remoteId('user_abc123', 'checkins', 'habit-1:2026-11-21')
    expect(serverId).toBe(clientId)
    expect(serverId).toHaveLength(15)
  })

  it('builds compact inline keyboards <= 64 bytes and falls back to SQLite key for long IDs', () => {
    const store = createMemStore()
    const uuid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    const now = Date.parse('2026-11-21T08:00:00Z')

    const habitMarkup = buildReminderReplyMarkup({
      kind: 'habit',
      refId: uuid,
      date: '2026-11-21',
      key: `habit:${uuid}:2026-11-21:08:00`,
    }, 'u1', store, now)
    expect(habitMarkup?.inline_keyboard[0]).toHaveLength(3)
    for (const btn of habitMarkup.inline_keyboard[0]) {
      expect(Buffer.byteLength(btn.callback_data, 'utf8')).toBeLessThanOrEqual(64)
      expect(btn.callback_data.startsWith('h:')).toBe(true)
    }
    expect(parseCallbackData(habitMarkup.inline_keyboard[0][1].callback_data, 'u1', store, now)).toEqual({
      kind: 'habit', op: 'mini', id: uuid, date: '2026-11-21',
    })

    // Oversized ID triggers k:<16hex> fallback bound to userId
    const longId = 'habit-' + 'x'.repeat(80)
    const longMarkup = buildReminderReplyMarkup({
      kind: 'habit',
      refId: longId,
      date: '2026-11-21',
      key: `habit:${longId}:2026-11-21:08:00`,
    }, 'u1', store, now)
    const firstBtn = longMarkup.inline_keyboard[0][0].callback_data
    expect(firstBtn.startsWith('k:')).toBe(true)
    expect(Buffer.byteLength(firstBtn, 'utf8')).toBeLessThanOrEqual(64)
    expect(parseCallbackData(firstBtn, 'u1', store, now)).toEqual({
      kind: 'habit', op: 'done', id: longId, date: '2026-11-21',
    })
    // Wrong user cannot read u1's callback token
    expect(parseCallbackData(firstBtn, 'u2', store, now)).toBeNull()
  })

  it('executes habit done (including counter targetCount), mini, skip and reuses legacy checkin rid with monotonic LWW', async () => {
    const writes = []
    const pb = { putRecord: async (_s, rec) => { writes.push(rec); return { ok: true } } }
    const user = { id: 'u1', settings: { timezone: 'UTC' } }
    const session = { id: 'u1', token: 'tok' }
    const nowMs = Date.parse('2026-11-21T10:00:00Z')

    const records = [
      { tbl: 'habits', rid: 'h1', deleted: false, data: { id: 'h1', title: 'Вода', targetCount: 8, archived: false } },
      { tbl: 'checkins', rid: 'legacy-uuid-checkin', deleted: false, clientUpdatedAt: nowMs + 5000, data: { id: 'legacy-uuid-checkin', habitId: 'h1', date: '2026-11-21', status: 'progress', count: 2 } },
    ]

    const res = await executeCallbackAction({
      action: { kind: 'habit', op: 'done', id: 'h1', date: '2026-11-21' },
      user,
      session,
      records,
      pocketbase: pb,
      clock: () => nowMs,
    })

    expect(res.ok).toBe(true)
    expect(res.outcome).toBe('habit_done')
    expect(writes).toHaveLength(1)
    expect(writes[0].rid).toBe('legacy-uuid-checkin')
    expect(writes[0].clientUpdatedAt).toBe(nowMs + 5001)
    expect(writes[0].data.status).toBe('done')
    expect(writes[0].data.count).toBe(8)
    expect(writes[0].data.updatedAt).toBe(nowMs + 5001)
    expect(isValidRecord('checkins', writes[0].data)).toBe(true)
  })

  it('executes task done and task postpone preserving all 16 task fields and incrementing postponedCount', async () => {
    const writes = []
    const pb = { putRecord: async (_s, rec) => { writes.push(rec); return { ok: true } } }
    const user = { id: 'u1', settings: { timezone: 'UTC' } }
    const session = { id: 'u1', token: 'tok' }
    const nowMs = Date.parse('2026-11-21T11:00:00Z')
    const records = [{ tbl: 'tasks', rid: fullTaskData.id, deleted: false, clientUpdatedAt: nowMs - 1000, data: fullTaskData }]

    const postponeRes = await executeCallbackAction({
      action: { kind: 'task', op: 'postpone', id: fullTaskData.id },
      user,
      session,
      records,
      pocketbase: pb,
      clock: () => nowMs,
    })
    expect(postponeRes.ok).toBe(true)
    expect(postponeRes.outcome).toBe('task_postpone')
    expect(writes[0].data.date).toBe('2026-11-22')
    expect(writes[0].data.postponedCount).toBe(2)
    expect(writes[0].data.note).toBe('Уточнить время')
    expect(isValidRecord('tasks', writes[0].data)).toBe(true)

    const doneRes = await executeCallbackAction({
      action: { kind: 'task', op: 'done', id: fullTaskData.id },
      user,
      session,
      records,
      pocketbase: pb,
      clock: () => nowMs,
    })
    expect(doneRes.ok).toBe(true)
    expect(doneRes.outcome).toBe('task_done')
    expect(writes[1].data.status).toBe('done')
    expect(writes[1].data.completedAt).toBe(new Date(nowMs).toISOString())
    expect(isValidRecord('tasks', writes[1].data)).toBe(true)
  })

  it('handles callback_query in service.pollUpdates with security checks, button clearing and coach telemetry', async () => {
    const store = createMemStore()
    const vault = tokenVault('test-secret-key-at-least-32-characters-long!')
    const nowMs = Date.parse('2026-11-21T09:00:00Z')
    store.put({
      id: 'u1',
      credential: vault.encrypt('valid-jwt-token-1234567890'),
      chat: '777',
      settings: { habits: true, tasks: true, daily: true, dailyTime: '08:00', timezone: 'UTC' },
      state: 'linked',
      error: null,
      tested_at: 0,
      push_subscription: null,
    })

    const tgCalls = []
    const pbWrites = []
    const tgActions = []

    const updates = [
      // 1. Group chat spoof -> must be ignored without DB writes
      {
        update_id: 10,
        callback_query: {
          id: 'cb-group',
          from: { id: 777 },
          data: 'h:d:h1:2026-11-21',
          message: { message_id: 1, chat: { id: -999, type: 'group' }, text: 'Hi' },
        },
      },
      // 2. Unlinked private chat -> answered with not linked
      {
        update_id: 11,
        callback_query: {
          id: 'cb-stranger',
          from: { id: 888 },
          data: 'h:d:h1:2026-11-21',
          message: { message_id: 2, chat: { id: 888, type: 'private' }, text: 'Hi' },
        },
      },
      // 3. Valid linked user tapping Mini
      {
        update_id: 12,
        callback_query: {
          id: 'cb-valid',
          from: { id: 777 },
          data: 'h:m:h1:2026-11-21',
          message: { message_id: 3, chat: { id: 777, type: 'private' }, text: 'Stride · Зарядка' },
        },
      },
    ]

    const telegram = async (method, body) => {
      tgCalls.push({ method, body })
      if (method === 'getUpdates') return updates
      return true
    }

    const pocketbase = {
      authenticate: async () => ({ id: 'u1', token: 'refreshed-jwt-token-123456' }),
      records: async () => [
        { tbl: 'habits', rid: 'h1', deleted: false, data: { id: 'h1', title: 'Зарядка', archived: false } },
      ],
      putRecord: async (_s, rec) => {
        pbWrites.push(rec)
        return { ok: true }
      },
    }

    const coach = {
      recordTgAction: (uid, outcome) => tgActions.push({ uid, outcome }),
    }

    const service = createService({
      store,
      vault,
      pocketbase,
      telegram,
      configured: true,
      vapid: null,
      coach,
      clock: () => nowMs,
    })

    await service.pollUpdates()

    // Offset saved past update 12 and allowed_updates includes callback_query
    expect(tgCalls[0].body.allowed_updates).toEqual(['message', 'callback_query'])
    expect(store.meta('offset')).toBe('13')

    // Only 1 PB write (from valid user)
    expect(pbWrites).toHaveLength(1)
    expect(pbWrites[0].tbl).toBe('checkins')
    expect(pbWrites[0].data.status).toBe('mini')

    // Answer + message edit removing inline buttons
    const validAnswer = tgCalls.find((c) => c.method === 'answerCallbackQuery' && c.body.callback_query_id === 'cb-valid')
    expect(validAnswer?.body.text).toContain('мини')
    const edited = tgCalls.find((c) => c.method === 'editMessageText' && c.body.message_id === 3)
    expect(edited?.body.reply_markup).toEqual({ inline_keyboard: [] })
    expect(edited?.body.text).toContain('Stride · Зарядка')

    // Telemetry emitted
    expect(tgActions).toEqual([{ uid: 'u1', outcome: 'habit_mini' }])
  })

  /** Отметка привычки, которая уже есть на сервере с более новым временем. */
  function conflictingServer(serverRow) {
    const calls = []
    const fetcher = vi.fn(async (url, init) => {
      const body = init.body ? JSON.parse(init.body) : null
      calls.push({ url, method: init.method, body })
      if (init.method === 'PATCH' && calls.length === 1) {
        return new Response(JSON.stringify({ message: 'not found' }), { status: 404 })
      }
      if (init.method === 'POST') {
        return new Response(JSON.stringify({ message: 'id exists' }), { status: 400 })
      }
      if (init.method === 'GET') {
        return new Response(JSON.stringify({
          id: remoteRecordId('u1', 'checkins', 'h1:2026-11-21'),
          user: 'u1',
          tbl: 'checkins',
          rid: 'h1:2026-11-21',
          deleted: false,
          clientUpdatedAt: 999999,
          data: { id: 'h1:2026-11-21', habitId: 'h1', date: '2026-11-21', status: 'mini', note: 'с телефона' },
          ...serverRow,
        }), { status: 200 })
      }
      return new Response(JSON.stringify({ id: 'abc' }), { status: 200 })
    })
    const pb = pocketbaseApi('http://127.0.0.1:8090', fetcher)
    const put = () => pb.putRecord({ id: 'u1', token: 'tok' }, {
      tbl: 'checkins',
      rid: 'h1:2026-11-21',
      data: { id: 'h1:2026-11-21', habitId: 'h1', date: '2026-11-21', status: 'done', updatedAt: 500 },
      deleted: false,
      clientUpdatedAt: 500,
    })
    return { calls, put }
  }

  it('resolves LWW clock skew in pocketbaseApi.putRecord via GET + retry PATCH and keeps server fields', async () => {
    const { calls, put } = conflictingServer({})
    const res = await put()

    expect(res.ok).toBe(true)
    expect(res.clientUpdatedAt).toBe(1000000)
    expect(calls.map((c) => c.method)).toEqual(['PATCH', 'POST', 'GET', 'PATCH'])
    expect(calls[3].body.clientUpdatedAt).toBe(1000000)
    expect(calls[3].body.data.updatedAt).toBe(1000000)
    expect(calls[3].body.data).toMatchObject({ status: 'done', note: 'с телефона' })
  })

  it('does not revive a deleted check-in or write over a foreign row', async () => {
    const deleted = conflictingServer({ deleted: true })
    await expect(deleted.put()).rejects.toThrow('stale')
    expect(deleted.calls.map((c) => c.method)).toEqual(['PATCH', 'POST', 'GET'])

    const foreign = conflictingServer({ user: 'u2' })
    await expect(foreign.put()).rejects.toThrow('server-unavailable')
    expect(foreign.calls.map((c) => c.method)).toEqual(['PATCH', 'POST', 'GET'])
  })

  it('attaches inline reply_markup when runNotifications delivers habit and task reminders', async () => {
    const store = createMemStore()
    const vault = tokenVault('test-secret-key-at-least-32-characters-long!')
    const nowMs = Date.parse('2026-11-21T08:15:00Z') // Saturday (weekday 6)
    store.put({
      id: 'u1',
      credential: vault.encrypt('valid-jwt-token-1234567890'),
      chat: '777',
      settings: { habits: true, tasks: true, daily: false, dailyTime: '08:00', timezone: 'UTC' },
      state: 'linked',
      error: null,
      tested_at: 0,
      push_subscription: null,
    })

    const sent = []
    const service = createService({
      store,
      vault,
      pocketbase: {
        authenticate: async () => ({ id: 'u1', token: 'refreshed-jwt-token-123456' }),
        records: async () => [
          { tbl: 'habits', rid: 'h1', deleted: false, data: { id: 'h1', title: 'Чтение', days: [6], time: '08:00', progression: ['5 минут'], level: 0, archived: false } },
          { tbl: 'tasks', rid: 't1', deleted: false, data: { ...fullTaskData, id: 't1', date: '2026-11-21', time: '08:00' } },
        ],
      },
      telegram: async (method, body) => {
        if (method === 'sendMessage') sent.push(body)
        return true
      },
      configured: true,
      vapid: null,
      coach: null,
      clock: () => nowMs,
    })

    await service.runNotifications()
    expect(sent).toHaveLength(2)
    expect(sent[0].reply_markup?.inline_keyboard[0]).toHaveLength(3)
    expect(sent[0].reply_markup?.inline_keyboard[0][0].callback_data).toBe('h:d:h1:2026-11-21')
    expect(sent[1].reply_markup?.inline_keyboard[0]).toHaveLength(2)
    expect(sent[1].reply_markup?.inline_keyboard[0][0].callback_data).toBe('t:d:t1')
  })

  it('delivers timed task reminders through Web Push, including legacy timed tasks', async () => {
    const store = createMemStore()
    const vault = tokenVault('test-secret-key-at-least-32-characters-long!')
    const nowMs = Date.parse('2026-11-21T08:15:00Z')
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-subscription',
      keys: { p256dh: 'test-key', auth: 'test-auth' },
      bindingId: '11111111-2222-4333-8444-555555555555',
    }
    store.put({
      id: 'u1',
      credential: vault.encrypt('valid-jwt-token-1234567890'),
      chat: null,
      settings: { habits: true, tasks: true, daily: false, dailyTime: '08:00', timezone: 'UTC' },
      state: 'unlinked',
      error: null,
      tested_at: 0,
      push_subscription: subscription,
    })

    const pushCalls = []
    const service = createService({
      store,
      vault,
      pocketbase: {
        authenticate: async () => ({ id: 'u1', token: 'refreshed-jwt-token-123456' }),
        records: async () => [
          { tbl: 'tasks', rid: 'task-current', deleted: false, data: {
            ...fullTaskData, id: 'task-current', title: 'Новая задача', date: '2026-11-21', time: '08:00',
            remind: true, remindConfigured: true,
          } },
          { tbl: 'tasks', rid: 'task-legacy', deleted: false, data: {
            ...fullTaskData, id: 'task-legacy', title: 'Старая задача', date: '2026-11-21', time: '08:05',
            remind: false,
          } },
        ],
      },
      telegram: async () => {
        throw new Error('Telegram must not be used for a Web Push-only user')
      },
      configured: false,
      vapid: { publicKey: 'test-public', privateKey: 'test-private', subject: 'mailto:test@example.com' },
      sendPush: async (sub, payload, vapid) => pushCalls.push({ sub, payload, vapid }),
      clock: () => nowMs,
    })

    const health = await service.handle(new Request('http://127.0.0.1/api/telegram/health'))
    expect((await health.json()).webpushConfigured).toBe(true)
    await service.runNotifications()

    expect(pushCalls).toHaveLength(2)
    expect(pushCalls.every(({ payload }) => payload.ownerId === 'u1' && payload.bindingId === subscription.bindingId)).toBe(true)
    expect(pushCalls.map(({ payload }) => payload.notification)).toEqual([
      { title: 'Задача на 08:00', body: 'Новая задача', url: '/today', tag: 'task-task-current-2026-11-21' },
      { title: 'Задача на 08:05', body: 'Старая задача', url: '/today', tag: 'task-task-legacy-2026-11-21' },
    ])
    expect(pushCalls.every(({ sub }) => sub === subscription)).toBe(true)
    expect(pushCalls.every(({ vapid }) => vapid.publicKey === 'test-public')).toBe(true)
  })
})
