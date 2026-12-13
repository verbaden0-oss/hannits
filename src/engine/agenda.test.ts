import { describe, expect, it } from 'vitest'
import type { Task } from '../db/types'
import {
  agendaDay,
  agendaGoalTasks,
  agendaStrip,
  agendaVisibleDay,
  completedDateOfTask,
  completedTasksByDay,
  completedTasksForDate,
  planSectionFromRoute,
} from './agenda'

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

  it('retains unlinked tasks and applies the same filter to the day strip', () => {
    const unlinked = agendaDay(tasks, '2025-01-06', '2025-01-06', 'unlinked')
    expect(unlinked.anytime.map(({ id }) => id)).toEqual(['unlinked'])
    const strip = agendaStrip(tasks, '2025-01-06', 'g1')
    expect(strip.days.find(({ date }) => date === '2025-01-06')?.openCount).toBe(1)
    expect(strip.days.find(({ date }) => date === '2025-01-05')?.openCount).toBe(1)
  })

  it('builds five weeks around the selected week, two of them before it', () => {
    const strip = agendaStrip(tasks, '2025-01-08', 'all')
    expect(strip.start).toBe('2025-01-06')
    expect(strip.days).toHaveLength(35)
    expect(strip.days[0].date).toBe('2024-12-23')
    expect(strip.days[34].date).toBe('2025-01-26')
    expect(strip.days[14]).toEqual({ date: '2025-01-06', openCount: 3 })
  })

  it('opens the Plan section named by the route', () => {
    const route = { tab: null, habit: null, goal: null, date: null }
    expect(planSectionFromRoute(route)).toBe('tasks')
    expect(planSectionFromRoute({ ...route, tab: 'skills' })).toBe('skills')
    expect(planSectionFromRoute({ ...route, tab: 'unknown' })).toBe('tasks')
    expect(planSectionFromRoute({ ...route, habit: 'h1', tab: 'goals' })).toBe('habits')
    expect(planSectionFromRoute({ ...route, goal: 'g1' })).toBe('goals')
    expect(planSectionFromRoute({ ...route, goal: 'none' })).toBe('tasks')
    expect(planSectionFromRoute({ ...route, goal: 'g1', date: '2025-01-06' })).toBe('tasks')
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

  it('keeps completed tasks in place inside visible day groups without dropping them', () => {
    const dayTasks = [
      task('t-done', { status: 'done', time: '10:00', completedAt: '2025-01-06T10:05:00Z' }),
      task('t-open', { status: 'open', time: '13:00' }),
      task('over-closed-today', { date: '2025-01-04', status: 'done', completedAt: '2025-01-06T09:00:00Z' }),
      task('over-closed-earlier', { date: '2025-01-04', status: 'done', completedAt: '2025-01-05T09:00:00Z' }),
      task('someday-closed-today', { date: null, status: 'done', completedAt: '2025-01-06T12:00:00Z' }),
      task('someday-closed-earlier', { date: null, status: 'done', completedAt: '2025-01-05T12:00:00Z' }),
    ]
    const visible = agendaVisibleDay(dayTasks, '2025-01-06', '2025-01-06', 'all')
    expect(visible.timed.map(({ id }) => id)).toEqual(['t-done', 't-open'])
    expect(visible.overdue.map(({ id }) => id)).toEqual(['over-closed-today'])
    expect(visible.someday.map(({ id }) => id)).toEqual(['someday-closed-today'])
  })

  it('groups completed tasks by completion date descending and filters by day', () => {
    const doneTasks = [
      task('d1', { date: '2025-01-05', status: 'done', completedAt: '2025-01-06T15:00:00Z' }),
      task('d2', { date: '2025-01-06', status: 'done', completedAt: '2025-01-06T08:00:00Z' }),
      task('d3', { date: '2025-01-05', status: 'done', completedAt: '2025-01-05T18:00:00Z' }),
      task('open', { date: '2025-01-06', status: 'open' }),
    ]
    expect(completedDateOfTask(doneTasks[0])).toBe('2025-01-06')
    const grouped = completedTasksByDay(doneTasks, 'all')
    expect(grouped.map((g) => g.date)).toEqual(['2025-01-06', '2025-01-05'])
    expect(grouped[0].tasks.map(({ id }) => id)).toEqual(['d1', 'd2'])
    expect(completedTasksForDate(grouped, '2025-01-05').map(({ id }) => id)).toEqual(['d3'])
  })
})
