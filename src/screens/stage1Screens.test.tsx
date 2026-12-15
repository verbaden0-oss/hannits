import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../content/ru'
import type { Habit, Task } from '../db/types'
import { selectNowStep } from '../engine/nowStep'
import { dayRings } from '../engine/rings'
import { tasksForDay } from '../engine/tasks'
import { clearJournalDraft, clearTaskDraft, writeJournalDraft, writeTaskDraft } from '../state/drafts'
import type { JournalEntry } from '../state/journal'
import type { TodayHabit } from '../state/today'
import { JournalComposer } from './journal/JournalComposer'
import { TaskForm } from './plan/TaskSheet'
import { HabitTile } from './today/HabitTile'
import { TodayHero } from './today/TodayHero'

vi.mock('../design/components/ActionMenu', () => ({ ActionMenu: () => null }))

vi.mock('../design/components/Sheet', () => ({
  Sheet: ({ children, footer }: { children?: ReactNode; footer?: ReactNode }) => (
    <div>
      {children}
      {footer}
    </div>
  ),
}))

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  readonly [Symbol.toStringTag] = 'Storage'
  get length() {
    return this.values.size
  }
  clear() {
    this.values.clear()
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Этап 1 аудита: экранные компоненты (черновики и привычки-счётчики)', () => {
  it('восстанавливает черновик новой записи в JournalComposer и не затрагивает правку', () => {
    writeJournalDraft({
      date: '2026-12-15',
      time: '21:15',
      title: 'Вечерние мысли',
      body: 'Сегодня удалось вовремя остановиться.',
      mood: 4,
      energy: 3,
      stress: 2,
      tags: ['итоги дня', 'вечер'],
      tagDraft: '',
      template: 'day',
    })

    const restoredHtml = renderToStaticMarkup(
      <JournalComposer open start={{}} onClose={() => undefined} onSave={async () => undefined} />,
    )
    expect(restoredHtml).toContain('Вечерние мысли')
    expect(restoredHtml).toContain('Сегодня удалось вовремя остановиться.')
    expect(restoredHtml).toContain(ru.journal.discardDraft)

    const existing: JournalEntry = {
      id: 'entry-1',
      date: '2026-12-10',
      time: '10:00',
      title: 'Старая запись',
      body: 'Исходный текст записи.',
      mood: 5,
      energy: null,
      stress: null,
      tags: ['мысли'],
      syncedAt: 1,
    }
    const editHtml = renderToStaticMarkup(
      <JournalComposer open start={{ entry: existing }} onClose={() => undefined} onSave={async () => undefined} />,
    )
    expect(editHtml).toContain('Старая запись')
    expect(editHtml).not.toContain('Вечерние мысли')
    expect(editHtml).not.toContain(ru.journal.discardDraft)
    clearJournalDraft()
  })

  it('восстанавливает черновик новой задачи в TaskForm и не затрагивает существующую задачу', () => {
    writeTaskDraft({
      title: 'Записаться к врачу',
      note: 'Взять результаты анализов',
      date: '2026-12-16',
      time: '14:30',
      remind: true,
      duration: '30',
      priority: '2',
      repeat: 'none',
      goalId: '',
      habitId: '',
      skillId: '',
      practiceKey: '',
    })

    const newTaskHtml = renderToStaticMarkup(
      <TaskForm
        formId="test-task-form"
        active
        task={null}
        defaultGoalId="goal-9"
        onDone={() => undefined}
        onCanSaveChange={() => undefined}
      />,
    )
    expect(newTaskHtml).toContain('Записаться к врачу')
    expect(newTaskHtml).toContain(ru.plan.task.draftRestored)
    expect(newTaskHtml).toContain(ru.plan.task.discardDraft)

    const existingTask: Task = {
      id: 't-1',
      title: 'Существующая задача',
      note: null,
      date: '2026-12-15',
      time: null,
      durationMin: null,
      priority: 1,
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
      createdAt: '2026-12-15',
    }
    const editTaskHtml = renderToStaticMarkup(
      <TaskForm
        formId="test-task-edit"
        active
        task={existingTask}
        onDone={() => undefined}
        onCanSaveChange={() => undefined}
      />,
    )
    expect(editTaskHtml).toContain('Существующая задача')
    expect(editTaskHtml).not.toContain('Записаться к врачу')
    expect(editTaskHtml).not.toContain(ru.plan.task.draftRestored)
    clearTaskDraft()
  })

  it('показывает «+1» в TodayHero и отметку мини со счётчиком в HabitTile', () => {
    const step = selectNowStep({
      hour: 11,
      habits: [
        {
          id: 'water',
          title: 'Вода',
          time: '10:00',
          done: false,
          counter: { count: 1, target: 3, unit: 'стакан' },
        },
      ],
      tasks: [],
      practice: [],
      reflectionDone: false,
    })

    const date = '2026-12-15'
    const totals = { doneHabits: 0, plannedHabits: 1, doneMinutes: 0, plannedMinutes: 0 }
    const heroHtml = renderToStaticMarkup(
      <MemoryRouter>
        <TodayHero
          view={{
            ...totals,
            rings: dayRings({ ...totals, reflectionDone: false }),
            hasWeekHistory: false,
            week: [],
          }}
          day={{ ...tasksForDay([], date), date, next: [], someday: [], openCount: 0 }}
          nowStep={step}
          onNowAction={vi.fn()}
          onOpenTask={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(heroHtml).toContain(ru.today.nowCounterAction(1, 3, 'стакан'))

    const habit: Habit = {
      id: 'water',
      catalogId: null,
      title: 'Вода',
      mini: '1 стакан',
      full: '3 стакана',
      anchor: null,
      days: [1, 2, 3, 4, 5, 6, 7],
      time: null,
      progression: ['3 стакана'],
      level: 0,
      levelChangedAt: null,
      icon: 'droplets',
      color: 'blue',
      identity: null,
      place: null,
      fallback: null,
      allowance: null,
      contractSigned: null,
      targetCount: 3,
      unit: 'стакан',
      weeklyTarget: null,
      createdAt: '2026-12-01',
      archived: false,
    }
    const row: TodayHabit = {
      habit,
      status: 'mini',
      scheduled: true,
      streak: 1,
      paused: false,
      canFreeze: true,
      yesterdayOpen: false,
      yesterdayFrozen: false,
      history: ['done'],
      historyLabel: '1/1',
      target: 3,
      count: 1,
      unit: 'стакан',
      weeklyTarget: null,
      weekDone: 0,
    }
    const tileHtml = renderToStaticMarkup(
      <HabitTile
        row={row}
        onToggle={() => undefined}
        onCount={() => undefined}
        onOpenDetails={() => undefined}
        menu={{ label: 'Меню', items: [] }}
      />,
    )
    expect(tileHtml).toContain(`${ru.today.tileMini} · ${ru.today.counter(1, 3, 'стакан')}`)
  })
})
