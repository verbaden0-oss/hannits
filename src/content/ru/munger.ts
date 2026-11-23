import { plural } from './shared'
import type { MungerTendencyId } from '../../engine/coach/munger-tendencies'

interface MungerTendencyCopy {
  name: string
  hint: string
  example: string
  options: readonly [MungerTendencyId, MungerTendencyId, MungerTendencyId]
}

const tendencies = {
  rewardPunishmentSuperresponse: {
    name: 'Сверхреакция на награду и наказание',
    hint: 'Награда или наказание могут резко менять поведение, иногда сильнее, чем мы ожидали.',
    example: 'После одного яркого успеха я резко увеличил объём работы, хотя условия не изменились.',
    options: ['rewardPunishmentSuperresponse', 'overoptimismTendency', 'deprivalSuperreaction'],
  },
  likingLovingTendency: {
    name: 'Симпатия и любовь',
    hint: 'Симпатия помогает замечать хорошее, но иногда мешает видеть недостатки и проверять доводы.',
    example: 'Я доверяю совету близкого друга больше, хотя ещё не проверил его аргументы.',
    options: ['dislikingHatingTendency', 'likingLovingTendency', 'reciprocationTendency'],
  },
  dislikingHatingTendency: {
    name: 'Неприязнь и ненависть',
    hint: 'Неприязнь может усиливать отрицательную оценку и заслонять сильные стороны человека или идеи.',
    example: 'Мне не нравится автор идеи, поэтому я сразу считаю само предложение плохим.',
    options: ['likingLovingTendency', 'mereAssociationTendency', 'dislikingHatingTendency'],
  },
  doubtAvoidanceTendency: {
    name: 'Избегание сомнений',
    hint: 'Желание быстрее избавиться от неопределённости может подтолкнуть к поспешному решению.',
    example: 'Я выбрал первый понятный вариант, лишь бы перестать сомневаться.',
    options: ['doubtAvoidanceTendency', 'inconsistencyAvoidanceTendency', 'socialProofTendency'],
  },
  inconsistencyAvoidanceTendency: {
    name: 'Избегание непоследовательности',
    hint: 'Мы можем держаться прежних решений и убеждений, даже когда появились новые факты.',
    example: 'Я уже выбрал план и поэтому игнорирую признаки, что он перестал подходить.',
    options: ['socialProofTendency', 'inconsistencyAvoidanceTendency', 'doubtAvoidanceTendency'],
  },
  curiosityTendency: {
    name: 'Любопытство',
    hint: 'Интерес к новому побуждает задавать вопросы, искать данные и изучать непривычные объяснения.',
    example: 'Увидев необычный результат, я проверяю, что могло его объяснить.',
    options: ['availabilityMisweighing', 'curiosityTendency', 'useItOrLoseItTendency'],
  },
  kantianFairnessTendency: {
    name: 'Кантианская справедливость',
    hint: 'Восприятие нечестного обращения может вызвать сильную реакцию и повлиять на дальнейший выбор.',
    example: 'Мне кажется, что обязанности распределили нечестно, и я хочу отказаться от всей работы.',
    options: ['kantianFairnessTendency', 'reciprocationTendency', 'envyJealousyTendency'],
  },
  envyJealousyTendency: {
    name: 'Зависть и ревность',
    hint: 'Сравнение с другими может сместить внимание к тому, чего у нас нет, и обесценить свой путь.',
    example: 'У коллеги получилось быстрее, и я решил, что мой собственный прогресс ничего не стоит.',
    options: ['deprivalSuperreaction', 'likingLovingTendency', 'envyJealousyTendency'],
  },
  reciprocationTendency: {
    name: 'Взаимность',
    hint: 'Мы склонны отвечать на помощь, уступку или давление — иногда автоматически и не в своих интересах.',
    example: 'Мне оказали услугу, и я соглашаюсь на неудобную просьбу только из чувства долга.',
    options: ['socialProofTendency', 'reciprocationTendency', 'likingLovingTendency'],
  },
  mereAssociationTendency: {
    name: 'Влияние ассоциаций',
    hint: 'Связь с приятным или неприятным прошлым опытом может окрашивать отношение к новому.',
    example: 'Я заранее не доверяю новому инструменту, потому что он напоминает о прошлой неудаче.',
    options: ['mereAssociationTendency', 'contrastMisreaction', 'likingLovingTendency'],
  },
  psychologicalDenial: {
    name: 'Психологическое отрицание',
    hint: 'Трудные факты иногда отодвигаются, чтобы уменьшить боль, но проблема остаётся без проверки.',
    example: 'Я не открываю выписку, потому что возможные цифры могут меня расстроить.',
    options: ['overoptimismTendency', 'doubtAvoidanceTendency', 'psychologicalDenial'],
  },
  excessiveSelfRegard: {
    name: 'Чрезмерная уверенность в себе',
    hint: 'Мы можем переоценивать собственные качества, решения и вклад в общий результат.',
    example: 'Я уверен, что моя часть проекта идеальна, и поэтому не прошу обратную связь.',
    options: ['authorityMisinfluenceTendency', 'excessiveSelfRegard', 'overoptimismTendency'],
  },
  overoptimismTendency: {
    name: 'Чрезмерный оптимизм',
    hint: 'Успех кажется вероятнее, а препятствия слабее, чем показывают доступные факты.',
    example: 'Я планирую закончить большой объём за вечер, не учитывая другие дела и перерывы.',
    options: ['rewardPunishmentSuperresponse', 'availabilityMisweighing', 'overoptimismTendency'],
  },
  deprivalSuperreaction: {
    name: 'Сверхреакция на лишение',
    hint: 'Возможная потеря или ограничение доступа может резко усилить желание вернуть или удержать своё.',
    example: 'Узнав, что привычный сервис скоро станет недоступен, я покупаю его сразу, не сравнив варианты.',
    options: ['deprivalSuperreaction', 'envyJealousyTendency', 'rewardPunishmentSuperresponse'],
  },
  socialProofTendency: {
    name: 'Следование за большинством',
    hint: 'Поведение других кажется подсказкой, особенно когда ситуация неясна или решение нужно быстро.',
    example: 'Все в группе согласились с планом, и я не озвучил свои сомнения.',
    options: ['authorityMisinfluenceTendency', 'socialProofTendency', 'reciprocationTendency'],
  },
  contrastMisreaction: {
    name: 'Искажение из-за контраста',
    hint: 'Оценка варианта меняется в зависимости от того, с чем его сравнивают рядом.',
    example: 'После особенно сложной недели обычный объём дел кажется лёгким, и я беру лишнее.',
    options: ['availabilityMisweighing', 'contrastMisreaction', 'overoptimismTendency'],
  },
  stressInfluenceTendency: {
    name: 'Влияние стресса',
    hint: 'Стресс может усилить привычную реакцию и сузить внимание до срочной части ситуации.',
    example: 'Из-за срочности я отвечаю резко, хотя обычно сначала уточнил бы детали.',
    options: ['doubtAvoidanceTendency', 'stressInfluenceTendency', 'drugMisinfluenceTendency'],
  },
  availabilityMisweighing: {
    name: 'Переоценка доступных примеров',
    hint: 'То, что легко вспомнить или ярко представить, кажется более частым или вероятным.',
    example: 'После одной заметной истории я думаю, что такая ошибка происходит постоянно.',
    options: ['socialProofTendency', 'availabilityMisweighing', 'overoptimismTendency'],
  },
  useItOrLoseItTendency: {
    name: 'Используй или утрати навык',
    hint: 'Навык или знание могут ослабевать без практики; регулярное применение помогает их поддерживать.',
    example: 'Я давно не повторял материал и замечаю, что вспоминаю его медленнее.',
    options: ['curiosityTendency', 'senescenceMisinfluenceTendency', 'useItOrLoseItTendency'],
  },
  drugMisinfluenceTendency: {
    name: 'Влияние психоактивных веществ',
    hint: 'Алкоголь и другие вещества могут менять внимание, оценку риска и контроль поведения.',
    example: 'После употребления я уверен, что могу принять важное решение без паузы и проверки.',
    options: ['stressInfluenceTendency', 'drugMisinfluenceTendency', 'rewardPunishmentSuperresponse'],
  },
  senescenceMisinfluenceTendency: {
    name: 'Влияние возрастных изменений',
    hint: 'С возрастом могут меняться память и скорость обработки информации; важно учитывать личные различия и обстоятельства.',
    example: 'Мне кажется, что учиться новому уже поздно, хотя я ещё не пробовал.',
    options: ['useItOrLoseItTendency', 'senescenceMisinfluenceTendency', 'excessiveSelfRegard'],
  },
  authorityMisinfluenceTendency: {
    name: 'Влияние авторитета',
    hint: 'Статус или уверенный тон человека могут заменить независимую оценку его аргументов.',
    example: 'Специалист говорит уверенно, и я не задаю уточняющих вопросов.',
    options: ['socialProofTendency', 'reasonRespectingTendency', 'authorityMisinfluenceTendency'],
  },
  twaddleTendency: {
    name: 'Пустословие',
    hint: 'Многословная или уверенная подача может создавать видимость содержания и убеждать без проверки фактов.',
    example: 'Совет звучит сложно и уверенно, поэтому я принимаю его, хотя не могу пересказать смысл.',
    options: ['twaddleTendency', 'reasonRespectingTendency', 'mereAssociationTendency'],
  },
  reasonRespectingTendency: {
    name: 'Влияние объяснения',
    hint: 'Само наличие объяснения может сделать просьбу убедительнее; стоит проверить, подтверждают ли её факты.',
    example: 'Я согласился, услышав объяснение, но не проверил, относится ли названная причина к делу.',
    options: ['twaddleTendency', 'doubtAvoidanceTendency', 'reasonRespectingTendency'],
  },
  lollapaloozaTendency: {
    name: 'Эффект Лоллапаллуза',
    hint: 'Несколько склонностей могут усилить друг друга и вместе резко повлиять на решение.',
    example: 'Спешка, мнение группы и яркая скидка вместе подталкивают меня купить то, что я не планировал.',
    options: ['lollapaloozaTendency', 'socialProofTendency', 'rewardPunishmentSuperresponse'],
  },
} satisfies Record<MungerTendencyId, MungerTendencyCopy>

