import { describe, expect, it, vi } from 'vitest'
import { createService } from './service.js'
import { tokenVault } from './security.js'

function makeStore(user) {
  const meta = new Map()
  const callbacks = new Map()
  let sequence = 1
  let current = { ...user }
  return {
    get: (id) => current.id === id ? current : null,
    getByChat: (chat) => current.chat === String(chat) ? current : null,
    put: (next) => { current = { ...next } },
    remove: () => { current = null },
    users: () => current ? [current] : [],
    hasWork: () => Boolean(current?.chat && current.state === 'linked'),
    pendingExpiry: () => 0,
    claim: () => true,
    finish: () => {},
    skipRetries: () => {},
    meta: (key) => meta.get(key) ?? null,
    setMeta: (key, value) => meta.set(key, String(value)),
    saveCallback: (userId, payload, expires) => {
      const id = String(sequence++).padStart(16, '0')
      callbacks.set(id, { userId, payload, expires })
      return id
    },
    readCallback: (id, userId, now) => {
      const row = callbacks.get(id)
      return row?.userId === userId && row.expires > now ? row.payload : null
    },
    removeCallback: (id, userId) => {
      if (callbacks.get(id)?.userId === userId) callbacks.delete(id)
    },
    clean: () => {},
  }
}

describe('Telegram text assistant flow', () => {
  it('keeps Stride summary, AI proposal confirmation, and undo inside the linked private chat', async () => {
    const vault = tokenVault('test-secret-key-at-least-32-characters-long!')
    const now = Date.parse('2026-11-23T10:00:00Z')
    const store = makeStore({
      id: 'user-1',
      credential: vault.encrypt('valid-jwt-token-1234567890'),
      chat: '777',
      settings: { habits: true, tasks: true, daily: true, commands: true, dailyTime: '08:00', timezone: 'Europe/Kyiv' },
      state: 'linked',
      error: null,
      tested_at: 0,
      push_subscription: null,
    })

    const serverRecords = [
      { tbl: 'tasks', rid: 'existing-task', deleted: false, clientUpdatedAt: 100, data: {
        id: 'existing-task', title: 'Существующее дело', date: '2026-11-23', time: '15:00',
        status: 'open', priority: 2, postponedCount: 0,
      } },
      { tbl: 'habits', rid: 'habit-1', deleted: false, clientUpdatedAt: 100, data: {
        id: 'habit-1', title: 'Прогулка', days: [1, 2, 3, 4, 5, 6, 7], archived: false,
      } },
    ]
    const batches = [[
      { update_id: 1, message: { chat: { id: 777, type: 'private' }, from: { id: 777 }, text: '/today' } },
      { update_id: 2, message: { chat: { id: 777, type: 'private' }, from: { id: 777 }, text: 'Добавь звонок семье сегодня в 17:00' } },
    ]]
    let batchIndex = 0
    const sent = []
    const edits = []
    const tg = vi.fn(async (method, body) => {
      if (method === 'getUpdates') return batches[batchIndex++] ?? []
      if (method === 'sendMessage') sent.push(body)
      if (method === 'editMessageText') edits.push(body)
      return {}
    })

    const coach = {
      dispatch: vi.fn(async (request) => {
        const payload = await request.json()
        expect(payload.history).toEqual([])
        expect(payload.snapshot.tasks[0].title).toBe('Существующее дело')
        return Response.json({
          crisis: false,
          reply: 'Подготовил предложение. Проверь его перед сохранением.',
          proposals: [{
            title: 'Добавить звонок семье',
            ctaLabel: 'Добавить задачу',
            action: {
              kind: 'create_task',
              title: 'Позвонить семье',
              date: '2026-11-23',
              time: '17:00',
              priority: 2,
              durationMin: null,
              goalId: null,
              skillId: null,
              practiceKey: null,
              remind: true,
            },
          }],
        })
      }),
    }

    const pocketbase = {
      authenticate: vi.fn(async () => ({ id: 'user-1', token: 'refreshed-jwt-token-123456' })),
      records: vi.fn(async () => serverRecords.filter((row) => !row.deleted)),
      putRecord: vi.fn(async (_session, update) => {
        const index = serverRecords.findIndex((row) => row.tbl === update.tbl && row.rid === update.rid)
        if (index >= 0) serverRecords[index] = { ...serverRecords[index], ...update }
        else serverRecords.push({ ...update })
        return { clientUpdatedAt: update.clientUpdatedAt }
      }),
    }

    const service = createService({
      store,
      vault,
      pocketbase,
      telegram: tg,
      configured: true,
      vapid: null,
      coach,
      clock: () => now,
    })

    await service.pollUpdates()
    expect(sent[0].text).toContain('Существующее дело')
    expect(sent[0].text).toContain('Прогулка')
    expect(coach.dispatch).toHaveBeenCalledTimes(1)
    expect(sent[1].text).toContain('Подготовил предложение')
    const confirmData = sent[1].reply_markup.inline_keyboard[0][0].callback_data
    expect(confirmData).toMatch(/^k:[a-f0-9]{16}$/)
    expect(pocketbase.putRecord).not.toHaveBeenCalled()

    batches.push([{
      update_id: 3,
      callback_query: {
        id: 'confirm-1',
        from: { id: 777 },
        data: confirmData,
        message: { message_id: 42, chat: { id: 777, type: 'private' }, text: sent[1].text },
      },
    }])
    await service.pollUpdates()
    expect(pocketbase.putRecord).toHaveBeenCalledTimes(1)
    expect(serverRecords.find((row) => row.data?.title === 'Позвонить семье')?.deleted).toBe(false)
    const undoData = edits[0].reply_markup.inline_keyboard[0][0].callback_data

    batches.push([{
      update_id: 4,
      callback_query: {
        id: 'undo-1',
        from: { id: 777 },
        data: undoData,
        message: { message_id: 42, chat: { id: 777, type: 'private' }, text: edits[0].text },
      },
    }])
    await service.pollUpdates()
    expect(pocketbase.putRecord).toHaveBeenCalledTimes(2)
    expect(serverRecords.find((row) => row.data?.title === 'Позвонить семье')?.deleted).toBe(true)
  })

  it('does not send free text to the AI until the user enables Telegram commands', async () => {
    const vault = tokenVault('test-secret-key-at-least-32-characters-long!')
    const store = makeStore({
      id: 'user-1',
      credential: vault.encrypt('valid-jwt-token-1234567890'),
      chat: '777',
      settings: { habits: true, tasks: true, daily: true, commands: false, dailyTime: '08:00', timezone: 'UTC' },
      state: 'linked',
      error: null,
      tested_at: 0,
      push_subscription: null,
    })
    const messages = []
    const coach = { dispatch: vi.fn() }
    const service = createService({
      store,
      vault,
      pocketbase: { authenticate: vi.fn(), records: vi.fn() },
      telegram: async (method, body) => {
        if (method === 'getUpdates') return [
          { update_id: 1, message: { chat: { id: 777, type: 'private' }, from: { id: 777 }, voice: { file_id: 'voice-file' } } },
          { update_id: 2, message: { chat: { id: 777, type: 'private' }, from: { id: 777 }, text: 'Создай задачу' } },
        ]
        if (method === 'sendMessage') messages.push(body)
        return {}
      },
      configured: true,
      vapid: null,
      coach,
      clock: () => Date.parse('2026-11-23T10:00:00Z'),
    })

    await service.pollUpdates()
    expect(coach.dispatch).not.toHaveBeenCalled()
    expect(messages[0].text).toContain('Голосовые сообщения пока не поддерживаются')
    expect(messages[1].text).toContain('/ai_on')
  })
})
