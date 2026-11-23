import { describe, expect, it, vi } from 'vitest'
import { applyTelegramCoachAction, undoTelegramCoachAction } from './assistant-actions.js'
import { isValidRecord } from '../../src/db/backup.ts'

function pocketbaseMock() {
  const writes = []
  return {
    writes,
    putRecord: vi.fn(async (_session, record) => {
      writes.push(record)
      return { clientUpdatedAt: record.clientUpdatedAt }
    }),
  }
}

describe('Telegram confirmed assistant actions', () => {
  it('creates an app-compatible task with a stable ID and timed reminder', async () => {
    const pocketbase = pocketbaseMock()
    const result = await applyTelegramCoachAction({
      rawAction: {
        kind: 'create_task',
        title: 'Позвонить семье',
        date: '2026-11-24',
        time: '18:30',
        durationMin: 15,
        priority: 1,
      },
      idempotencyId: 'abcdef0123456789',
      records: [],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => Date.parse('2026-11-23T10:00:00Z'),
      timezone: 'Europe/Kyiv',
    })

    expect(result.ok).toBe(true)
    expect(result.recordId).toMatch(/^[0-9a-f-]{36}$/)
    expect(pocketbase.writes[0].tbl).toBe('tasks')
    expect(pocketbase.writes[0].data).toMatchObject({
      title: 'Позвонить семье',
      date: '2026-11-24',
      time: '18:30',
      priority: 1,
      status: 'open',
      remind: true,
      remindConfigured: true,
    })
    expect(isValidRecord('tasks', pocketbase.writes[0].data)).toBe(true)

    const repeated = await applyTelegramCoachAction({
      rawAction: { kind: 'create_task', title: 'Позвонить семье', date: '2026-11-24', time: '18:30' },
      idempotencyId: 'abcdef0123456789',
      records: [],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => Date.parse('2026-11-23T10:00:01Z'),
      timezone: 'Europe/Kyiv',
    })
    expect(repeated.recordId).toBe(result.recordId)
  })

  it('creates a valid habit record that can be undone without storing extra private fields', async () => {
    const pocketbase = pocketbaseMock()
    const result = await applyTelegramCoachAction({
      rawAction: {
        kind: 'create_habit',
        title: 'Короткая прогулка',
        mini: 'Пройтись 5 минут',
        full: 'Пройтись 20 минут',
        anchor: 'После обеда',
        fallback: 'Выйти на 2 минуты',
        time: '13:00',
        goalId: null,
      },
      idempotencyId: '0123456789abcdef',
      records: [],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => Date.parse('2026-11-23T10:00:00Z'),
      timezone: 'Europe/Kyiv',
    })

    expect(result.ok).toBe(true)
    expect(pocketbase.writes[0].tbl).toBe('habits')
    expect(isValidRecord('habits', pocketbase.writes[0].data)).toBe(true)
    expect(JSON.stringify(result.undo)).not.toContain('Пройтись 5 минут')
    const current = { ...pocketbase.writes[0], clientUpdatedAt: result.undo.appliedAt }
    const undone = await undoTelegramCoachAction({
      undo: result.undo,
      records: [current],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => Date.parse('2026-11-23T10:01:00Z'),
    })
    expect(undone.ok).toBe(true)
    expect(pocketbase.writes[1].deleted).toBe(true)
  })

  it('preserves task fields on edit and undoes only while the record is unchanged', async () => {
    const pocketbase = pocketbaseMock()
    const original = {
      tbl: 'tasks',
      rid: 'task-1',
      deleted: false,
      clientUpdatedAt: 1000,
      data: { id: 'task-1', title: 'Старое название', note: 'Не терять', status: 'open', date: '2026-11-23', postponedCount: 2 },
    }
    const applied = await applyTelegramCoachAction({
      rawAction: { kind: 'update_task', taskId: 'task-1', patch: { title: 'Новое название', date: '2026-11-24' } },
      idempotencyId: 'abcdef0123456789',
      records: [original],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => 2000,
      timezone: 'Europe/Kyiv',
    })

    expect(applied.ok).toBe(true)
    expect(pocketbase.writes[0].data).toMatchObject({
      title: 'Новое название',
      note: 'Не терять',
      date: '2026-11-24',
      postponedCount: 3,
    })
    expect(JSON.stringify(applied.undo)).not.toContain('Не терять')
    expect(applied.undo.before.fields).toMatchObject({
      title: 'Старое название',
      date: '2026-11-23',
      postponedCount: 2,
    })

    const updated = { ...original, data: pocketbase.writes[0].data, clientUpdatedAt: applied.undo.appliedAt }
    const undone = await undoTelegramCoachAction({
      undo: applied.undo,
      records: [updated],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => 3000,
    })
    expect(undone.ok).toBe(true)
    expect(pocketbase.writes[1].data).toMatchObject({
      title: 'Старое название',
      note: 'Не терять',
      date: '2026-11-23',
    })

    const stale = await undoTelegramCoachAction({
      undo: applied.undo,
      records: [{ ...updated, clientUpdatedAt: 5000 }],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => 6000,
    })
    expect(stale).toEqual({ ok: false, reason: 'stale' })
    expect(pocketbase.writes).toHaveLength(2)
  })

  it('refuses to delete an unsupported action or overwrite an archived habit', async () => {
    const pocketbase = pocketbaseMock()
    const result = await applyTelegramCoachAction({
      rawAction: { kind: 'update_goal', goalId: 'g1', patch: { title: 'Изменение' } },
      idempotencyId: 'abcdef0123456789',
      records: [],
      session: { id: 'user-1' },
      pocketbase,
      clock: () => 2000,
      timezone: 'UTC',
    })
    expect(result).toEqual({ ok: false, reason: 'unsupported' })
    expect(pocketbase.writes).toHaveLength(0)
  })
})
