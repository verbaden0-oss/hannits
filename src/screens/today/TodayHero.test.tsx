import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../../content/ru'
import type { Task } from '../../db/types'
import type { NowStep } from '../../engine/nowStep'
import { dayRings } from '../../engine/rings'
import { nextTasks, tasksForDay } from '../../engine/tasks'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { completeTodayTask, offerTaskUndo } from '../plan/taskCompletion'
import { resolveTaskLink, todayTaskLink } from '../plan/taskLink'
import { TodayHero, type TodayHeroProps } from './TodayHero'
import { taskButtonId } from './todayTaskLink'

const date = '2026-12-14'
const task: Task = {
  id: 'task-1', title: 'Подготовить план первого занятия', date, time: '18:00', note: null,
  priority: 1, status: 'open', completedAt: null, durationMin: null, goalId: null, habitId: null,
  skillId: null, practiceKey: null, repeat: 'none', seriesId: null, remind: false, sortOrder: 0, createdAt: date,
}
const sameTitle = { ...task, id: 'other + /?#', time: '09:00' }
const now: NowStep = { kind: 'task', id: task.id, title: task.title, at: task.time, due: true }
const totals = { doneHabits: 2, plannedHabits: 3, doneMinutes: 5, plannedMinutes: 10 }
const view: TodayHeroProps['view'] = {
  ...totals,
  rings: dayRings({ ...totals, reflectionDone: false }),
  hasWeekHistory: true,
  week: [{ weekday: 1, date, isToday: true, ratio: 0.5, future: false }],
}

function renderHero(tasks: Task[], nowStep: NowStep | null, data = view) {
  const day = {
    ...tasksForDay(tasks, date), date, next: nextTasks(tasks, date, 3), someday: [], openCount: tasks.length,
  }
  return renderToStaticMarkup(
    <MemoryRouter>
      <TodayHero view={data} day={day} nowStep={nowStep} onNowAction={vi.fn()} onOpenTask={vi.fn()} />
    </MemoryRouter>,
  )
}

describe('TodayHero', () => {
  it('shows a matching task once, with both actions before the rings and the whole plan count', () => {
    const html = renderHero([task, { ...task, time: null, id: 'later' }, { ...task, time: null, id: 'third' }], now)
    expect(html.split(task.title)).toHaveLength(2)
    expect(html).toContain(ru.today.nowTaskTime(ru.today.nowTitle, '18:00'))
    expect(html).toContain(`id="${taskButtonId(task.id)}"`)
    expect(html).toContain(ru.today.nowTaskAction)
    expect(html).toContain(ru.today.nowTaskDone)
    expect(html).toContain('role="img"')
    expect(html.indexOf(ru.today.nowTaskDone)).toBeLessThan(html.indexOf('role="img"'))
    expect(html).toContain(`${ru.plan.todayCardTitle} · ${ru.plan.taskCount(3)}`)
    expect(html).toContain(`aria-label="${ru.plan.addTask}"`)
    expect(html).not.toContain(ru.plan.task.toggleLabel(task.title))
  })

  it('keeps two independently addressable tasks even if the titles match', () => {
    const html = renderHero([task, sameTitle], now)
    expect(html).toContain(`id="${taskButtonId(task.id)}"`)
    expect(html).toContain(`id="${taskButtonId(sameTitle.id)}"`)
    expect(html).toContain(`aria-label="${ru.plan.task.toggleLabel(sameTitle.title)}"`)
    expect(html).toContain('09:00')
    expect(html.split(`>${task.title}<`)).toHaveLength(3)
  })

  it('keeps a distinct overdue task and its quick action, including beside a habit with the same ID', () => {
    const overdue = { ...task, date: '2026-12-13', title: 'Другая задача' }
    const html = renderHero([overdue], { ...now, kind: 'habit', title: 'Чтение' })
    expect(html).toContain(ru.today.nowHabitAction)
    expect(html).toContain(ru.plan.task.overdueShort)
    expect(html).toContain(`>${overdue.title}<`)
    expect(html).toContain(ru.plan.task.toggleLabel(overdue.title))
  })

  it('puts a useful action first when there are no plans, without a week toggle for absent history', () => {
    const html = renderHero([], null, { ...view, hasWeekHistory: false, week: [] })
    expect(html.match(/<button[^>]*>(.*?)<\/button>/)?.[1]).toContain(ru.today.heroAddTask)
    expect(html).toContain(ru.plan.todayCardEmpty)
    expect(html).not.toContain(ru.today.nowTaskDone)
    expect(html).not.toContain('aria-expanded=')
  })

  it('collapses the week separately from the daily ring values', () => {
    const html = renderHero([task], now)
    expect(html).toContain(ru.today.dialLabel(2, 3, ru.today.ringMinutes(5, 10), ru.today.ringReflectionTodo))
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-current="date"')
    expect(html).toMatch(/<ul [^>]*hidden=""/)
    expect(html.indexOf('role="img"')).toBeLessThan(html.indexOf('aria-expanded='))
  })
})

