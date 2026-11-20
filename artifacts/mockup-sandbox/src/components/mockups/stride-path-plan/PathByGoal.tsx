import './path-goal.css'
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownRight, ArrowRight, Archive, BookOpen, Check, ChevronDown, CircleHelp, Compass, Flag, Footprints, Layers3, Plus, Route, Sparkles, X } from 'lucide-react'
import { Shell, AddIcon } from './_shared/Shell'
import { demoGoals, demoHabits, demoSkills, demoTasks, type DemoTask } from './_shared/fixtures'

type Goal = { id: string; title: string; why: string; deadline: string; progress: number; milestone: string; next: string; habit: string; skill: string | null; tone: string }
type Habit = { id: string; title: string; goalId: string | null; streak: number; level: string; marks: readonly boolean[] }
type Skill = { id: string; title: string; goalId: string | null; stage: string; sessions: number; totalSessions: number; next: string }
type Kind = 'goal' | 'habit' | 'skill' | 'task'

const initialGoals: Goal[] = demoGoals.map((item) => ({ ...item }))
const initialHabits: Habit[] = demoHabits.map((item) => ({ ...item }))
const initialSkills: Skill[] = demoSkills.map((item) => ({ ...item }))
const filters = [
  { id: 'goals', label: 'Цели', Icon: Flag },
  { id: 'habits', label: 'Привычки', Icon: Footprints },
  { id: 'skills', label: 'Навыки', Icon: BookOpen },
] as const

