const plural = (n: number, one: string, few: string, many: string): string => {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

const monthsGenitive = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

export function formatDate(date: string, currentYear?: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const base = `${day} ${monthsGenitive[month - 1]}`
  return currentYear !== undefined && year !== currentYear ? `${base} ${year}` : base
}

export function formatDecimal(value: number, digits = 1): string {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export const ru = {
  tabs: {
    today: 'Сегодня',
    path: 'Путь',
    plan: 'План',
    progress: 'Прогресс',
    profile: 'Профиль',
  },
  screens: {
    today: 'Сегодня',
    path: 'Путь',
    plan: 'План',
    progress: 'Прогресс',
    profile: 'Профиль',
    back: 'Назад',
  },
  common: {
    min: 'мин',
    close: 'Закрыть',
  },
  months: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  today: {
    moods: ['😞', '😕', '😐', '🙂', '😄'],
    moodLabels: ['Тяжело', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'],
  },
  achievements: {
    'first-checkin': { title: 'Первый шаг', hint: 'Первая отметка привычки' },
    'streak-7': { title: 'Неделя подряд', hint: 'Серия 7 дней' },
    'streak-30': { title: 'Месяц на автопилоте', hint: 'Серия 30 дней' },
    'streak-100': { title: 'Сто дней', hint: 'Серия 100 дней' },
    'first-stage': { title: 'Этап пройден', hint: 'Первый закрытый этап навыка' },
    'first-level-up': { title: 'Рост', hint: 'Первое повышение уровня привычки' },
    'first-reflection': { title: 'Стоп, оглянись', hint: 'Первая вечерняя рефлексия' },
  },
  progress: {
    heatTitle: 'Год привычек',
    heat12: '12 недель',
    heatYear: 'Весь год',
    heatLegendLess: 'Меньше',
    heatHint: 'Коснись дня',
    heatDate: 'Выбрать день на карте',
    heatLegendMore: 'Больше',
    earnedOf: (earned: number, total: number) => `${earned} из ${total}`,
    recordsTitle: 'Рекорды',
    recordStreak: 'Лучшая серия',
    recordDays: 'Дней с отметкой',
    recordMinutes: 'Минут практики',
    achievementsTitle: 'Достижения',
    earnedNone: 'Первое достижение появится после первых отметок.',
    lockedShow: (n: number) => `Ещё ${n}`,
    lockedHide: 'Скрыть',
    heatSelected: (date: string, pct: string) => `${date}: выполнено ${pct}`,
    heatSelectedNone: (date: string) => `${date}: нет запланированных дел`,
    weekTitle: 'Итоги недели',
    insightsTitle: 'Наблюдения',
    moodInsight: (diff: string, higher: boolean) =>
      higher
        ? `За 4 недели: в дни, когда сделано 80% привычек и больше, настроение выше на ${diff}. Маленькие шаги работают.`
        : `За 4 недели: в дни с большим числом отметок настроение ниже на ${diff}. Может, планка слишком высокая — попробуй мини-версии.`,
    votesTitle: 'Голоса за нового себя',
    votesHint: 'Каждая отметка — голос за того, кем ты становишься.',
    votes: (n: number) => `${n} ${plural(n, 'голос', 'голоса', 'голосов')}`,
    weekHabits: 'Отметок',
    weekPractice: 'Практики',
    weekMood: 'Настроение',
    weekNoMood: '—',
    weekCompare: (diff: number) =>
      diff > 0 ? `+${diff} к прошлой неделе` : diff < 0 ? `${diff} к прошлой неделе` : 'как на прошлой неделе',
  },
  plan: {
    recovery: {
      title: 'Восстановление',
      subtitle: 'Только на этом устройстве',
      sosTitle: 'SOS · Серфинг тяги',
      sosHint: 'Остановиться, подышать и переждать волну · 4 спокойных шага',
      sosAction: 'Начать SOS',
      intro: 'Тихий режим для тех, кто хочет бросить игру или уже идёт к этому. Здесь — твой план, опоры и практики. Это не лечение и не экстренная помощь.',
      enableTitle: 'Режим восстановления',
      enableHint: 'Включи, если тебе это нужно. Данные останутся на устройстве и не попадут в синхронизацию.',
      enable: 'Включить',
      disable: 'Выключить',
      editPlan: 'Настроить',
      enabledToast: 'Режим восстановления включён',
      disabledToast: 'Режим восстановления выключен',
      disclaimer: 'Stride помогает замечать и действовать, но не заменяет терапию. Если тяжело — обратись к специалисту.',
      cleanTitle: 'Чистый путь',
      cleanDays: (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`,
      cleanBest: (n: number) => `Лучший период: ${n} ${plural(n, 'день', 'дня', 'дней')}`,
      cleanSince: (date: string) => `С ${date}`,
      savedHint: 'Считается по сумме, которую ты указал. Это не финансовый совет.',
      valuesTitle: 'Ради чего',
      valuesHint: 'Что для тебя важно и ради чего ты меняешь жизнь.',
      supportPlanTitle: 'Мой план поддержки',
      supportPlanHint: 'Ценности, ранние признаки, триггеры и барьеры.',
      historyTitle: 'История записей',
      historyOpen: 'Показать историю',
      historyClose: 'Скрыть историю',
      thoughtCount: (n: number) => `${n} ${plural(n, 'запись', 'записи', 'записей')}`,
      warningTitle: 'Ранние признаки',
      triggersTitle: 'Триггеры',
      barriersTitle: 'Барьеры',
      safetyOpen: 'План безопасности',
      practicesTitle: 'Практики',
      practicesHint: 'Короткие упражнения. Выбирай то, что помогает именно тебе.',
      practice: {
        halt: { title: 'HALT', hint: 'Голод, злость, одиночество, усталость — частая причина тяги.' },
        urge: { title: 'Замерить тягу', hint: 'Один ползунок — и ты видишь, что волна проходит.' },
        thought: { title: 'Дневник мысли', hint: 'Разобрать мысль по семи колонкам и отделить факты.' },
        lapse: { title: 'Разбор срыва', hint: 'Цепочка без осуждения: что было, что помогло бы.' },
        safety: { title: 'План безопасности', hint: 'Заранее решить, что делать в трудный момент.' },
      },
      addPractice: 'Добавить задачей',
      practiceAdded: 'Практика добавлена в задачи',
      urgeTitle: 'Журнал тяги',
      urgeEmpty: 'Пока нет записей. Это нормально.',
      urgeCount: (n: number) => `${n} ${plural(n, 'запись', 'записи', 'записей')}`,
      urgeAverage: (v: string) => `Средняя сила: ${v} из 10`,
      urgeHigh: (n: number) => `Сильных тяг за неделю: ${n}`,
      reviewsTitle: 'Разборы срыва',
      reviewsEmpty: 'Разборов пока нет',
      thoughtsTitle: 'КПТ-дневник',
      thoughtsEmpty: 'Записей пока нет',
      settingsTitle: 'Настройки восстановления',
      lapse: { title: 'Разбор срыва' },
      thought: { title: 'Дневник мысли' },
    },
  },
}
