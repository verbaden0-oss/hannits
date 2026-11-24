import { plural } from './shared'
import type { DistortionId } from '../../engine/coach/distortions'
import type { MungerTendencyGroup, MungerTendencyId } from '../../engine/coach/munger-tendencies'
import type { CbtReframeExerciseId, LollapaloozaCaseId } from '../../engine/mungerTraining'

interface MungerTendencyCopy {
  name: string
  hint: string
  example: string
  options: readonly [MungerTendencyId, MungerTendencyId, MungerTendencyId]
}

export interface CbtReframeExerciseCopy {
  title: string
  situation: string
  automaticThought: string
  expectedDistortion: DistortionId
  distortionOptions: readonly [DistortionId, DistortionId, DistortionId]
  reframes: readonly [string, string, string]
  correctReframeIndex: 0 | 1 | 2
  explanation: string
}

export interface LollapaloozaCaseCopy {
  title: string
  scenario: string
  candidates: readonly [
    MungerTendencyId,
    MungerTendencyId,
    MungerTendencyId,
    MungerTendencyId,
    MungerTendencyId,
  ]
  activeDrivers: readonly [MungerTendencyId, MungerTendencyId, MungerTendencyId]
  breakFormula: string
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

const groupAntidotes: Record<MungerTendencyGroup, string> = {
  motivation:
    'Стоп-вопрос КПТ: «Чью выгоду сейчас обслуживает этот импульс — мою долгосрочную цель или чужой стимул?»',
  beliefs:
    'Стоп-вопрос КПТ: «Какой один проверяемый факт мог бы опровергнуть мою текущую уверенность?»',
  social:
    'Стоп-вопрос КПТ: «Если бы никто вокруг этого не делал и не видел, выбрал бы я это решение сам?»',
  perception:
    'Стоп-вопрос КПТ: «Как эта же цифра или ситуация выглядит без яркой упаковки и в масштабе целого месяца?»',
  learning:
    'Стоп-вопрос КПТ: «В каком состоянии сейчас моё тело (HALT) — не путаю ли я усталость или стресс с реальностью?»',
}

const cbtReframeExercises: Record<CbtReframeExerciseId, CbtReframeExerciseCopy> = {
  missedHabitDay: {
    title: 'КПТ-кейс 1 · Пропуск одного дня в серии',
    situation: 'Ты держал режим всю неделю, но вчера поздно вернулся и не выполнил привычку.',
    automaticThought: '«Серия сорвана, весь недельный прогресс насмарку — смысла продолжать сегодня уже нет».',
    expectedDistortion: 'allOrNothing',
    distortionOptions: ['allOrNothing', 'mindReading', 'personalization'],
    reframes: [
      'Я обязан сегодня сделать тройную норму, чтобы наказать себя за вчерашнюю слабость',
      '6 выполненных дней из 7 — это 85% успеха. Один пропуск не стирает навык; сегодня достаточно сделать мини-версию на 2 минуты',
      'Ничего страшного, можно забросить до следующего понедельника и начать с чистого листа',
    ],
    correctReframeIndex: 1,
    explanation:
      '«Всё или ничего» заставляет бросать путь из-за одной царапины. В КПТ работает правило «Не пропускать дважды» и опора на реальный процент выполнения (85%), а не на миф об идеальности.',
  },
  eveningUrgeChase: {
    title: 'КПТ-кейс 2 · Вечерний импульс «вернуть своё»',
    situation: 'Вечером после неожиданного расхода всплывает досада о потерянных ранее деньгах.',
    automaticThought: '«Если я сейчас быстро отыграю хотя бы часть прошлого минуса, тревога сразу отпустит и я успокоюсь».',
    expectedDistortion: 'chasingLosses',
    distortionOptions: ['chasingLosses', 'shouldStatements', 'labeling'],
    reframes: [
      'Попробую отыграть только половину и сразу поставлю жесткий стоп',
      'Тревогу вызывает дофаминовая тяга, а не отсутствие денег. Попытка отыграться — это покупка нового стресса и удвоение убытка',
      'Мне просто не везло в прошлый раз, сегодня расклад другой',
    ],
    correctReframeIndex: 1,
    explanation:
      'Погоня за отыгрышем маскируется под «решение финансовой проблемы», но на деле кормит зависимость. Принятие прошлого убытка как закрытого счёта мгновенно обезоруживает тягу.',
  },
  workMistakeCatastrophe: {
    title: 'КПТ-кейс 3 · Ошибка в рабочем проекте',
    situation: 'В отправленном отчёте нашлась неточность, руководитель попросил прислать исправленную версию.',
    automaticThought: '«Теперь все решат, что я некомпетентен, меня лишат премии и скоро уволят».',
    expectedDistortion: 'catastrophizing',
    distortionOptions: ['catastrophizing', 'gamblersFallacy', 'discountingPositive'],
    reframes: [
      'Это рабочая правка, на которую уйдёт 15 минут. Меня попросили уточнить цифру, а не объявили выговор',
      'Руководитель точно затаил злобу, надо срочно искать новую работу',
      'Я никогда не ошибаюсь, это они сами виноваты, что плохо проверили',
    ],
    correctReframeIndex: 0,
    explanation:
      'Катастрофизация прыгает от мелкого факта («нужна правка») к худшему финалу («увольнение»). Возврат к конкретному действию на 15 минут гасит панику.',
  },
  anxietyAsProof: {
    title: 'КПТ-кейс 4 · Тревога перед важным разговором',
    situation: 'Завтра предстоит обсудить условия проекта, внутри поднимается волнение и сжатие в груди.',
    automaticThought: '«Мне так тревожно и тяжело на душе — значит, разговор точно пройдёт ужасно и ничего не выйдет».',
    expectedDistortion: 'emotionalReasoning',
    distortionOptions: ['emotionalReasoning', 'illusionOfControl', 'nearMiss'],
    reframes: [
      'Раз душа не на месте, лучше отменить встречу под любым предлогом',
      'Моё волнение — это просто реакция нервной системы на значимое событие, а не прогноз будущего. Я подготовлю 3 тезиса на листке',
      'Я должен полностью подавить все эмоции и ничего не чувствовать',
    ],
    correctReframeIndex: 1,
    explanation:
      'Эмоциональное обоснование путает чувство со свидетельством факта («мне страшно = всё плохо»). Отделение эмоции от реальности возвращает способность подготовиться.',
  },
  nearMissIllusion: {
    title: 'КПТ-кейс 5 · Иллюзия «Был в шаге от победы»',
    situation: 'В рискованной затее или игре исход сорвался на последнем шаге («не хватило одной секунды / одного символа»).',
    automaticThought: '«Я был совсем рядом! Значит, я уже нащупал правильную волну и следующая попытка точно выстрелит».',
    expectedDistortion: 'nearMiss',
    distortionOptions: ['nearMiss', 'personalization', 'mentalFilter'],
    reframes: [
      'Надо сразу повторить с удвоенной силой, пока удача рядом',
      'В независимых случайных событиях «почти попал» — это 100% промах. Он не приближает следующий успех, а лишь дразнит дофамин',
      'Мне кто-то специально помешал в последний момент',
    ],
    correctReframeIndex: 1,
    explanation:
      'Мозг считывает «почти успех» как сигнал продолжать охоту. В случайной среде это главная наживка, вытягивающая ресурсы.',
  },
  harshShouldRigid: {
    title: 'КПТ-кейс 6 · Жёсткое давление «Я обязан»',
    situation: 'К вечеру накопилась усталость, но в списке висит ещё три второстепенные задачи.',
    automaticThought: '«Я обязан закрывать 100% списка в любой день, иначе я безвольный человек».',
    expectedDistortion: 'shouldStatements',
    distortionOptions: ['shouldStatements', 'fortuneTelling', 'gamblersFallacy'],
    reframes: [
      'Я действительно слабый, раз устал к вечеру',
      'Мне хотелось бы закрыть всё, но при усталости разумнее сделать один главный шаг на 10 минут, а несрочное перенести без вины',
      'Вообще перестану вести списки задач, от них один стресс',
    ],
    correctReframeIndex: 1,
    explanation:
      'Замена тиранического «я обязан» на гибкое «мне важно, и я выберу посильный шаг с учётом ресурсов» убирает паралич вины.',
  },
}

const lollapaloozaCases: Record<LollapaloozaCaseId, LollapaloozaCaseCopy> = {
  impulseRecoverySlip: {
    title: 'Связка 1 · Вечерний шторм после трудного дня',
    scenario:
      'Ты сильно устал к 22:00 (стресс), вспомнил о вчерашней денежной потере (боль лишения) и хочешь «прямо сейчас за 5 минут всё решить одним действием», чтобы не ложиться спать в неопределённости.',
    candidates: [
      'stressInfluenceTendency',
      'deprivalSuperreaction',
      'doubtAvoidanceTendency',
      'curiosityTendency',
      'senescenceMisinfluenceTendency',
    ],
    activeDrivers: [
      'stressInfluenceTendency',
      'deprivalSuperreaction',
      'doubtAvoidanceTendency',
    ],
    breakFormula:
      'Формула разрыва: 1) Стресс сузил обзор — сначала вода и пауза 15 минут (HALT). 2) Боль лишения толкает на догон — признай прошлую потерю закрытой. 3) Не гаси сомнения импульсивным кликом на ночь.',
  },
  perfectionistFreeze: {
    title: 'Связка 2 · Паралич перфекциониста',
    scenario:
      'Ты видишь в ленте чужие быстрые успехи (сравнение), боишься отступить от своего старого жёсткого плана, который уже не работает, и вообще перестаёшь открывать трекер, чтобы не видеть пропуски.',
    candidates: [
      'envyJealousyTendency',
      'inconsistencyAvoidanceTendency',
      'psychologicalDenial',
      'reciprocationTendency',
      'twaddleTendency',
    ],
    activeDrivers: [
      'envyJealousyTendency',
      'inconsistencyAvoidanceTendency',
      'psychologicalDenial',
    ],
    breakFormula:
      'Формула разрыва: перестань сравнивать свой черновик с чужой витриной, разреши себе снизить планку привычки до мини-версии (2 минуты) и честно посмотри на факты без самокритики.',
  },
  crowdFomoTrap: {
    title: 'Связка 3 · Ажиотаж и страх упустить выгоду (FOMO)',
    scenario:
      'В чате все обсуждают «верняковую тему» (толпа), таймер акции отсчитывает последние 10 минут (угроза упустить), а в памяти всплывает один яркий скриншот чужого выигрыша.',
    candidates: [
      'socialProofTendency',
      'deprivalSuperreaction',
      'availabilityMisweighing',
      'kantianFairnessTendency',
      'useItOrLoseItTendency',
    ],
    activeDrivers: [
      'socialProofTendency',
      'deprivalSuperreaction',
      'availabilityMisweighing',
    ],
    breakFormula:
      'Формула разрыва: искусственный таймер + шум толпы + яркая картинка — классический капкан маркетинга и казино. Любое решение, требующее спешки «здесь и сейчас», по умолчанию отвергается на 24 часа.',
  },
  authorityFatigue: {
    title: 'Связка 4 · Слепое согласие под давлением',
    scenario:
      'Уверенный эксперт или знакомый оказывает тебе мелкую услугу, сыплет сложными терминами и просит तुरंत вписаться в сомнительное обязательство.',
    candidates: [
      'authorityMisinfluenceTendency',
      'reciprocationTendency',
      'twaddleTendency',
      'envyJealousyTendency',
      'drugMisinfluenceTendency',
    ],
    activeDrivers: [
      'authorityMisinfluenceTendency',
      'reciprocationTendency',
      'twaddleTendency',
    ],
    breakFormula:
      'Формула разрыва: отдели вежливость за мелкую услугу от крупного решения, попроси сформулировать суть простыми словами на бумаге и возьми паузу до завтра.',
  },
}

export const ruMunger = {
  munger: {
    tendencies,
    groupAntidotes,
    cbtReframeExercises,
    lollapaloozaCases,
    trainer: {
      title: 'Психологические тенденции по Мангеру',
      tileTitle: 'Тенденции по Мангеру',
      tileMeta: (rounds: number) => `${rounds} ${plural(rounds, 'раунд', 'раунда', 'раундов')} · 25 тенденций`,
      browseIntro: 'Изучи 25 склонностей мышления из модели Чарльза Мангера и 15 ловушек КПТ. Это учебная карта и практикум, а не диагноз.',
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
      antidoteTitle: 'Стоп-вопрос КПТ (Антидот)',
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
      learningNote: 'Это модель психологических тенденций Чарльза Мангера и практикум КПТ-рефрейминга, а не клинический диагноз. Используй их как повод проверить свои доводы.',
      backToCatalog: 'К списку тенденций',
      scenarioTitle: 'Ситуация',
      reflectionTitle: 'Вопрос для размышления',
      selectTendencyAria: (name: string) => `Открыть упражнение: ${name}`,
      answerAria: (name: string) => `Выбрать ответ: ${name}`,
      generateExampleAria: 'Создать нейтральный вымышленный пример для выбранной тенденции',
      quizOptionAria: (name: string) => `Вариант ответа: ${name}`,
      answerStatusAria: 'Пояснение к выбранному ответу',
      exercisesHubTitle: 'Интерактивные упражнения и КПТ-практикумы',
      cbtDrillButton: 'КПТ-практикум: Ловушка и Антидот',
      cbtDrillSubtitle: '6 ситуаций · Найди искажение и выбери взвешенный КПТ-ответ',
      cbtDrillHeader: 'КПТ-практикум: Ловушка и Антидот',
      cbtDrillIntro: 'Двухшаговая тренировка: сначала назови когнитивное искажение в автоматической мысли, затем подбери реалистичный КПТ-ответ без самобичевания.',
      cbtDrillProgress: (current: number, total: number) => `Кейс ${current} из ${total}`,
      cbtThoughtLabel: 'Автоматическая мысль',
      cbtStep1Prompt: 'Шаг 1. Какое когнитивное искажение КПТ здесь звучит?',
      cbtStep2Prompt: 'Шаг 2. Выбери взвешенный КПТ-ответ (Рефрейминг):',
      cbtSuccessBadge: 'Точный КПТ-рефрейминг!',
      cbtReviewBadge: 'Разбор КПТ-ответа',
      cbtNextCase: 'Следующий КПТ-кейс',
      cbtFinishDrill: 'Завершить КПТ-практикум',
      lollaButton: 'Сложные связки · Эффект Лоллапалузы',
      lollaSubtitle: '4 шторм-сценария · Найди 3 сработавшие одновременно тенденции',
      lollaHeader: 'Разбор связки · Эффект Лоллапалузы',
      lollaIntro: 'Самые сильные импульсы возникают, когда 3 тенденции бьют в одну точку одновременно. Отметь ровно 3 действующие силы в ситуации, чтобы открыть формулу разрыва.',
      lollaProgress: (current: number, total: number) => `Связка ${current} из ${total}`,
      lollaPickPrompt: (found: number, required: number) =>
        `Отметь 3 действующие тенденции (найдено: ${found} из ${required}):`,
      lollaSolvedTitle: 'Связка вскрыта! Формула разрыва:',
      lollaFalsePositiveHint: 'Одна из выбранных тенденций здесь лишняя — сними её и найди точные 3 двигателя ситуации.',
      lollaNextCase: 'Следующая связка',
      lollaFinish: 'Завершить разбор связок',
    },
  },
} as const
