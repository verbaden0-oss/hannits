import { describe, expect, it } from 'vitest'
import { parseChatSnapshot } from '../coach/chat-snapshot-schema.js'
import {
  buildTelegramSnapshot,
  formatTelegramToday,
  isExplicitTelegramAction,
  parseTelegramCommand,
  supportsTelegramAction,
  telegramActionId,
} from './assistant.js'

describe('Telegram assistant context and commands', () => {
  it('recognizes private bot commands with optional bot username', () => {
    expect(parseTelegramCommand('/TODAY@StrideBot')).toBe('today')
    expect(parseTelegramCommand('/ai_on')).toBe('ai_on')
    expect(parseTelegramCommand('помоги спланировать день')).toBeNull()
  })

  it('detects direct action requests without treating thoughts or negation as commands', () => {
    expect(isExplicitTelegramAction('Добавь задачу позвонить врачу завтра')).toBe(true)
    expect(isExplicitTelegramAction('Можешь, пожалуйста, перенести задачу на пятницу?')).toBe(true)
    expect(isExplicitTelegramAction('Я хочу, чтобы ты создал привычку прогулки')).toBe(true)
    expect(isExplicitTelegramAction('Я думаю, может, стоит добавить привычку')).toBe(false)
    expect(isExplicitTelegramAction('Не добавляй пока новую задачу')).toBe(false)
    expect(telegramActionId('user-1', 42, 0)).toBe(telegramActionId('user-1', 42, 0))
    expect(telegramActionId('user-1', 42, 0)).not.toBe(telegramActionId('user-1', 42, 1))
  })

  it('builds a limited snapshot without private reflection text', () => {
    const snapshot = buildTelegramSnapshot([
      { tbl: 'habits', rid: 'h1', deleted: false, data: { id: 'h1', title: 'Прогулка', mini: '5 минут', days: [1, 2, 3, 4, 5, 6, 7], progression: ['5 минут', '20 минут'], level: 0 } },
      { tbl: 'tasks', rid: 't1', deleted: false, data: { id: 't1', title: 'Позвонить', status: 'open', date: '2026-11-23', priority: 1 } },
      { tbl: 'reflections', rid: 'r1', deleted: false, data: { note: 'Секретная личная запись' } },
      { tbl: 'thoughtRecords', rid: 'tr1', deleted: false, data: { automaticThought: 'Не отправлять автоматически' } },
    ], { timezone: 'Europe/Kyiv' }, Date.parse('2026-11-23T10:00:00Z'))

    expect(snapshot.habits.map((item) => item.id)).toEqual(['h1'])
    expect(snapshot.tasks.map((item) => item.id)).toEqual(['t1'])
    expect(JSON.stringify(snapshot)).not.toContain('Секретная личная запись')
    expect(JSON.stringify(snapshot)).not.toContain('Не отправлять автоматически')
    expect(snapshot.recoveryMeta.enabled).toBe(false)
  })

  it('shows only today tasks and scheduled habits in the personal summary', () => {
    const text = formatTelegramToday([
      { tbl: 'tasks', rid: 'today', deleted: false, data: { title: 'Купить продукты', date: '2026-11-23', time: '18:00', status: 'open' } },
      { tbl: 'tasks', rid: 'later', deleted: false, data: { title: 'Позже', date: '2026-11-24', status: 'open' } },
      { tbl: 'habits', rid: 'h1', deleted: false, data: { id: 'h1', title: 'Прогулка', days: [1, 2, 3, 4, 5, 6, 7] } },
      { tbl: 'habits', rid: 'h2', deleted: false, data: { id: 'h2', title: 'Не сегодня', days: [2], weeklyTarget: 3 } },
    ], { timezone: 'Europe/Kyiv' }, Date.parse('2026-11-23T10:00:00Z'))

    expect(text).toContain('Купить продукты')
    expect(text).not.toContain('Позже')
    expect(text).toContain('Прогулка')
    expect(text).not.toContain('Не сегодня')
  })

  it('allows only single task or habit proposals supported in Telegram', () => {
    expect(supportsTelegramAction({ kind: 'create_task', title: 'Позвонить' })).toBe(true)
    expect(supportsTelegramAction({ kind: 'create_habit', title: 'Ходить', goalId: null })).toBe(true)
    expect(supportsTelegramAction({ kind: 'create_habit', title: 'Ходить', goalId: 'goal-1' })).toBe(false)
    expect(supportsTelegramAction({ kind: 'update_goal', goalId: 'goal-1' })).toBe(false)
    expect(supportsTelegramAction({ kind: 'split_task', taskId: 't1' })).toBe(false)
  })

  it('produces a snapshot accepted by parseChatSnapshot even with 5+ completed tasks in 7d', () => {
    const records = Array.from({ length: 6 }, (_, i) => ({
      tbl: 'tasks',
      rid: `done-${i}`,
      deleted: false,
      data: {
        id: `done-${i}`,
        title: `Готовая задача ${i + 1}`,
        status: 'done',
        completedAt: '2026-11-23T09:00:00.000Z',
      },
    }))
    const snapshot = buildTelegramSnapshot(records, { timezone: 'Europe/Kyiv' }, Date.parse('2026-11-23T10:00:00Z'))
    expect(snapshot.completedTasks7d.count).toBe(6)
    expect(snapshot.completedTasks7d.recentTitles).toHaveLength(3)
    expect(parseChatSnapshot(snapshot)).not.toBeNull()
  })
})
