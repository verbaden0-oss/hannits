import { describe, expect, it } from 'vitest'
import type { Checkin, Habit, Task, Weekday } from '../db/types'
import { planReminders, type ReminderPlanInput } from './reminderPlan'

// 2026-12-14 — понедельник.
const DATE = '2026-12-14'
const NOW = new Date(2026, 11, 14, 8, 0).getTime()
const ALL: Weekday[] = [1, 2, 3, 4, 5, 6, 7]

const habit = (id: string, days: Weekday[], time: string | null = '09:00') => ({ id, days, time, archived: false }) as Habit
const task = (id: string, date: string, time: string | null = '10:00', extra: Partial<Task> = {}) =>
  ({ id, date, time, status: 'open', ...extra }) as Task
const done = (habitId: string) => ({ id: `${habitId}:${DATE}`, habitId, date: DATE, status: 'done' }) as Checkin
const plan = (input: Partial<ReminderPlanInput>) =>
  planReminders({ habits: [], checkins: [], tasks: [], reminderTime: null, date: DATE, nowMs: NOW, limit: 60, ...input })

describe('planReminders', () => {
  it('ежедневная привычка занимает одно место', () => {
    expect(plan({ habits: [habit('a', ALL)] }).map((r) => r.trigger)).toEqual([{ type: 'daily', hour: 9, minute: 0 }])
  })

  it('не напоминает сегодня о выполненной привычке и сохраняет остальные дни', () => {
    const triggers = plan({ habits: [habit('a', [1, 3])], checkins: [done('a')] }).map((r) => r.trigger)
    expect(triggers).toEqual([
      { type: 'once', at: new Date(2026, 11, 21, 9, 0) },
      { type: 'weekly', weekday: 3, hour: 9, minute: 0 },
    ])
  })

  it('накопленный, но не завершённый счётчик ещё напоминает', () => {
    const progress = { ...done('a'), status: 'progress' } as Checkin
    expect(plan({ habits: [habit('a', [1])], checkins: [progress] })[0]?.trigger.type).toBe('weekly')
  })

  it('задачи не вытесняются привычками при нехватке мест', () => {
    const habits = Array.from({ length: 20 }, (_, i) => habit(`h${i}`, [1, 2, 3, 4, 5]))
    const result = plan({ habits, tasks: [task('t', '2026-12-20')], reminderTime: '20:00' })
    expect(result).toHaveLength(60)
    expect(result[0]?.kind).toBe('daily')
    expect(result.some((r) => r.kind === 'task')).toBe(true)
  })

  it('пропускает прошедшие, закрытые и отключённые напоминания о задачах', () => {
    const tasks = [
      task('past', DATE, '07:00'),
      task('done', DATE, '10:00', { status: 'done' }),
      task('off', DATE, '10:00', { remindConfigured: true, remind: false }),
      task('no-time', DATE, null),
      task('ok', DATE, '11:00'),
    ]
    const result = plan({ tasks })
    expect(result.map((r) => (r.kind === 'task' ? r.task.id : r.kind))).toEqual(['ok'])
  })
})
