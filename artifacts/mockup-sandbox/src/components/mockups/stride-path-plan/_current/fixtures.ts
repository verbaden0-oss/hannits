import { addDays, today } from './ru'

export type DayMark = 'done' | 'freeze' | 'miss' | 'pending' | 'off' | 'none'

export interface PathHabit {
  id: string
  title: string
  icon: string
  color: string
  progression: string[]
  level: number
  current: number
  best: number
  paused: boolean
  freezeAvailable: boolean
  history: DayMark[]
}

export interface PathSkill {
  id: string
  title: string
  stage: { key: string; targetSessions: number } | null
  ratio: number
  due: number
  done: number
  xp: number
}

export interface CurrentTask {
  id: string
  title: string
  date: string | null
  time: string | null
  durationMin: number
  goalId: string | null
  status: 'open' | 'done'
}

export interface CurrentGoal {
  id: string
  title: string
  why: string
  firstStep: string
  taskCount: number
}

export const currentDate = today()
export const tomorrowDate = addDays(currentDate, 1)

export const pathHabits: PathHabit[] = [
  {
    id: 'walk-20',
    title: 'Ходить 20 минут',
    icon: 'footprints',
    color: 'blue',
    progression: ['10 минут', '20 минут', '30 минут'],
    level: 1,
    current: 4,
    best: 9,
    paused: false,
    freezeAvailable: true,
    history: ['done', 'done', 'pending', 'done', 'done', 'off', 'done'],
  },
  {
    id: 'read-10',
    title: 'Читать 10 страниц',
    icon: 'book-open',
    color: 'purple',
    progression: ['5 страниц', '10 страниц', '15 страниц'],
    level: 1,
    current: 6,
    best: 12,
    paused: false,
    freezeAvailable: false,
    history: ['done', 'done', 'done', 'miss', 'done', 'done', 'done'],
  },
]

export const pathSkills: PathSkill[] = [
  { id: 'running', title: 'Бег с нуля', stage: { key: 'intro', targetSessions: 5 }, ratio: 0.4, due: 0, done: 2, xp: 35 },
]

export const currentGoals: CurrentGoal[] = [
  {
    id: 'run-5k',
    title: 'Пробежать 5 км без остановки',
    why: 'Чувствовать себя выносливее и увереннее',
    firstStep: 'Лёгкая пробежка',
    taskCount: 1,
  },
  {
    id: 'read-regularly',
    title: 'Читать регулярно',
    why: 'Каждый день находить время для книги',
    firstStep: 'Прочитать 10 страниц',
    taskCount: 1,
  },
]

export const currentTasks: CurrentTask[] = [
  { id: 'easy-run', title: 'Лёгкая пробежка', date: currentDate, time: '08:00', durationMin: 15, goalId: 'run-5k', status: 'open' },
  { id: 'read-pages', title: 'Прочитать 10 страниц', date: currentDate, time: '20:30', durationMin: 20, goalId: 'read-regularly', status: 'open' },
  { id: 'doctor', title: 'Записаться к врачу', date: currentDate, time: null, durationMin: 10, goalId: null, status: 'open' },
]