export function PathByGoal() {
  const [goals, setGoals] = useState(initialGoals)
  const [habits, setHabits] = useState(initialHabits)
  const [skills, setSkills] = useState(initialSkills)
  const [tasks, setTasks] = useState<DemoTask[]>(() => demoTasks.map((item) => ({ ...item })))
  const [activeFilter, setActiveFilter] = useState<'goals' | 'habits' | 'skills'>('goals')
  const [expandedGoal, setExpandedGoal] = useState<string | null>('run')
  const [sheet, setSheet] = useState<Kind | 'manage' | null>(null)
  const [title, setTitle] = useState('')
  const [why, setWhy] = useState('')
  const [taskGoalId, setTaskGoalId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [archived, setArchived] = useState<string[]>([])
  const visibleGoals = useMemo(() => goals.filter((item) => !archived.includes(item.id)), [goals, archived])
  const visibleHabits = useMemo(() => habits.filter((item) => !archived.includes(item.id)), [habits, archived])
  const visibleSkills = useMemo(() => skills.filter((item) => !archived.includes(item.id)), [skills, archived])

  const announce = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 2600)
  }
  const openSheet = (kind: Kind | 'manage') => {
    setTitle('')
    setWhy('')
    setTaskGoalId(null)
    setSheet(kind)
  }
  const openTaskSheet = (goalId: string | null) => {
    setTitle('')
    setWhy('')
    setTaskGoalId(goalId)
    setSheet('task')
  }
  const addItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || sheet === 'manage' || !sheet) return
    const id = `local-${Date.now()}`
    if (sheet === 'task') {
      setTasks((current) => [...current, {
        id,
        title: cleanTitle,
        goalId: taskGoalId,
        time: null,
        minutes: 15,
        day: 0,
        done: false,
      }])
      if (taskGoalId) setExpandedGoal(taskGoalId)
      setActiveFilter('goals')
    } else if (sheet === 'goal') {
      setGoals((current) => [...current, { id, title: cleanTitle, why: why.trim() || 'Мой личный ориентир', deadline: 'Без срока', progress: 0, milestone: 'Этапы ещё не заданы', next: 'Добавить первый шаг', habit: '', skill: null, tone: 'blue' }])
      setExpandedGoal(id)
      setActiveFilter('goals')
    } else if (sheet === 'habit') {
      setHabits((current) => [...current, { id, title: cleanTitle, goalId: null, streak: 0, level: 'Новая привычка', marks: [] }])
      setActiveFilter('habits')
    } else {
      setSkills((current) => [...current, { id, title: cleanTitle, goalId: null, stage: 'Первый шаг', sessions: 0, totalSessions: 0, next: 'Новый навык' }])
      setActiveFilter('skills')
    }
    setSheet(null)
    announce('Добавлено только в этот макет')
  }
  const archiveItem = (id: string, label: string) => {
    setArchived((current) => current.includes(id) ? current : [...current, id])
    setSheet(null)
    announce(`«${label}» скрыто из списка макета`)
  }
  const tasksFor = (goalId: string) => tasks.filter((task) => task.goalId === goalId && task.day === 0)
  const unlinkedTasks = tasks.filter((task) => task.goalId === null && task.day === 0)

  return (
    <Shell active="path">
      <main className="pg-page">
        <header className="pg-header">
          <div className="pg-kicker"><Route size={15} /><span>МОЁ РАЗВИТИЕ</span><span className="pg-demo-tag">макет</span></div>
          <div className="pg-heading-row">
            <div><h1>Путь</h1><p>Большое начинается с того, что важно.</p></div>
            <AddIcon onClick={() => openSheet(activeFilter === 'goals' ? 'goal' : activeFilter === 'habits' ? 'habit' : 'skill')} label="Добавить в Путь" />
          </div>
        </header>

        <nav className="pg-filters" aria-label="Что развиваю">
          {filters.map(({ id, label, Icon }) => (
            <button key={id} type="button" className={activeFilter === id ? 'is-active' : ''} aria-pressed={activeFilter === id} onClick={() => setActiveFilter(id)}>
              <Icon size={16} />{label}
            </button>
          ))}
        </nav>

        {activeFilter === 'goals' && (
          <section className="pg-section" aria-labelledby="pg-goals-title">
            <div className="pg-section-heading"><div><span className="pg-eyebrow">НАПРАВЛЕНИЯ</span><h2 id="pg-goals-title">К чему иду</h2></div><button className="pg-text-action" onClick={() => openSheet('manage')}>Управлять</button></div>
            <p className="pg-intro">Цель задаёт смысл. Привычка поддерживает ритм, навык помогает расти.</p>
            {visibleGoals.length === 0 && <div className="pg-empty"><Compass size={22} /><strong>Здесь начинается новый путь</strong><span>Добавьте цель или продолжайте развивать привычки без неё.</span><button onClick={() => openSheet('goal')}>Создать цель</button></div>}
            <div className="pg-goal-list">
              {visibleGoals.map((goal, index) => {
                const expanded = expandedGoal === goal.id
                const linkedHabits = visibleHabits.filter((habit) => habit.goalId === goal.id)
                const linkedSkills = visibleSkills.filter((skill) => skill.goalId === goal.id)
                const linkedTasks = tasksFor(goal.id)
                return (
                  <article className={`pg-goal pg-${goal.tone} ${expanded ? 'pg-expanded' : ''}`} key={goal.id}>
                    <button className="pg-goal-top" aria-expanded={expanded} onClick={() => setExpandedGoal(expanded ? null : goal.id)}>
                      <span className="pg-goal-index">{String(index + 1).padStart(2, '0')}<span /></span>
                      <span className="pg-goal-title-wrap"><span className="pg-goal-title">{goal.title}</span><span className="pg-goal-why"><Sparkles size={13} />{goal.why}</span></span>
                      <ChevronDown className="pg-expand-icon" size={19} />
                    </button>
                    <div className="pg-progress-row">
                      <div className="pg-progress-track" role="progressbar" aria-label={`Этапы цели: ${goal.title}`} aria-valuenow={goal.progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${goal.progress}%` }} /></div>
                      <span>{goal.progress}%</span>
                    </div>
                    <div className="pg-goal-meta"><span><Layers3 size={14} />{goal.milestone}</span><span><Flag size={14} />{goal.deadline}</span></div>
                    {expanded && (
                      <div className="pg-goal-detail">
                        <div className="pg-detail-rule" />
                        <div className="pg-link-label">ЭТО ПОДДЕРЖИВАЕТ ЦЕЛЬ</div>
                        <div className="pg-linked">
                          {linkedHabits.map((habit) => <div className="pg-link-row" key={habit.id}><span className="pg-link-symbol pg-habit-symbol"><Footprints size={16} /></span><span><b>{habit.title}</b><small>{habit.level}</small></span><span className="pg-link-kind">привычка</span></div>)}
                          {linkedSkills.map((skill) => <div className="pg-link-row" key={skill.id}><span className="pg-link-symbol pg-skill-symbol"><BookOpen size={16} /></span><span><b>{skill.title}</b><small>{skill.stage} · {skill.sessions} из {skill.totalSessions} занятий</small></span><span className="pg-link-kind">навык</span></div>)}
                          {!linkedHabits.length && !linkedSkills.length && <p className="pg-unlinked">Пока нет связанных привычек или навыков.</p>}
                        </div>
                        <div className="pg-next">
                          <span className="pg-next-mark"><ArrowDownRight size={17} /></span>
                          <span className="pg-next-copy"><small>СЛЕДУЮЩИЙ ШАГ</small><b>{linkedTasks[0]?.title || goal.next}</b></span>
                          <a href="/__mockup/preview/stride-path-plan/PlanByGoal" aria-label="Открыть План"><ArrowRight size={18} /></a>
                        </div>
                        {linkedTasks.length > 0 && (
                          <div className="pg-linked-tasks">
                            <span className="pg-link-label">ЗАДАЧИ ДЛЯ ЦЕЛИ</span>
                            {linkedTasks.map((task) => (
                              <div className="pg-linked-task-row" key={task.id}>
                                <span>{task.title}</span>
                                <small>{task.time ? `${task.time} · ` : ''}{task.minutes} мин</small>
                              </div>
                            ))}
                          </div>
                        )}
                        <button className="pg-goal-task-action" type="button" onClick={() => openTaskSheet(goal.id)}>
                          <Plus size={17} /> Добавить задачу к этой цели
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
            <button className="pg-add-goal" onClick={() => openSheet('goal')}><Plus size={18} />Добавить цель</button>
            <section className="pg-unlinked-block" aria-labelledby="pg-unlinked-title">
              <div className="pg-unlinked-heading">
                <div><span className="pg-eyebrow">БЕЗ ПРИВЯЗКИ К ЦЕЛИ</span><h3 id="pg-unlinked-title">Обычные задачи</h3></div>
                <button type="button" className="pg-unlinked-add" onClick={() => openTaskSheet(null)}><Plus size={16} />Добавить</button>
              </div>
              <p>Повседневные дела могут оставаться сами по себе.</p>
              {unlinkedTasks.length > 0 && <ul>{unlinkedTasks.map((task) => <li key={task.id}><span>{task.title}</span><small>Без цели · {task.minutes} мин</small></li>)}</ul>}
            </section>
          </section>
        )}

        {activeFilter === 'habits' && (
          <section className="pg-section" aria-labelledby="pg-habits-title">
            <div className="pg-section-heading"><div><span className="pg-eyebrow">ПОВТОРЯЕМЫЕ ДЕЙСТВИЯ</span><h2 id="pg-habits-title">Привычки</h2></div><button className="pg-text-action" onClick={() => openSheet('manage')}>Управлять</button></div>
            <p className="pg-intro">Связанные привычки идут рядом с целью. Остальные — сами по себе, и это нормально.</p>
            <div className="pg-entity-list">{visibleHabits.map((habit) => {
              const goal = goals.find((item) => item.id === habit.goalId)
              return <article className="pg-entity" key={habit.id}><span className="pg-entity-icon pg-habit-symbol"><Footprints size={19} /></span><div className="pg-entity-main"><b>{habit.title}</b><span>{habit.level}</span><small>{goal ? `Вклад в цель · ${goal.title}` : 'Своя привычка · без цели'}</small></div><button className="pg-archive-button" aria-label={`Скрыть ${habit.title}`} onClick={() => archiveItem(habit.id, habit.title)}><Archive size={17} /></button><span className="pg-streak">{habit.streak ? `${habit.streak} дн.` : 'новая'}</span><div className="pg-marks" aria-label="Последние дни">{habit.marks.map((mark, idx) => <i className={mark ? 'marked' : ''} key={idx} />)}</div></article>
            })}</div>
            <button className="pg-add-goal" onClick={() => openSheet('habit')}><Plus size={18} />Добавить привычку</button>
          </section>
        )}

        {activeFilter === 'skills' && (
          <section className="pg-section" aria-labelledby="pg-skills-title">
            <div className="pg-section-heading"><div><span className="pg-eyebrow">ТО, ЧЕМУ УЧУСЬ</span><h2 id="pg-skills-title">Навыки</h2></div><button className="pg-text-action" onClick={() => openSheet('manage')}>Управлять</button></div>
            <p className="pg-intro">Навык может быть частью цели — или отдельным интересом.</p>
            <div className="pg-entity-list">{visibleSkills.map((skill) => {
              const goal = goals.find((item) => item.id === skill.goalId)
              return <article className="pg-entity pg-skill-entity" key={skill.id}><span className="pg-entity-icon pg-skill-symbol"><BookOpen size={19} /></span><div className="pg-entity-main"><b>{skill.title}</b><span>{skill.stage}</span><small>{goal ? `Вклад в цель · ${goal.title}` : 'Самостоятельный навык'}</small></div><button className="pg-archive-button" aria-label={`Скрыть ${skill.title}`} onClick={() => archiveItem(skill.id, skill.title)}><Archive size={17} /></button><span className="pg-skill-next">{skill.next}</span><div className="pg-session-track"><i style={{ width: `${skill.totalSessions ? Math.min(100, skill.sessions / skill.totalSessions * 100) : 0}%` }} /></div><small className="pg-session-count">{skill.sessions} из {skill.totalSessions} занятий</small></article>
            })}</div>
            <button className="pg-add-goal" onClick={() => openSheet('skill')}><Plus size={18} />Добавить навык</button>
          </section>
        )}
        <aside className="pg-footnote"><CircleHelp size={16} /><span>Связи помогают видеть, как маленькие действия приближают к важному. Привычки и навыки могут жить и без цели.</span></aside>
      </main>
      {notice && <div className="pg-toast" role="status">{notice}</div>}
      {sheet && <div className="pg-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSheet(null) }}>
        <section className="pg-sheet" role="dialog" aria-modal="true" aria-labelledby="pg-sheet-title">
          <div className="pg-sheet-handle" />
          <div className="pg-sheet-heading"><div><span className="pg-eyebrow">ТОЛЬКО В ЭТОМ МАКЕТЕ</span><h2 id="pg-sheet-title">{sheet === 'manage' ? 'Управление' : sheet === 'goal' ? 'Новая цель' : sheet === 'habit' ? 'Новая привычка' : sheet === 'skill' ? 'Новый навык' : taskGoalId ? 'Задача для цели' : 'Обычная задача'}</h2></div><button aria-label="Закрыть" className="pg-close" onClick={() => setSheet(null)}><X size={20} /></button></div>
          {sheet === 'manage' ? <div className="pg-manage-list">
            {visibleGoals.length + visibleHabits.length + visibleSkills.length === 0 && <p>Активных элементов нет.</p>}
            {visibleGoals.map((item) => <div key={item.id}><span><Flag size={16} />{item.title}</span><button onClick={() => archiveItem(item.id, item.title)}>Скрыть</button></div>)}
            {visibleHabits.map((item) => <div key={item.id}><span><Footprints size={16} />{item.title}</span><button onClick={() => archiveItem(item.id, item.title)}>Скрыть</button></div>)}
            {visibleSkills.map((item) => <div key={item.id}><span><BookOpen size={16} />{item.title}</span><button onClick={() => archiveItem(item.id, item.title)}>Скрыть</button></div>)}
            {archived.length > 0 && <button className="pg-restore" onClick={() => { setArchived([]); setSheet(null); announce('Список макета восстановлен') }}>Вернуть скрытое ({archived.length})</button>}
          </div> : <form className="pg-form" onSubmit={addItem}>
            <label htmlFor="pg-new-title">{sheet === 'goal' ? 'Какого результата хочется?' : sheet === 'habit' ? 'Что хочется повторять?' : sheet === 'skill' ? 'Чему хочется научиться?' : 'Что нужно сделать?'}</label>
            <input id="pg-new-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={sheet === 'goal' ? 'Например, больше читать' : sheet === 'habit' ? 'Например, гулять после обеда' : sheet === 'skill' ? 'Например, играть на пианино' : 'Например, записаться к врачу'} autoFocus maxLength={80} required />
            {sheet === 'goal' && <><label htmlFor="pg-new-why">Почему это важно?</label><input id="pg-new-why" value={why} onChange={(event) => setWhy(event.target.value)} placeholder="Ваш личный смысл" maxLength={100} /></>}
            {sheet === 'task' ? <p>{taskGoalId ? `Задача будет связана с целью «${visibleGoals.find((goal) => goal.id === taskGoalId)?.title ?? ''}».` : 'Задача останется без привязки к цели.'}</p> : <p>Связи и этапы можно будет добавить по мере развития пути.</p>}
            <button className="pg-submit" type="submit"><Check size={18} />Добавить в макет</button>
          </form>}
        </section>
      </div>}
    </Shell>
  )
}
