import { describe, expect, it } from 'vitest'
import type { Task } from '../db/types'
import { completeTask, nextOccurrence, nextTasks, openTaskCount, overdueTasks, rescheduleTask, somedayTasks, sortTasks, tasksForDay, weekLoad } from './tasks'

function task(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    note: null,
    date: '2026-11-18',
    time: null,
    durationMin: null,
    priority: 2,
    status: 'open',
    completedAt: null,
    goalId: null,
    habitId: null,
    skillId: null,
    practiceKey: null,
    repeat: 'none',
    seriesId: null,
    remind: false,
    sortOrder: 0,
    createdAt: '2026-11-01',
    ...patch,
  }
}

describe('tasksForDay', () => {
  it('делит день на просрочку, время, любое время и выполненные', () => {
    const list = [
      task('late', { date: '2026-11-17' }),
      task('nine', { time: '09:00' }),
      task('seven', { time: '07:00' }),
      task('any'),
      task('done', { status: 'done', completedAt: '2026-11-18T10:00:00Z' }),
      task('tomorrow', { date: '2026-11-19' }),
    ]
    const day = tasksForDay(list, '2026-11-18')
    expect(day.overdue.map((t) => t.id)).toEqual(['late'])
    expect(day.timed.map((t) => t.id)).toEqual(['seven', 'nine'])
    expect(day.anytime.map((t) => t.id)).toEqual(['any'])
    expect(day.done.map((t) => t.id)).toEqual(['done'])
  })

  it('задача без даты не считается просроченной', () => {
    expect(overdueTasks([task('someday', { date: null })], '2026-11-18')).toEqual([])
  })

  it('задачи без даты собираются в «когда-нибудь»', () => {
    const list = [task('someday', { date: null }), task('dated'), task('closed', { date: null, status: 'done' })]
    expect(somedayTasks(list).map((t) => t.id)).toEqual(['someday'])
  })

  it('при равном времени выше важность, затем ручной порядок', () => {
    const list = [task('low', { time: '09:00', priority: 1 }), task('high', { time: '09:00', priority: 3 }), task('second', { time: '09:00', priority: 3, sortOrder: 1 })]
    expect(sortTasks(list).map((t) => t.id)).toEqual(['high', 'second', 'low'])
  })
})

describe('nextOccurrence', () => {
  it('каждый день, раз в неделю и по будням через выходные', () => {
    expect(nextOccurrence(task('d', { repeat: 'daily' }), '2026-11-18')).toBe('2026-11-19')
    expect(nextOccurrence(task('w', { repeat: 'weekly' }), '2026-11-18')).toBe('2026-11-25')
    // 2026-11-20 — пятница, следующий будний день — понедельник 23-го.
    expect(nextOccurrence(task('wd', { repeat: 'weekdays', date: '2026-11-20' }), '2026-11-20')).toBe('2026-11-23')
  })

  it('без повтора или без даты — null', () => {
    expect(nextOccurrence(task('n'), '2026-11-18')).toBeNull()
    expect(nextOccurrence(task('someday', { repeat: 'daily', date: null }), '2026-11-18')).toBeNull()
  })
})

describe('статусы и нагрузка', () => {
  it('завершение и возврат в работу', () => {
    const done = completeTask(task('t'), '2026-11-18T12:00:00Z')
    expect(done.status).toBe('done')
    expect(done.completedAt).toBe('2026-11-18T12:00:00Z')
    const back = rescheduleTask(done, '2026-11-20')
    expect(back.status).toBe('open')
    expect(back.completedAt).toBeNull()
    expect(back.date).toBe('2026-11-20')
  })

  it('нагрузка недели считает минуты и пропускает отменённые', () => {
    const list = [
      task('a', { date: '2026-11-16', durationMin: 30 }),
      task('b', { date: '2026-11-16', durationMin: 15 }),
      task('c', { date: '2026-11-16', status: 'cancelled', durationMin: 60 }),
      task('d', { date: '2026-11-22', durationMin: 10 }),
    ]
    const week = weekLoad(list, '2026-11-16')
    expect(week).toHaveLength(7)
    expect(week[0]).toMatchObject({ date: '2026-11-16', count: 2, minutes: 45 })
    expect(week[6]).toMatchObject({ date: '2026-11-22', count: 1, minutes: 10 })
  })

  it('карточка дня берёт просрочку раньше сегодняшних', () => {
    const list = [task('today', { time: '08:00' }), task('late', { date: '2026-11-17' }), task('any')]
    expect(nextTasks(list, '2026-11-18', 3).map((t) => t.id)).toEqual(['late', 'today', 'any'])
    expect(nextTasks(list, '2026-11-18', 1).map((t) => t.id)).toEqual(['late'])
  })

  it('открытые считаются без выполненных', () => {
    expect(openTaskCount([task('a'), task('b', { status: 'done' }), task('c', { status: 'cancelled' })])).toBe(1)
  })
})
