// Illustrative design fixtures only. Never loaded from the user's account.
export const demoGoals = [
  {
    id: 'run',
    title: 'Пробежать 5 км без остановки',
    why: 'Больше энергии и выносливости',
    deadline: '15 декабря',
    progress: 40,
    milestone: '2 из 5 этапов',
    next: 'Лёгкая пробежка',
    habit: 'Ходить 20 минут',
    skill: 'Бег с нуля',
    tone: 'green',
  },
  {
    id: 'read',
    title: 'Читать регулярно',
    why: 'Оставлять время для себя',
    deadline: 'Без срока',
    progress: 33,
    milestone: '1 из 3 этапов',
    next: 'Прочитать 10 страниц',
    habit: 'Читать 10 страниц',
    skill: null,
    tone: 'blue',
  },
] as const

export const demoHabits = [
  { id: 'walk', title: 'Ходить 20 минут', goalId: 'run', streak: 8, level: '20 минут в день', marks: [true, true, false, true, true, true, true] },
  { id: 'pages', title: 'Читать 10 страниц', goalId: 'read', streak: 12, level: '10 страниц в день', marks: [true, true, true, true, false, true, true] },
  { id: 'water', title: 'Пить воду', goalId: null, streak: 4, level: '4 стакана в день', marks: [false, true, true, false, true, true, true] },
] as const

export const demoSkills = [
  { id: 'running', title: 'Бег с нуля', goalId: 'run', stage: 'Основы', sessions: 3, totalSessions: 8, next: 'Интервалы · 15 мин' },
] as const

export interface DemoTask {
  id: string
  title: string
  goalId: string | null
  time: string | null
  minutes: number
  day: number
  done: boolean
}

export const demoTasks: DemoTask[] = [
  { id: 'run-today', title: 'Лёгкая пробежка', goalId: 'run', time: '08:00', minutes: 15, day: 0, done: false },
  { id: 'doctor', title: 'Записаться к врачу', goalId: null, time: null, minutes: 10, day: 0, done: false },
  { id: 'read-today', title: 'Прочитать 10 страниц', goalId: 'read', time: '20:30', minutes: 20, day: 0, done: false },
  { id: 'run-tomorrow', title: 'Ходьба быстрым шагом', goalId: 'run', time: '08:00', minutes: 20, day: 1, done: false },
  { id: 'read-tomorrow', title: 'Прочитать 10 страниц', goalId: 'read', time: '20:30', minutes: 20, day: 1, done: false },
  { id: 'run-later', title: 'Лёгкая пробежка', goalId: 'run', time: '08:00', minutes: 15, day: 2, done: false },
]
