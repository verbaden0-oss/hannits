import { describe, expect, it } from 'vitest'
import type { Task } from '../db/types'
import { agendaDay, agendaGoalTasks, agendaWeek } from './agenda'

function task(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    note: null,
    date: '2025-01-06',
    time: null,
    durationMin: 20,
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
    createdAt: '2025-01-01',
    ...patch,
  }
}

describe('agenda selection', () => {
  const tasks = [
    task('past', { date: '2025-01-05', goalId: 'g1' }),
    task('today', { goalId: 'g1' }),
    task('done', { status: 'done', goalId: 'g1' }),
    task('someday', { date: null, goalId: 'g1' }),
    task('other-goal', { goalId: 'g2' }),
    task('unlinked', { goalId: null }),
  ]

  it('applies selected goal to overdue, current, done and someday groups', () => {
    const day = agendaDay(tasks, '2025-01-06', '2025-01-06', 'g1')
    expect(day.overdue.map(({ id }) => id)).toEqual(['past'])
    expect(day.anytime.map(({ id }) => id)).toEqual(['today'])
    expect(day.done.map(({ id }) => id)).toEqual(['done'])
    expect(day.someday.map(({ id }) => id)).toEqual(['someday'])
    expect(day.openCount).toBe(2)
    expect(day.totalCount).toBe(3)
    expect(day.progressRatio).toBe(1 / 3)
  })

  it('retains unlinked tasks and applies the same filter to weekly counts and minutes', () => {
    const unlinked = agendaDay(tasks, '2025-01-06', '2025-01-06', 'unlinked')
    expect(unlinked.anytime.map(({ id }) => id)).toEqual(['unlinked'])
    const week = agendaWeek(tasks, '2025-01-06', 'g1')
    expect(week.totalCount).toBe(2)
    expect(week.totalMinutes).toBe(40)
  })

  it('does not label today tasks overdue while browsing another date', () => {
    const day = agendaDay(
      [task('today', { date: '2025-01-06' }), task('tomorrow', { date: '2025-01-07' })],
      '2025-01-07',
      '2025-01-06',
      'all',
    )
    expect(day.overdue).toEqual([])
    expect(day.anytime.map(({ id }) => id)).toEqual(['tomorrow'])
    expect(day.openCount).toBe(1)
  })

  it('returns sorted, non-cancelled linked tasks for goal context', () => {
    const linked = agendaGoalTasks([...tasks, task('cancelled', { goalId: 'g1', status: 'cancelled' })], 'g1')
    expect(linked.map(({ id }) => id)).toEqual(expect.arrayContaining(['past', 'today', 'done', 'someday']))
    expect(linked).toHaveLength(4)
  })
})
