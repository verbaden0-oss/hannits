import { describe, expect, it } from 'vitest'
import type { Goal, Task } from '../db/types'
import { activeGoals, goalDaysLeft, goalDeadlineState, goalIsComplete, goalNextStep, goalProgress } from './goals'

function goal(id: string, patch: Partial<Goal> = {}): Goal {
  return {
    id,
    title: id,
    why: null,
    targetDate: null,
    status: 'active',
    milestones: [],
    habitId: null,
    skillId: null,
    createdAt: '2026-11-01',
    ...patch,
  }
}

function task(id: string, goalId: string, done = false): Task {
  return {
    id,
    title: id,
    note: null,
    date: '2026-11-18',
    time: null,
    durationMin: null,
    priority: 2,
    status: done ? 'done' : 'open',
    completedAt: done ? '2026-11-18T10:00:00Z' : null,
    goalId,
    habitId: null,
    skillId: null,
    practiceKey: null,
    repeat: 'none',
    seriesId: null,
    remind: false,
    sortOrder: 0,
    createdAt: '2026-11-01',
  }
}

describe('goalProgress', () => {
  it('складывает этапы и связанные задачи', () => {
    const g = goal('g', { milestones: [{ id: 'm1', title: 'Первый', done: true }, { id: 'm2', title: 'Второй', done: false }] })
    const tasks = [task('t1', 'g', true), task('t2', 'g'), task('other', 'x', true)]
    expect(goalProgress(g, tasks)).toEqual({ done: 2, total: 4, ratio: 0.5, hasPlan: true })
  })

  it('без этапов и задач плана нет', () => {
    expect(goalProgress(goal('g'), [])).toEqual({ done: 0, total: 0, ratio: 0, hasPlan: false })
  })

  it('отменённые задачи не входят в прогресс', () => {
    expect(goalProgress(goal('g'), [{ ...task('t', 'g'), status: 'cancelled' }]).total).toBe(0)
  })
})

describe('goalNextStep', () => {
  it('сначала невыполненный этап, затем открытая задача', () => {
    const withMilestone = goal('g', { milestones: [{ id: 'm', title: 'Шаг', done: false }] })
    expect(goalNextStep(withMilestone, [])?.kind).toBe('milestone')
    const onlyTasks = goal('g')
    const step = goalNextStep(onlyTasks, [task('t', 'g')])
    expect(step?.kind).toBe('task')
    expect(goalNextStep(onlyTasks, [task('done', 'g', true)])).toBeNull()
  })
})

describe('сроки', () => {
  it('без срока, скоро, в срок, просрочено и готово', () => {
    expect(goalDeadlineState(goal('none'), '2026-11-18')).toBe('none')
    expect(goalDeadlineState(goal('soon', { targetDate: '2026-11-20' }), '2026-11-18')).toBe('soon')
    expect(goalDeadlineState(goal('ok', { targetDate: '2026-12-10' }), '2026-11-18')).toBe('ok')
    expect(goalDeadlineState(goal('late', { targetDate: '2026-11-10' }), '2026-11-18')).toBe('overdue')
    expect(goalDeadlineState(goal('done', { status: 'done', targetDate: '2026-11-10' }), '2026-11-18')).toBe('done')
  })

  it('дни до срока считаются со знаком', () => {
    expect(goalDaysLeft(goal('g', { targetDate: '2026-11-20' }), '2026-11-18')).toBe(2)
    expect(goalDaysLeft(goal('g', { targetDate: '2026-11-10' }), '2026-11-18')).toBe(-8)
    expect(goalDaysLeft(goal('g'), '2026-11-18')).toBeNull()
  })
})

describe('activeGoals и завершение', () => {
  it('активные — со сроком раньше, затем без срока', () => {
    const list = [goal('none'), goal('late', { targetDate: '2026-12-01' }), goal('soon', { targetDate: '2026-11-20' }), goal('done', { status: 'done' })]
    expect(activeGoals(list).map((g) => g.id)).toEqual(['soon', 'late', 'none'])
  })

  it('цель завершена, когда все шаги и задачи выполнены', () => {
    const g = goal('g', { milestones: [{ id: 'm', title: 'Шаг', done: true }] })
    expect(goalIsComplete(g, [task('t', 'g', true)])).toBe(true)
    expect(goalIsComplete(g, [task('t', 'g')])).toBe(false)
    expect(goalIsComplete(goal('empty'), [])).toBe(false)
  })
})
