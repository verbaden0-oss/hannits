import { formatDate, formatDecimal, plural } from './shared'

const entriesCount = (n: number) => `${n} ${plural(n, 'запись', 'записи', 'записей')}`

export const ruJournal = {
  journal: {
    emptySubtitle: 'Мысли, итоги дня и разборы',
    subtitle: (count: number, streak: number) =>
      `${entriesCount(count)}${streak > 1 ? ` · ${streak} дн. подряд` : ''}`,
    greeting: {
      night: 'Доброй ночи! Как ты?',
      morning: 'Доброе утро! Как ты?',
      day: 'Добрый день! Как ты?',
      evening: 'Добрый вечер! Как ты?',
    },
    streak: (days: number) => `${days} дн.`,
    streakAria: (days: number) => `Дней подряд с записями: ${days}`,

    moodFaces: ['😣', '😕', '😐', '🙂', '😄'],
    moodWords: ['Тяжело', 'Так себе', 'Норм', 'Хорошо', 'Отлично'],
    moodTitle: 'Как ты сейчас?',

    templates: {
      thought: {
        title: 'Мысль',
        meta: 'Записать, что в голове',
        tag: 'мысли',
        prefill: '',
        hint: 'Что крутится в голове? Запиши как есть, без оценок.',
      },
      day: {
        title: 'Итоги дня',
        meta: '3 коротких вопроса',
        tag: 'итоги дня',
        prefill: 'Что получилось: \nЧто было трудно: \nЗавтра сделаю иначе: ',
        hint: 'Пара строк о сегодняшнем дне',
      },
      thanks: {
        title: 'Благодарность',
        meta: '3 хороших момента',
        tag: 'благодарность',
        prefill: 'Я благодарен за:\n1. \n2. \n3. ',
        hint: 'За что сегодня спасибо?',
      },
      trigger: {
        title: 'Триггер',
        meta: 'Разобрать тягу или срыв',
        tag: 'триггер',
        prefill: 'Ситуация: \nЧто почувствовал: \nЧто сделал: \nЧто помогло: ',
        hint: 'Что произошло и как ты справился?',
      },
    },
    presetTags: ['мысли', 'работа', 'отношения', 'опора', 'идеи', 'итоги дня', 'триггер', 'благодарность'],

    newEntry: 'Новая запись',
    editEntry: 'Редактировать запись',
    titlePlaceholder: 'Заголовок (необязательно)',
    titleLabel: 'Заголовок',
    bodyPlaceholder: 'О чём сейчас думаешь? Что произошло, что заметил?',
    bodyLabel: 'Текст записи',
    details: 'Энергия, стресс, теги и дата',
    energy: 'Энергия',
    stress: 'Стресс',
    scoreAria: (label: string, value: number) => `${label}: ${value} из 5`,
    score: (label: string, value: number) => `${label} ${value}/5`,
    tagPlaceholder: 'Свой тег…',
    tagLabel: 'Свой тег',
    addTag: 'Добавить',
    dateLabel: 'Дата записи',
    timeLabel: 'Время записи',
    save: 'Сохранить запись',
    saveEdit: 'Сохранить изменения',
    saving: 'Сохраняю…',
    saved: 'Запись сохранена',
    savedUnsynced: 'Сохранено, синхронизация с Obsidian позже',
    signedOut: 'Нужен вход в аккаунт',

    tag: (tag: string) => `#${tag}`,
    allTags: 'Все',
    searchPlaceholder: 'Поиск по записям и тегам…',
    nothingFound: 'Ничего не нашлось',

    trendTitle: '2 недели',
    trendMood: (value: number) => `настр. ${formatDecimal(value)}`,
    trendEnergy: (value: number) => `энерг. ${formatDecimal(value)}`,
    trendStress: (value: number) => `стресс ${formatDecimal(value)}`,
    trendAria: (day: string, value: number | null) =>
      value === null ? `${day}: нет отметки` : `${day}: ${formatDecimal(value)}`,

    today: 'Сегодня',
    yesterday: 'Вчера',
    day: (date: string, currentYear: number) => formatDate(date, currentYear),

    loading: 'Загружаю записи…',
    loadError: 'Не получилось загрузить записи. Проверь интернет.',
    emptyTitle: 'Здесь будут твои записи',
    emptyText: 'Пиши как есть: мысли, итоги дня, что помогло. Наставник сможет разобрать любую запись вместе с тобой.',
    emptyAction: 'Написать первую запись',

    notInObsidian: 'не в Obsidian',
    readAll: 'Читать полностью',
    collapse: 'Свернуть',
    discuss: 'Обсудить с наставником',
    edit: 'Редактировать',
    remove: 'Удалить',
    removeTitle: 'Удалить запись?',
    removeText: 'Запись удалится из дневника и из Obsidian.',
    removed: 'Запись удалена',
    removeError: 'Не получилось удалить. Попробуй ещё раз.',
    discussPrompt: (title: string, date: string, body: string) =>
      title
        ? `Разберём мою запись из дневника «${title}» (${date}):\n${body}`
        : `Разберём мою запись из дневника от ${date}:\n${body}`,
  },
} as const