export const ruMunger = {
  munger: {
    tendencies,
    trainer: {
      title: 'Психологические тенденции по Мангеру',
      tileTitle: 'Тенденции по Мангеру',
      tileMeta: (rounds: number) => `${rounds} ${plural(rounds, 'раунд', 'раунда', 'раундов')} · 25 тенденций`,
      browseIntro: 'Изучи 25 склонностей мышления из модели Чарльза Мангера. Это учебная карта, а не диагноз.',
      groupTitles: {
        motivation: 'Мотивы и реакции',
        beliefs: 'Убеждения и решения',
        social: 'Социальное влияние',
        perception: 'Восприятие ситуации',
        learning: 'Обучение и состояние',
      },
      emptyCatalog: 'Список пока не загрузился. Попробуй закрыть и открыть раздел ещё раз.',
      detailTitle: 'Как это может проявляться',
      curatedExampleTitle: 'Учебный пример',
      fictionalExampleButton: 'Попросить ИИ придумать пример',
      fictionalExampleLoading: 'Готовлю вымышленный пример…',
      fictionalExampleTitle: 'Дополнительный пример от ИИ',
      fictionalExampleOffline: 'ИИ-пример доступен только онлайн. Основные упражнения работают без сети.',
      fictionalExampleError: 'Не удалось получить пример. Можно продолжить с готовыми заданиями.',
      quizTitle: 'Смешанная тренировка',
      quizIntro: 'Выбери тенденцию, которая могла повлиять на решение. Это упражнение для размышления, не оценка тебя.',
      quizEmpty: 'Пока нет заданий. Можно выбрать тенденцию и прочитать пример.',
      questionProgress: (current: number, total: number) => `Пример ${current} из ${total}`,
      answerPrompt: 'Какая тенденция здесь заметна?',
      correctFeedback: 'Да, эта тенденция подходит к примеру.',
      incorrectFeedback: 'Здесь может лучше подойти другая тенденция. Модель помогает размышлять, а не ставит оценку.',
      explanationTitle: 'Почему так можно прочитать',
      nextQuestion: 'Следующий пример',
      finishQuiz: 'Завершить раунд',
      finishTitle: 'Раунд завершён',
      finishDescription: 'Ты потренировался замечать, как разные склонности влияют на решения.',
      finishButton: 'Сохранить практику',
      completionError: 'Не удалось сохранить отметку. Попробуй ещё раз.',
      retryCompletion: 'Повторить сохранение',
      savingPractice: 'Сохраняю отметку…',
      completionSaved: 'Практика сохранена в истории Опоры.',
      completionSavedButton: 'Сохранено',
      learningNote: 'Это модель психологических тенденций Чарльза Мангера, а не клинический диагноз и не классификация КПТ. Используй её как повод проверить свои доводы.',
      backToCatalog: 'К списку тенденций',
      scenarioTitle: 'Ситуация',
      reflectionTitle: 'Вопрос для размышления',
      selectTendencyAria: (name: string) => `Открыть упражнение: ${name}`,
      answerAria: (name: string) => `Выбрать ответ: ${name}`,
      generateExampleAria: 'Создать нейтральный вымышленный пример для выбранной тенденции',
      quizOptionAria: (name: string) => `Вариант ответа: ${name}`,
      answerStatusAria: 'Пояснение к выбранному ответу',
    },
  },
} as const
