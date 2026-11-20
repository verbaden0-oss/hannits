const plural = (n: number, one: string, few: string, many: string): string => {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

const MONTHS_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
]

export function formatDate(date: string, currentYear?: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const base = `${d} ${MONTHS_GENITIVE[m - 1]}`
  return currentYear !== undefined && y !== currentYear ? `${base} ${y}` : base
}

export const ru = {
  add: { button: 'Добавить' },
  tabs: { today: 'Сегодня', path: 'Путь', plan: 'План', progress: 'Прогресс', profile: 'Профиль' },
  screens: { path: 'Путь', plan: 'План', back: 'Назад' },
  common: { undo: 'Отменить' },
  today: {
    tileMore: (title: string) => `Действия: ${title}`,
    actionEdit: 'Изменить',
    actionArchive: 'Убрать в архив',
  },
  weekdaysShort: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  weekdaysLong: ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'],
  monthsGenitive: MONTHS_GENITIVE,
  stages: { intro: 'Знакомство', basics: 'Основы', practice: 'Практика', confidence: 'Уверенность', mastery: 'Мастерство' },
  skills: {
    add: 'Новый навык',
    finished: 'План пройден',
    dueCards: (n: number) => `${n} ${plural(n, 'карточка', 'карточки', 'карточек')} на повтор`,
  },
  path: {
    habits: 'Привычки',
    skills: 'Навыки',
    addHabit: 'Новая привычка',
    streak: (current: number, best: number) => `${current} дн · макс ${best}`,
    level: (i: number, total: number) => `Уровень ${i} из ${total}`,
    flipHint: 'Касание — статистика',
    hint: 'Касание переворачивает плитку — на обороте статистика. «…» — изменить или в архив.',
    hintClose: 'Понятно',
    freezeAvailable: 'Заморозка есть',
    skillSessions: (done: number, target: number) => `Сессий этапа: ${done} из ${target}`,
    skillMinutes: (n: number) => `${n} мин всего`,
    actionOpen: 'Открыть навык',
    actionStart: 'Начать сессию',
    actionEdit: 'Изменить',
  },
  plan: {
    segments: { day: 'День', week: 'Неделя', goals: 'Цели' },
    emptyTitle: 'План пока пуст',
    emptyHint: 'Запиши, что хочешь сделать сегодня, и поставь цель на будущее.',
    emptyAction: 'Добавить задачу',
    emptyGoalTitle: 'Целей пока нет',
    emptyGoalHint: 'Цель — это «ради чего». Разбей её на этапы и задачи.',
    emptyGoalAction: 'Поставить цель',
    overdue: 'Просрочено',
    timed: 'По времени',
    anytime: 'В любое время',
    done: 'Выполнено',
    showDone: (n: number) => `Показать выполненные · ${n}`,
    hideDone: 'Скрыть выполненные',
    someday: 'Когда-нибудь',
    weekLoad: (count: number, minutes: number) => `${count} ${plural(count, 'задача', 'задачи', 'задач')}${minutes > 0 ? ` · ${minutes} мин` : ''}`,
    weekOf: (date: string) => `Неделя с ${date}`,
    weekEmpty: 'Свободно',
    minutes: (n: number) => `${n} мин`,
    openCount: (n: number) => `${n} ${plural(n, 'открытая задача', 'открытые задачи', 'открытых задач')}`,
    goalCount: (n: number) => `${n} ${plural(n, 'цель в работе', 'цели в работе', 'целей в работе')}`,
    linkedHabit: (title: string) => `Привычка: ${title}`,
    linkedSkill: (title: string) => `Навык: ${title}`,
    goal: {
      editAction: 'Этапы и правка',
      addTask: 'Добавить задачу к цели',
      markDone: 'Цель достигнута',
      delete: 'Удалить',
      reopen: 'Вернуть в работу',
      progress: (done: number, total: number) => `${done} из ${total}`,
      noPlan: 'Добавь этапы или задачи',
      whyLabel: 'Ради чего',
      deadline: {
        none: 'Без срока',
        done: 'Готово',
        ok: (days: number) => `${days} ${plural(days, 'день', 'дня', 'дней')}`,
        soon: (days: number) => days === 0 ? 'Сегодня срок' : `Осталось ${days} ${plural(days, 'день', 'дня', 'дней')}`,
        overdue: (days: number) => `Просрочено на ${days} ${plural(days, 'день', 'дня', 'дней')}`,
      },
      nextMilestone: (title: string) => `Следующий шаг: ${title}`,
      status: { done: 'Достигнута' },
    },
    task: {
      overdueShort: 'Просрочено',
      somedayShort: 'Когда-нибудь',
      doneStatus: 'Выполнено',
      rescheduleToday: 'На сегодня',
      rescheduleTomorrow: 'На завтра',
      delete: 'Удалить',
    },
  },
}

export function today(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function addDays(date: string, delta: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(year, month - 1, day + delta)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
}

export function weekday(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const jsDay = new Date(year, month - 1, day).getDay()
  return jsDay === 0 ? 7 : jsDay
}

export function startOfWeek(date: string): string {
  return addDays(date, -(weekday(date) - 1))
}
