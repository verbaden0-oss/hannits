import './plan-goal.css'
import { useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Plus, X } from 'lucide-react'
import { Shell, AddIcon } from './_shared/Shell'
import { demoGoals, demoTasks, type DemoTask } from './_shared/fixtures'

type ViewMode = 'day' | 'week'
type GoalFilter = 'all' | 'unlinked' | string

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const monthNames = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const ruDate = (date: Date) => `${date.getDate()} ${monthNames[date.getMonth()]}`
const dayStart = (date: Date) => {
  const result = new Date(date)
  result.setHours(12, 0, 0, 0)
  return result
}
const addDate = (date: Date, amount: number) => {
  const result = dayStart(date)
  result.setDate(result.getDate() + amount)
  return result
}
const weekStart = (date: Date) => addDate(date, -((date.getDay() + 6) % 7))
const formatWeek = (date: Date) => `${weekdays[(date.getDay() + 6) % 7]}, ${ruDate(date)}`

export function PlanByGoal() {
  const today = useMemo(() => dayStart(new Date()), [])
  const [tasks, setTasks] = useState<DemoTask[]>(() => demoTasks.map((task) => ({ ...task })))
  const [mode, setMode] = useState<ViewMode>('day')
  const [selectedOffset, setSelectedOffset] = useState(0)
  const [goalFilter, setGoalFilter] = useState<GoalFilter>('all')
  const [showDone, setShowDone] = useState(false)
  const [goalContextId, setGoalContextId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newGoalId, setNewGoalId] = useState<string>('')

  const selectedDate = addDate(today, selectedOffset)
  const week = weekStart(today)
  const filteredTasks = tasks.filter((task) => {
    const matchesGoal = goalFilter === 'all' || (goalFilter === 'unlinked' ? task.goalId === null : task.goalId === goalFilter)
    return matchesGoal
  })
  const dayTasks = filteredTasks.filter((task) => task.day === selectedOffset)
  const openTasks = dayTasks.filter((task) => !task.done).sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'))
  const doneTasks = dayTasks.filter((task) => task.done)
  const weekMinutes = tasks.filter((task) => task.day >= 0 && task.day < 7).reduce((sum, task) => sum + task.minutes, 0)
  const selectedGoal = demoGoals.find((goal) => goal.id === goalContextId)
  const linkedTasks = selectedGoal ? tasks.filter((task) => task.goalId === selectedGoal.id) : []

  const toggleTask = (taskId: string) => {
    setTasks((current) => current.map((task) => task.id === taskId ? { ...task, done: !task.done } : task))
  }
  const changeDay = (offset: number) => {
    setSelectedOffset(offset)
    setShowDone(false)
  }
  const submitTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = newTitle.trim()
    if (!title) return
    const task: DemoTask = {
      id: `local-${Date.now()}`,
      title,
      goalId: newGoalId || null,
      time: null,
      minutes: 15,
      day: selectedOffset,
      done: false,
    }
    setTasks((current) => [...current, task])
    setNewTitle('')
    setNewGoalId('')
    setAddOpen(false)
  }

  const taskRow = (task: DemoTask) => {
    const goal = demoGoals.find((item) => item.id === task.goalId)
    return (
      <div className={`pg-task${task.done ? ' is-done' : ''}`} key={task.id}>
        <button className="pg-check" type="button" onClick={() => toggleTask(task.id)} aria-label={task.done ? `Отметить «${task.title}» невыполненной` : `Отметить «${task.title}» выполненной`} aria-pressed={task.done}>
          {task.done && <Check size={16} strokeWidth={2.5} />}
        </button>
        <div className="pg-task-copy">
          <div className="pg-task-title">{task.title}</div>
          <div className="pg-task-details">
            <span className="pg-time">{task.time ? <><Clock3 size={13} />{task.time}</> : 'Без времени'}</span>
            <span className="pg-detail-dot" aria-hidden="true">·</span>
            <span>{task.minutes} мин</span>
          </div>
        </div>
        {goal ? (
          <button type="button" className={`pg-goal-chip tone-${goal.tone}`} onClick={() => setGoalContextId(goal.id)} aria-label={`Контекст цели: ${goal.title}`}>
            <span aria-hidden="true" className="pg-chip-dot" />{goal.title}
          </button>
        ) : <span className="pg-no-goal">Без цели</span>}
      </div>
    )
  }

  return (
    <Shell active="plan">
      <main className="pg-page">
        <header className="pg-header">
          <div className="pg-title-line">
            <div>
              <div className="pg-eyebrow"><span className="pg-demo-mark" />ПЛАН · ДЕМО-МАКЕТ</div>
              <h1>План</h1>
            </div>
            <AddIcon onClick={() => setAddOpen(true)} label="Добавить задачу" />
          </div>
          <p className="pg-subtitle">Конкретные шаги к тому, что важно.</p>
        </header>

        <section className="pg-overview" aria-label="Сводка плана">
          <div className="pg-overview-count"><strong>{openTasks.length}</strong><span>{openTasks.length === 1 ? 'шаг' : openTasks.length > 1 && openTasks.length < 5 ? 'шага' : 'шагов'} на {selectedOffset === 0 ? 'сегодня' : selectedOffset === 1 ? 'завтра' : ruDate(selectedDate)}</span></div>
          <div className="pg-overview-side"><CalendarDays size={16} /><span>{weekMinutes} мин на неделе</span></div>
          <div className="pg-progress-track" aria-label={`${doneTasks.length} из ${dayTasks.length} выполнено`}>
            <span style={{ width: `${dayTasks.length ? (doneTasks.length / dayTasks.length) * 100 : 0}%` }} />
          </div>
        </section>

        <div className="pg-mode-bar" role="group" aria-label="Период плана">
          <button type="button" onClick={() => setMode('day')} aria-pressed={mode === 'day'}>День</button>
          <button type="button" onClick={() => setMode('week')} aria-pressed={mode === 'week'}>Неделя</button>
        </div>

        {mode === 'week' && (
          <section className="pg-week" aria-label="Выбор дня недели">
            <div className="pg-week-head">
              <span>Эта неделя</span>
              <span>{weekMinutes} мин запланировано</span>
            </div>
            <div className="pg-week-days">
              {Array.from({ length: 7 }, (_, index) => {
                const date = addDate(week, index)
                const offset = Math.round((date.getTime() - today.getTime()) / 86400000)
                const count = filteredTasks.filter((task) => task.day === offset && !task.done).length
                return (
                  <button key={date.toISOString()} type="button" className="pg-day-button" onClick={() => changeDay(offset)} aria-pressed={selectedOffset === offset}>
                    <span>{weekdays[index]}</span><strong>{date.getDate()}</strong><i className={count ? 'has-tasks' : ''} aria-label={count ? `${count} задачи` : 'Нет задач'} />
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <div className="pg-date-row">
          <button type="button" className="pg-date-arrow" aria-label="Предыдущий день" onClick={() => changeDay(selectedOffset - 1)}><ChevronLeft size={20} /></button>
          <div className="pg-date-label">
            <strong>{selectedOffset === 0 ? 'Сегодня' : selectedOffset === 1 ? 'Завтра' : formatWeek(selectedDate)}</strong>
            <span>{ruDate(selectedDate)}</span>
          </div>
          <button type="button" className="pg-date-arrow" aria-label="Следующий день" onClick={() => changeDay(selectedOffset + 1)}><ChevronRight size={20} /></button>
        </div>

        <section className="pg-filter-section" aria-label="Фильтр задач по цели">
          <div className="pg-section-heading">
            <div><span className="pg-kicker">СВЯЗЬ С ЦЕЛЬЮ</span><p>Каждый шаг в контексте</p></div>
            <span className="pg-filter-hint">Фильтр</span>
          </div>
          <div className="pg-filters">
            <button type="button" className={goalFilter === 'all' ? 'active' : ''} onClick={() => setGoalFilter('all')} aria-pressed={goalFilter === 'all'}>Все</button>
            {demoGoals.map((goal) => (
              <button key={goal.id} type="button" className={`${goalFilter === goal.id ? 'active ' : ''}filter-${goal.tone}`} onClick={() => setGoalFilter(goal.id)} aria-pressed={goalFilter === goal.id}>{goal.title}</button>
            ))}
            <button type="button" className={goalFilter === 'unlinked' ? 'active' : ''} onClick={() => setGoalFilter('unlinked')} aria-pressed={goalFilter === 'unlinked'}>Без цели</button>
          </div>
        </section>

        <section className="pg-list-section" aria-label="Задачи выбранного дня">
          <div className="pg-list-heading">
            <h2>Задачи дня</h2>
            <span>{openTasks.length} осталось</span>
          </div>
          {openTasks.length ? (
            <div className="pg-task-list">{openTasks.map(taskRow)}</div>
          ) : (
            <div className="pg-empty">
              <span className="pg-empty-mark"><Check size={19} /></span>
              <strong>{dayTasks.length ? 'Всё на сегодня сделано' : 'Здесь пока свободно'}</strong>
              <span>{dayTasks.length ? 'Можно выдохнуть или добавить ещё один шаг.' : 'Добавьте задачу — с целью или без неё.'}</span>
              <button type="button" onClick={() => setAddOpen(true)}><Plus size={16} />Добавить задачу</button>
            </div>
          )}
          {doneTasks.length > 0 && (
            <div className="pg-done-block">
              <button className="pg-done-toggle" type="button" onClick={() => setShowDone((value) => !value)} aria-expanded={showDone}>
                <span className="pg-done-check"><Check size={13} /></span>
                {showDone ? 'Скрыть выполненные' : `Выполнено · ${doneTasks.length}`}
                <ChevronRight className={showDone ? 'rotated' : ''} size={17} />
              </button>
              {showDone && <div className="pg-task-list pg-completed-list">{doneTasks.map(taskRow)}</div>}
            </div>
          )}
        </section>

        <p className="pg-footnote">Задачи могут вести к цели — или оставаться просто важным делом.</p>
      </main>

      {addOpen && (
        <div className="pg-backdrop" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') setAddOpen(false) }} onMouseDown={(event) => { if (event.target === event.currentTarget) setAddOpen(false) }}>
          <section className="pg-sheet" role="dialog" aria-modal="true" aria-labelledby="pg-add-title">
            <div className="pg-sheet-handle" />
            <div className="pg-sheet-head"><div><span className="pg-kicker">НОВЫЙ ШАГ</span><h2 id="pg-add-title">Добавить задачу</h2></div><button className="pg-close" type="button" onClick={() => setAddOpen(false)} aria-label="Закрыть"><X size={20} /></button></div>
            <form onSubmit={submitTask}>
              <label className="pg-field-label" htmlFor="pg-task-name">Что нужно сделать?</label>
              <input id="pg-task-name" className="pg-input" autoFocus value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Например, пройтись после обеда" required />
              <label className="pg-field-label" htmlFor="pg-task-goal">Связать с целью</label>
              <select id="pg-task-goal" className="pg-select" value={newGoalId} onChange={(event) => setNewGoalId(event.target.value)}>
                <option value="">Без цели — просто важное дело</option>
                {demoGoals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
              </select>
              <p className="pg-form-date">На {selectedOffset === 0 ? 'сегодня' : selectedOffset === 1 ? 'завтра' : ruDate(selectedDate)} · 15 мин</p>
              <button className="pg-submit" type="submit">Добавить в план</button>
            </form>
          </section>
        </div>
      )}

      {selectedGoal && (
        <div className="pg-backdrop" role="presentation" onKeyDown={(event) => { if (event.key === 'Escape') setGoalContextId(null) }} onMouseDown={(event) => { if (event.target === event.currentTarget) setGoalContextId(null) }}>
          <section className="pg-sheet pg-goal-sheet" role="dialog" aria-modal="true" aria-labelledby="pg-goal-title">
            <div className="pg-sheet-handle" />
            <div className="pg-sheet-head"><div><span className="pg-kicker">ЦЕЛЬ · {selectedGoal.milestone}</span><h2 id="pg-goal-title">{selectedGoal.title}</h2></div><button className="pg-close" type="button" onClick={() => setGoalContextId(null)} aria-label="Закрыть"><X size={20} /></button></div>
            <p className="pg-goal-why">{selectedGoal.why}. Следующий этап — <strong>{selectedGoal.next}</strong>.</p>
            <div className="pg-goal-progress"><span style={{ width: `${selectedGoal.progress}%` }} /></div>
            <div className="pg-goal-progress-caption"><span>Путь к цели</span><strong>{selectedGoal.progress}%</strong></div>
            <h3 className="pg-linked-heading">Связанные задачи</h3>
            {linkedTasks.length ? <div className="pg-task-list">{linkedTasks.map(taskRow)}</div> : <p className="pg-no-linked">Пока нет задач для этой цели.</p>}
            <button className="pg-submit pg-add-linked" type="button" onClick={() => { setNewGoalId(selectedGoal.id); setGoalContextId(null); setAddOpen(true) }}><Plus size={17} />Добавить шаг к цели</button>
          </section>
        </div>
      )}
    </Shell>
  )
}