describe('Today task links', () => {
  it('opens the exact id and carries the origin only for that link', () => {
    const { to, state } = todayTaskLink(sameTitle.id)
    const url = new URL(to, 'https://example.org')
    expect(url.pathname).toBe('/plan')
    const tasks = [task, sameTitle]
    expect(resolveTaskLink(url.searchParams, state, tasks, true)).toEqual({ task: sameTitle, fromToday: true })
    expect(resolveTaskLink(url.searchParams, null, tasks, true)?.fromToday).toBe(false)
    expect(resolveTaskLink(url.searchParams, todayTaskLink(task.id).state, tasks, true)?.fromToday).toBe(false)
  })

  it('distinguishes pending load, absent link and deleted task without matching by title', () => {
    const params = new URLSearchParams({ task: task.id })
    const { state } = todayTaskLink(task.id)
    expect(resolveTaskLink(params, state, [], false)).toBeNull()
    expect(resolveTaskLink(new URLSearchParams(), state, [task], true)).toBeNull()
    expect(resolveTaskLink(params, state, [sameTitle], true)).toEqual({ task: undefined, fromToday: true })
  })
})

describe('Today task completion', () => {
  const original = useTaskStore.getState()
  afterEach(() => {
    useTaskStore.setState(original)
    useUiStore.setState({ toasts: [] })
  })

  it('offers undo for the exact completed task even after the preview changes', async () => {
    const toggle = vi.fn(async (id: string) => {
      const item = useTaskStore.getState().tasks.find((it) => it.id === id)
      const next: Task = item?.status === 'open'
        ? { ...item, status: 'done', completedAt: '2026-12-14T13:30:00Z' }
        : task
      useTaskStore.setState({ tasks: [sameTitle, next] })
    })
    useTaskStore.setState({ tasks: [task, sameTitle], toggle })
    await completeTodayTask(task.id)
    const [toast] = useUiStore.getState().toasts
    expect(toast.message).toBe(ru.plan.task.doneToast)
    expect(toast.action?.label).toBe(ru.common.undo)
    await completeTodayTask(task.id)
    expect(toggle).toHaveBeenCalledTimes(1)
    toast.action?.run()
    expect(toggle.mock.calls).toEqual([[task.id], [task.id]])
    expect(useTaskStore.getState().tasks).toEqual([sameTitle, task])
  })

  it('does not re-complete a task already reopened elsewhere or undo a newer completion', () => {
    const toggle = vi.fn(async () => undefined)
    const done: Task = { ...task, status: 'done', completedAt: '2026-12-14T13:30:00Z' }
    useTaskStore.setState({ tasks: [done], toggle })
    offerTaskUndo(task.id)
    const [toast] = useUiStore.getState().toasts
    useTaskStore.setState({ tasks: [task] })
    toast.action?.run()
    useTaskStore.setState({ tasks: [{ ...done, completedAt: '2026-12-14T14:30:00Z' }] })
    toast.action?.run()
    expect(toggle).not.toHaveBeenCalled()
  })

  it('reports undo failure and leaves the completed task intact', async () => {
    const done: Task = { ...task, status: 'done', completedAt: '2026-12-14T13:30:00Z' }
    const toggle = vi.fn().mockRejectedValue(new Error('undo failed'))
    useTaskStore.setState({ tasks: [done], toggle })
    offerTaskUndo(task.id)
    useUiStore.getState().toasts[0].action?.run()
    await Promise.resolve()
    expect(toggle).toHaveBeenCalledWith(task.id)
    expect(useTaskStore.getState().tasks).toEqual([done])
    expect(useUiStore.getState().toasts.at(-1)?.message).toBe(ru.common.saveError)
  })

  it('reports missing tasks and failed writes without claiming completion', async () => {
    const toggle = vi.fn().mockRejectedValue(new Error('write failed'))
    useTaskStore.setState({ tasks: [task], toggle })
    await completeTodayTask(sameTitle.id)
    await completeTodayTask(task.id)
    expect(toggle.mock.calls).toEqual([[task.id]])
    expect(useUiStore.getState().toasts.map((item) => item.message)).toEqual([ru.plan.task.missing, ru.common.saveError])
  })
})
