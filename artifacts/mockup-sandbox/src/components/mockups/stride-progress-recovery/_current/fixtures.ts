export interface HeatDay {
  date: string
  value: number | null
  future?: boolean
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function shiftDate(date: string, delta: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(year, month - 1, day + delta)
  return dateKey(shifted)
}

export function localToday(): string {
  return dateKey(new Date())
}

function startOfHeat(today: string): string {
  const [year, month, day] = today.split('-').map(Number)
  const current = new Date(year, month - 1, day)
  const weekday = current.getDay() || 7
  current.setDate(current.getDate() - (weekday - 1) - (52 * 7))
  return dateKey(current)
}

const today = localToday()
const start = startOfHeat(today)

export const progressFixture = {
  heat: Array.from({ length: 53 * 7 }, (_, index): HeatDay => {
    const date = shiftDate(start, index)
    if (date > today) return { date, value: null, future: true }
    const seed = (index * 17 + 11) % 13
    return { date, value: seed < 2 ? null : seed < 5 ? 0 : seed < 8 ? 0.5 : seed < 11 ? 0.75 : 1 }
  }),
  earnedAchievements: [
    { id: 'first-checkin', title: 'Первый шаг', hint: 'Первая отметка привычки', earnedAt: shiftDate(today, -56) },
    { id: 'streak-7', title: 'Неделя подряд', hint: 'Серия 7 дней', earnedAt: shiftDate(today, -34) },
    { id: 'first-stage', title: 'Этап пройден', hint: 'Первый закрытый этап навыка', earnedAt: shiftDate(today, -12) },
  ],
  lockedAchievements: [
    { id: 'streak-30', title: 'Месяц на автопилоте', hint: 'Серия 30 дней', earnedAt: null },
    { id: 'streak-100', title: 'Сто дней', hint: 'Серия 100 дней', earnedAt: null },
    { id: 'first-level-up', title: 'Рост', hint: 'Первое повышение уровня привычки', earnedAt: null },
    { id: 'first-reflection', title: 'Стоп, оглянись', hint: 'Первая вечерняя рефлексия', earnedAt: null },
  ],
  earnedCount: 3,
  records: { bestStreak: 18, doneDays: 42, minutes: 685 },
  week: { checkins: 19, checkinsDiff: 4, minutes: 95, minutesDiff: 20, mood: 3.8 },
  votes: [
    { identity: 'Человек, который заботится о себе', votes: 42 },
    { identity: 'Человек, который учится', votes: 18 },
  ],
  moodInsight: { diff: 0.6 },
  coachCards: [
    { tone: 'win' as const, text: 'На этой неделе ты чаще возвращался к своим привычкам.' },
    { tone: 'grow' as const, text: 'Короткая практика тоже считается — продолжай в своём темпе.' },
  ],
}

export const recoveryFixture = {
  plan: {
    enabled: true,
    startedAt: shiftDate(today, -46),
    currency: '₽',
    dailySpend: 350,
    values: ['Спокойствие', 'Семья', 'Финансовая свобода'],
    warningSigns: ['Мысли «надо отыграться»', 'Бессонница'],
    triggers: ['Вечер пятницы', 'Скука'],
    barriers: ['Блокировка игровых сайтов', 'Лимит на переводы'],
  },
  days: 46,
  best: 46,
  saved: 16100,
  patterns: { total: 8, average: 4.6 },
  highUrges: 2,
  urges: [
    { date: shiftDate(today, -1), urge: 'Зайти посмотреть коэффициенты', intensity: 6 },
    { date: shiftDate(today, -2), urge: 'Мысли об отыгрыше', intensity: 8 },
    { date: shiftDate(today, -4), urge: 'Скука вечером', intensity: 3 },
    { date: shiftDate(today, -6), urge: 'После сложного дня', intensity: 7 },
  ],
  reviews: [
    { id: 'review-1', date: shiftDate(today, -18), whatHappened: 'После тяжёлого дня захотелось быстро отвлечься. Помогло написать близкому и выйти на прогулку.' },
  ],
  thoughts: [
    { id: 'thought-1', date: shiftDate(today, -8) },
    { id: 'thought-2', date: shiftDate(today, -3) },
  ],
}
