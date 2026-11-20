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
const stepUnit = (count: number) => {
  const lastTwo = count % 100
  const lastOne = count % 10
  if (lastOne === 1 && lastTwo !== 11) return 'шаг'
  if (lastOne >= 2 && lastOne <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'шага'
  return 'шагов'
}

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
  const week = weekStart(selectedDate)
  const weekOffset = Math.round((week.getTime() - today.getTime()) / 86400000)
  const isCurrentWeek = week.getTime() === weekStart(today).getTime()
  const weekLabel = isCurrentWeek ? 'Эта неделя' : `${ruDate(week)} — ${ruDate(addDate(week, 6))}`
  const filteredTasks = tasks.filter((task) => {
    const matchesGoal = goalFilter === 'all' || (goalFilter === 'unlinked' ? task.goalId === null : task.goalId === goalFilter)
    return matchesGoal
  })
  const dayTasks = filteredTasks.filter((task) => task.day === selectedOffset)
  const byTime = (a: DemoTask, b: DemoTask) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
  const openTasks = dayTasks.filter((task) => !task.done).sort(byTime)
  const doneTasks = dayTasks.filter((task) => task.done).sort(byTime)
  const weekTasks = filteredTasks.filter((task) => task.day >= weekOffset && task.day < weekOffset + 7)
  const weekMinutes = weekTasks.reduce((sum, task) => sum + task.minutes, 0)
  const dayMinutes = dayTasks.reduce((sum, task) => sum + task.minutes, 0)
  const selectedGoal = demoGoals.find((goal) => goal.id === goalContextId)
  const linkedTasks = selectedGoal ? tasks.filter((task) => task.goalId === selectedGoal.id).sort(byTime) : []
  const selectedDateLabel = selectedOffset === 0 ? 'сегодня' : selectedOffset === 1 ? 'завтра' : ruDate(selectedDate)

  const toggleTask = (taskId: string) => {
    setTasks((current) => current.map((task) => task.id === taskId ? { ...task, done: !task.done } : task))
  }
  const changeDay = (offset: number) => {
    setSelectedOffset(offset)
    setShowDone(false)
  }
  const changeWeek = (amount: number) => {
    setSelectedOffset((current) => current + amount * 7)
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
              <div className="pg-eyebrow"><span className="pg-demo-mark" />ЧТО И КОГДА ДЕЛАТЬ</div>
              <h1>План</h1>
            </div>
          </div>
          <p className="pg-subtitle">Шаги по дням и связь с целями.</p>
        </header>

        <div className="pg-mode-bar" role="group" aria-label="Период плана">
          <button type="button" onClick={() => setMode('day')} aria-pressed={mode === 'day'}>День</button>
          <button type="button" onClick={() => setMode('week')} aria-pressed={mode === 'week'}>Неделя</button>
        </div>

        {mode === 'week' && (
          <section className="pg-week" aria-label="Выбор дня недели">
            <div className="pg-week-head">
              <div className="pg-week-title">
                <strong>{weekLabel}</strong>
                <span><CalendarDays size={14} />{weekMinutes} мин · {weekTasks.length} {stepUnit(weekTasks.length)}</span>
              </div>
              <div className="pg-week-nav">
                <button type="button" className="pg-date-arrow" aria-label="Предыдущая неделя" onClick={() => changeWeek(-1)}><ChevronLeft size={19} /></button>
                <button type="button" className="pg-date-arrow" aria-label="Следующая неделя" onClick={() => changeWeek(1)}><ChevronRight size={19} /></button>
              </div>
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

        {mode === 'day' && (
          <div className="pg-date-row">
            <button type="button" className="pg-date-arrow" aria-label="Предыдущий день" onClick={() => changeDay(selectedOffset - 1)}><ChevronLeft size={20} /></button>
            <div className="pg-date-label">
              <strong>{selectedOffset === 0 ? 'Сегодня' : selectedOffset === 1 ? 'Завтра' : formatWeek(selectedDate)}</strong>
              <span>{ruDate(selectedDate)}</span>
            </div>
            <button type="button" className="pg-date-arrow" aria-label="Следующий день" onClick={() => changeDay(selectedOffset + 1)}><ChevronRight size={20} /></button>
          </div>
        )}

        <section className="pg-overview" aria-label="Нагрузка на выбранный день">
          <div className="pg-overview-count"><strong>{openTasks.length}</strong><span>{stepUnit(openTasks.length)}{mode === 'week' ? ` на ${selectedDateLabel}` : ' осталось'}</span></div>
          <div className="pg-overview-side"><Clock3 size={15} /><span>{dayMinutes} мин запланировано</span></div>
          <div className="pg-progress-track" role="img" aria-label={`${doneTasks.length} из ${dayTasks.length} шагов выполнено`}>
            <span style={{ width: `${dayTasks.length ? (doneTasks.length / dayTasks.length) * 100 : 0}%` }} />
          </div>
        </section>

        <section className="pg-filter-section" aria-label="Фильтр задач по цели">
          <p className="pg-filter-heading">Показать по цели</p>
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
            <h2>Задачи</h2>
            <AddIcon onClick={() => setAddOpen(true)} label="Добавить задачу" />
          </div>
          {openTasks.length ? (
            <div className="pg-task-list">{openTasks.map(taskRow)}</div>
          ) : (
            <div className="pg-empty">
              <span className="pg-empty-mark"><Check size={19} /></span>
              <strong>{dayTasks.length ? 'Всё на сегодня сделано' : 'Здесь пока свободно'}</strong>
              <span>{dayTasks.length ? 'Можно выдохнуть или выбрать другой день.' : 'Добавьте шаг — с целью или без привязки.'}</span>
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
