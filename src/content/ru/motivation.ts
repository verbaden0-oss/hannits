import type { MotivationInterviewSession, MotivationNextStep } from '../../db/types'

const valueOrSkip = (value: string, max: number) => value.trim().slice(0, max) || 'не указано'
const scoreOrSkip = (value: number | null) => value === null ? 'не оценено' : `${value}/10`
const countWord = (count: number, one: string, few: string, many: string) => {
  const lastTwo = count % 100
  const last = count % 10
  if (lastTwo >= 11 && lastTwo <= 14) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}
const nextStepName: Record<MotivationNextStep, string> = {
  casinoDeconstructor: 'Анти-казино',
  cognitiveDistortions: 'Тренажёр Мангера',
  thought: 'Дневник мыслей по КПТ',
  halt: 'Проверка HALT',
  task: 'Своя задача',
  none: 'Пока без следующего шага',
}

export const ruMotivation = {
  motivation: {
    title: 'Мотивация и выбор',
    tileTitle: 'Мотивация к изменениям',
    tileMeta: (count: number, session: MotivationInterviewSession | null) =>
      session
        ? `${count} ${countWord(count, 'разбор', 'разбора', 'разборов')} · важность ${scoreOrSkip(session.importance)} · уверенность ${scoreOrSkip(session.confidence)}`
        : 'Спокойно разобраться, что важно именно тебе',
    intro: {
      title: 'Без давления и обещаний',
      description: 'Сначала разберись, чего хочешь ты сам. Решение и темп остаются за тобой.',
      privacy: 'Записи хранятся на устройстве, а если ты вошёл в аккаунт — и в нём. Наставнику они уходят только по твоему выбору или согласию.',
      note: 'Это практика самопомощи, а не диагноз и не замена специалисту.',
      start: 'Начать разбор',
    },
    steps: {
      focus: {
        title: 'Что ты хотел бы изменить сейчас?',
        hint: 'Можно назвать азартную игру, тягу или конкретную ситуацию. Можно пропустить.',
        placeholder: 'Например: не открывать игру, когда остаюсь один вечером',
      },
      gives: {
        title: 'Что ситуация даёт тебе в моменте?',
        hint: 'Даже если потом есть последствия, попробуй заметить, что именно притягивает.',
        placeholder: 'Разрядка, азарт, отвлечение, надежда отыграться…',
      },
      costs: {
        title: 'Что в этой ситуации тебя уже не устраивает?',
        hint: 'Не нужно убеждать себя. Достаточно назвать то, что ты замечаешь.',
        placeholder: 'Например: тревога, потери времени, напряжение в отношениях',
      },
      importance: {
        title: 'Насколько важно тебе что-то изменить?',
        hint: '0 — сейчас не важно, 10 — очень важно. Оценивай себя, не чужие ожидания.',
        followUp: 'Почему это не на один балл ниже?',
        placeholder: 'Что делает изменение важным для тебя?',
        min: 'Пока не важно',
        max: 'Очень важно',
        skip: 'Не хочу оценивать важность',
      },
      confidence: {
        title: 'Насколько ты уверен, что можешь попробовать?',
        hint: 'Это оценка уверенности сейчас, не обещание и не экзамен.',
        followUp: 'Что могло бы поднять уверенность на один пункт?',
        placeholder: 'Маленькая поддержка или более лёгкий шаг',
        min: 'Пока не уверен',
        max: 'Уверен',
        skip: 'Не хочу оценивать уверенность',
      },
      value: {
        title: 'С чем важным для тебя связан этот выбор?',
        hint: 'Можно выбрать свою ценность или оставить поле пустым.',
        placeholder: 'Например: спокойствие, здоровье, семья, свобода',
        noValues: 'Можно назвать любую ценность своими словами',
      },
      nextStep: {
        title: 'Какой следующий шаг выбираешь ты?',
        hint: 'Шаг может быть маленьким. Можно ничего не планировать сейчас.',
        taskPlaceholder: 'Напиши посильный шаг',
      },
    },
    nextSteps: [
      { key: 'casinoDeconstructor', title: 'Анти-казино', hint: 'Разобрать ловушки игры' },
      { key: 'cognitiveDistortions', title: 'Тренажёр мыслей', hint: 'Проверить мысль без осуждения' },
      { key: 'thought', title: 'Дневник мыслей', hint: 'Разобрать ситуацию по КПТ' },
      { key: 'halt', title: 'HALT', hint: 'Проверить базовые потребности' },
      { key: 'task', title: 'Своя задача', hint: 'Записать выбранный шаг в План' },
      { key: 'none', title: 'Пока без шага', hint: 'Можно вернуться позже' },
    ] satisfies ReadonlyArray<{ key: MotivationNextStep; title: string; hint: string }>,
    followUp: {
      title: 'Удалось попробовать прошлый шаг?',
      hint: 'Любой ответ — информация для следующего решения, а не оценка тебя.',
      done: 'Да, получилось',
      partial: 'Попробовал частично',
      notNow: 'Пока не получилось',
      saved: 'Отметку сохранил',
      skip: 'Не сейчас',
    },
    progress: {
      title: 'Твой путь, без оценок',
      sessions: (count: number) => `${count} ${countWord(count, 'разбор', 'разбора', 'разборов')}`,
      importanceLabel: 'Важность',
      confidenceLabel: 'Уверенность',
      importance: (score: number | null) => `Важность ${scoreOrSkip(score)}`,
      confidence: (score: number | null) => `Уверенность ${scoreOrSkip(score)}`,
      rise: (count: number) => `на ${count} ${countWord(count, 'пункт', 'пункта', 'пунктов')} выше, чем в прошлый раз`,
      fall: (count: number) => `на ${count} ${countWord(count, 'пункт', 'пункта', 'пунктов')} ниже, чем в прошлый раз`,
      steady: 'оценка такая же, как в прошлый раз',
      tried: (count: number) => `Отмечено попыток: ${count}`,
      empty: 'Здесь появится история твоих собственных решений.',
    },
    review: {
      title: 'Твои ответы и выбор',
      saved: 'Разбор сохранён',
      summary: (session: MotivationInterviewSession) =>
        `Важность ${scoreOrSkip(session.importance)} · уверенность ${scoreOrSkip(session.confidence)}`,
      next: 'Сохранить разбор',
      nextStep: 'Открыть выбранный шаг',
      taskAdded: 'Добавить шаг в План',
      finish: 'Готово',
      disclosureTitle: 'Если продолжить с Наставником',
      disclosure:
        'При нажатии ИИ получит текущие ответы вместе с обычным контекстом Наставника: сводкой данных приложения и недавними сообщениями. Дневник мыслей и прошлые MI-сессии отдельно не прикладываются.',
      discuss: 'Отправить эту сессию Наставнику',
      noAi: 'Чтобы обсудить ответы с ИИ, включи Наставника и войди в аккаунт. Сохранение и упражнения доступны без этого.',
      noStep: 'Ты ничего не обязан выбирать сейчас. Можно закрыть разбор без следующего шага.',
    },
    controls: {
      back: 'Назад',
      next: 'Продолжить',
      skip: 'Пропустить',
      saveError: 'Не удалось сохранить разбор',
    },
    mentorPrompt: (session: MotivationInterviewSession) =>
      [
        '[МИ-сессия — пользователь сам попросил обсудить эти ответы с ИИ-Наставником]',
        `Что пользователь хочет изменить: ${valueOrSkip(session.focus, 160)}`,
        `Что ситуация ему даёт: ${valueOrSkip(session.whatItGives, 240)}`,
        `Что его в ней не устраивает: ${valueOrSkip(session.whatItCosts, 240)}`,
        `Важность изменения: ${scoreOrSkip(session.importance)}. Почему это важно: ${valueOrSkip(session.importanceReason, 200)}`,
        `Уверенность попробовать: ${scoreOrSkip(session.confidence)}. Что может помочь: ${valueOrSkip(session.confidenceSupport, 200)}`,
        `Связанная ценность: ${valueOrSkip(session.value ?? '', 120)}`,
        `Выбранный следующий шаг: ${session.nextStep === 'task' ? valueOrSkip(session.nextStepText, 160) : nextStepName[session.nextStep]}`,
        'Отрази услышанное без спора и давления. Сначала признай обе стороны сомнения, затем задай один открытый вопрос. Не предлагай план, пока пользователь сам не попросит.',
      ].join('\n'),
  },
} as const
