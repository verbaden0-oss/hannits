/** Чистые типы данных Stride. Импортируются и движком, и базой; без зависимостей. */

/** День недели: 1 — понедельник … 7 — воскресенье (PLAN §4, неделя начинается с пн). */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Статус отметки привычки за день (SPEC: сделано / мини / пропуск / заморозка). */
/** `progress` — счётчик начат, но цель дня не достигнута (как «ещё не сделано»: не продлевает серию). */
export type CheckinStatus = 'done' | 'mini' | 'miss' | 'freeze' | 'progress'

export type Category =
  | 'health'
  | 'sleep'
  | 'mind'
  | 'learning'
  | 'creativity'
  | 'productivity'
  | 'finance'
  | 'relationships'
  | 'calm'
  | 'home'

/** Готовая привычка каталога (SPEC, пример записи). */
export interface CatalogItem {
  id: string
  title: string
  category: Category
  /** Имя иконки Lucide (например, «book-open»). */
  icon: string
  mini: string
  full: string
  /** Сложность 1–5. */
  difficulty: 1 | 2 | 3 | 4 | 5
  identity: string
  anchors: string[]
  tips: string[]
  /** Уровни от мини к цели; движок предлагает переходы по ним. */
  progression: string[]
}

/** Привычка пользователя. Индекс уровня — в `progression`. */
export interface Habit {
  id: string
  catalogId: string | null
  title: string
  mini: string
  full: string
  anchor: string | null
  days: Weekday[]
  /** Время напоминания «HH:MM» или null. */
  time: string | null
  color: string
  icon: string
  level: number
  progression: string[]
  identity: string | null
  place: string | null
  fallback: string | null
  /** «Во время этого я разрешаю себе…» (SPEC: temptation bundling). */
  allowance: string | null
  /** Главное препятствие (WOOP): «что обычно мешает». Поле без индекса — миграция не нужна. */
  obstacle?: string | null
  /** Привычка-счётчик: сколько раз за день до «готово» (например, 8 стаканов). null/отсутствует — обычная. Поле без индекса. */
  targetCount?: number | null
  /** Гибкое расписание «N раз в неделю» (в любые дни). null/отсутствует — по дням `days`. Поле без индекса. */
  weeklyTarget?: number | null
  /** Единица счётчика для показа: «стакан», «мин». Поле без индекса. */
  unit?: string | null
  /** Порядок привычки на «Пути» (ручная перестановка). Поле без индекса — миграция не нужна. */
  sortOrder?: number | null
  /** Подпись контракта с собой. */
  contractSigned: string | null
  /** Локальная дата YYYY-MM-DD. */
  createdAt: string
  /** Дата последнего изменения уровня; от неё считаются 7 «сделано» / 2 пропуска. */
  levelChangedAt: string | null
  /** Сколько раз принято повышение уровня этой привычки (достижение «Рост»). Хранится у привычки: счётчик в профиле терялся при синхронизации. */
  levelUps?: number
  /** Дата возврата из архива: заморозки за дни архива не записываются. */
  restoredAt?: string | null
  /** Дата отправки в архив (для расчёта интервала паузы при возврате). Поле без индекса. */
  archivedAt?: string | null
  /** Интервалы паузы/архива (YYYY-MM-DD..YYYY-MM-DD): дни внутри не считаются пропусками. Поле без индекса. */
  pausedPeriods?: { from: string; to: string }[]
  /** Дата последнего изменения расписания дней недели: прошлые дни без отметок не считаются пропусками. Поле без индекса. */
  scheduleChangedAt?: string | null
  /** «Позже» на предложение уровня: дни по эту дату не считаются (поле без индекса — миграция не нужна). */
  proposalSnoozedAt?: string | null
  archived: boolean
}

/** Отметка привычки за день. `[habitId+date]` уникальна. */
export interface Checkin {
  /** С версии 3 новые отметки — «привычка:дата». */
  id: string
  /** Метка изменения (мс) для синхронизации — ставит база сама (changeTracking). */
  updatedAt?: number
  habitId: string
  /** Локальная дата YYYY-MM-DD (PLAN §4). */
  date: string
  status: CheckinStatus
  /** Накоплено за день для привычки-счётчика (1..targetCount). Поле без индекса. */
  count?: number
  note?: string
}

export type SkillKind = 'skill' | 'hobby'

/** Ключ этапа плана; название для показа — `ru.stages[key]` (с версии схемы 2 в базе хранятся ключи). */
export type StageKey = 'intro' | 'basics' | 'practice' | 'confidence' | 'mastery'

/** Этап плана прогрессии навыка (engine/plan.ts). */
export interface PlanStage {
  key: StageKey
  /** Длина этапа в неделях: 2–4 у навыка, 3 у хобби. */
  weeks: number
  /** Длина сессии в минутах на этом этапе. */
  minutes: number
  /** Запланированных сессий на этап = дни недели × недели. */
  targetSessions: number
}

/** Навык или хобби пользователя. */
export interface Skill {
  id: string
  kind: SkillKind
  title: string
  goal: string
  /** Стартовый уровень 1–5; от него зависит первый этап плана. */
  startLevel: number
  minutesPerSession: number
  days: Weekday[]
  /** Длина этапа в неделях: 2–4 у навыка, у хобби всегда 3. */
  stageWeeks: number
  stages: PlanStage[]
  /** Индекс текущего этапа; равен stages.length, когда план пройден. */
  currentStage: number
  /** Начало текущего этапа (дата) — для отсчёта недель этапа. */
  stageStartedAt: string | null
  /** ID сессий дня перехода, завершённых на предыдущем этапе (защита от двойного зачёта). */
  stagePriorSessionIds?: string[]
  /** Когда пользователь ответил на «сбавить темп» (принял или «позже»): недели до этой даты больше не считаются. Поле без индекса — миграция не нужна. */
  slowDownAt?: string | null
  xp: number
  createdAt: string
}

/** Сессия практики (SPEC). */
export interface Session {
  id: string
  skillId: string
  /** Локальная дата YYYY-MM-DD — для подсчёта выполнения по неделям (PLAN). */
  date: string
  minutes: number
  /** Цель сессии: «что улучшаю сегодня». */
  focus: string | null
  /** Самооценка 1–10. */
  rating: number
  /** Индекс этапа, на котором записана сессия (0..stages.length - 1). */
  stageIndex?: number
}

/** Карточка интервального повторения; вынесена из skills (PLAN §6). */
export interface RepCard {
  id: string
  skillId: string
  front: string
  back: string
  /** Текущий интервал в днях: 1, 3, 7 или 14. */
  intervalDays: number
  dueDate: string
  createdAt: string
}

/** Вечерняя рефлексия — голубое кольцо и недельные итоги (PLAN §6). */
export interface Reflection {
  date: string
  /** Настроение 1–5. */
  mood: number
  note: string | null
  /** Самооценка уровня энергии 1–5; нет в записях, созданных до v6. */
  energy?: number
  /** Самооценка напряжения 1–5; нет в записях, созданных до v6. */
  stress?: number
}

export type ThemeSetting = 'system' | 'light' | 'dark'

export interface ProfileSettings {
  reminderTime: string | null
  /** Тема интерфейса; нет поля — как в системе (поле без индекса, миграция не нужна). */
  theme?: ThemeSetting
}

/** Профиль — одна запись с id «me». */
export interface Profile {
  id: 'me'
  name: string
  /** Идентичность: «Я человек, который…». */
  identity: string | null
  /** Сжатый data URL аватарки (WebP/JPEG 256×256). Поле без индекса — миграция не нужна. */
  avatar?: string | null
  /** id достижения → дата выдачи. */
  achievements: Record<string, string>
  /** Сколько раз принято повышение уровня привычки (для достижения «Рост»). */
  levelsUpped: number
  settings: ProfileSettings
  onboarded: boolean
  createdAt: string
}

/** Статус задачи. `cancelled` — задача снята, но осталась в истории. */
export type TaskStatus = 'open' | 'done' | 'cancelled'

/** Повтор задачи: без повтора, ежедневно, по будням, раз в неделю. */
export type TaskRepeat = 'none' | 'daily' | 'weekdays' | 'weekly'

/** Практика восстановления, которую можно добавить задачей. */
export type PracticeKey =
  | 'halt'
  | 'urge'
  | 'thought'
  | 'lapse'
  | 'safety'
  | 'cognitiveDistortions'
  | 'casinoDeconstructor'
  | 'logicTrainer'

/** Задача на день или «когда-нибудь». Дата — локальная строка YYYY-MM-DD. */
export interface Task {
  id: string
  title: string
  note: string | null
  /** Дата задачи; null — «когда-нибудь». */
  date: string | null
  /** Время «HH:MM» или null — в любое время. */
  time: string | null
  durationMin: number | null
  priority: 1 | 2 | 3
  status: TaskStatus
  /** ISO-время завершения (для истории); null — не завершена. */
  completedAt: string | null
  /** Связь с целью. */
  goalId: string | null
  /** Связь с привычкой: «отметить» ведёт на «Сегодня». */
  habitId: string | null
  /** Связь с навыком: «начать сессию». */
  skillId: string | null
  /** Задача-практика восстановления. */
  practiceKey: PracticeKey | null
  repeat: TaskRepeat
  /** Общий id экземпляров повторяющейся задачи. */
  seriesId: string | null
  /** Локальное напоминание в дату и время. */
  remind: boolean
  /** Нет у старых задач: заданное время трактуется как согласие на напоминание. */
  remindConfigured?: boolean
  /** Порядок внутри дня. */
  sortOrder: number
  createdAt: string
  /** Сколько раз открытая задача переносилась вперёд. Поле без индекса — миграция не нужна. */
  postponedCount?: number
  /** Метка изменения для синхронизации — ставит база сама. */
  updatedAt?: number
}

export interface GoalMilestone {
  id: string
  title: string
  done: boolean
}

/** Цель: «ради чего» и этапы. Прогресс считается по этапам и связанным задачам. */
export interface Goal {
  id: string
  title: string
  why: string | null
  /** Срок YYYY-MM-DD; null — без срока. */
  targetDate: string | null
  status: 'active' | 'done' | 'paused'
  milestones: GoalMilestone[]
  habitId: string | null
  skillId: string | null
  createdAt: string
  updatedAt?: number
}

/** Быстрая проверка HALT: голод, злость, одиночество, усталость. */
export type HaltKey = 'hungry' | 'angry' | 'lonely' | 'tired'

/** Завершённая короткая практика без отдельной формы/записи. */
export interface RecoveryPracticeEvent {
  id: string
  practiceKey: PracticeKey
  /** Локальная дата YYYY-MM-DD. */
  date: string
  completedAt: string
}

export type MotivationNextStep =
  | 'casinoDeconstructor'
  | 'cognitiveDistortions'
  | 'thought'
  | 'halt'
  | 'task'
  | 'none'

export type MotivationFollowUp = 'done' | 'partial' | 'notNow'

/** Запись добровольного мотивационного интервью; входит в план «Опоры» и синхронизируется вместе с ним. */
export interface MotivationInterviewSession {
  id: string
  date: string
  createdAt: string
  focus: string
  whatItGives: string
  whatItCosts: string
  importance: number | null
  importanceReason: string
  confidence: number | null
  confidenceSupport: string
  value: string | null
  nextStep: MotivationNextStep
  nextStepText: string
  followUp: MotivationFollowUp | null
}

export interface SupportContact {
  name: string
  phone: string
}

/** Coping-карта (карточка быстрого совладания на устройстве). */
export interface CopingCard {
  id: string
  title: string
  trigger: string
  thought: string
  action: string
  color: string
  icon: string
  source: 'user' | 'coach'
  createdAt: string
  updatedAt: string
  timesUsed?: number
  helpfulCount?: number
  lastUsedAt?: string | null
}

/**
 * План восстановления — одна запись «me». Хранится только на устройстве:
 * таблица не входит в SYNCED_TABLES; переносится только в личном JSON-файле.
 */
export interface RecoveryPlan {
  id: 'me'
  enabled: boolean
  /** Дата отказа от игры. */
  startedAt: string | null
  /** Даты срывов: «чистый путь» считается от последней. */
  relapses: string[]
  /** Средний расход в день, который ввёл пользователь. */
  dailySpend: number | null
  currency: string
  /** «Ради чего» — ценности и причины. */
  values: string[]
  /** Ранние признаки, которые пользователь отметил сам. */
  warningSigns: string[]
  triggers: string[]
  /** Практические барьеры: самоблокировки, самоисключение. */
  barriers: string[]
  /** История завершённых практик без отдельной формы; отсутствует в старых записях. */
  practiceHistory?: RecoveryPracticeEvent[]
  /** Добровольные мотивационные разборы; локально, с включением только в личную копию. */
  motivationSessions?: MotivationInterviewSession[]
  /** Контакт экстренной поддержки («Кому позвонить, когда тяжело»). */
  supportContact?: SupportContact | null
  /** Личные Coping-карты (только на устройстве). */
  copingCards?: CopingCard[]
  updatedAt?: number
}

/** Разбор срыва (AVE/BCA): без осуждения, только цепочка и следующий шаг. */
export interface LapseReview {
  id: string
  date: string
  whatHappened: string
  triggers: string[]
  thoughts: string[]
  feelings: string[]
  whatHelped: string[]
  nextTime: string
  createdAt: string
  /** Поведенческая цепочка ДБТ (шаги до срыва). */
  chain?: string[]
  /** Наиболее ранняя точка разрыва цепи. */
  breakPoint?: string
  /** Различение единичного срыва и серии ставок (AVE). */
  episodeType?: 'slip' | 'binge'
  /** Факторы уязвимости HALT в момент события. */
  haltFlags?: HaltKey[]
  /** Отметка, что эффект нарушенного воздержания разобран. */
  aveChecked?: boolean
}

/** КПТ-дневник из 7 колонок — необязательная практика. */
export interface ThoughtRecord {
  id: string
  date: string
  situation: string
  automaticThought: string
  emotions: string
  evidenceFor: string
  evidenceAgainst: string
  balancedThought: string
  action: string
  createdAt: string
  /** Распознанные когнитивные искажения (до 3). */
  distortions?: string[]
  /** Вторичная выгода мысли (до 160 символов). */
  payoff?: string
  /** Создана с поддержкой ИИ. */
  aiAssisted?: boolean
  /** Вера в автоматическую мысль до и после рефрейма (0–100%). */
  convictionBefore?: number
  convictionAfter?: number
  /** Сила эмоции до и после разбора (0–100%). */
  emotionIntensityBefore?: number
  emotionIntensityAfter?: number
}

export type UrgeTriggerCategory =
  | 'boredom'
  | 'stress'
  | 'conflict'
  | 'fatigue'
  | 'loneliness'
  | 'financial'
  | 'cue'
  | 'celebration'
  | 'other'

export type UrgeOutcome = 'surf_success' | 'delayed' | 'lapse'

/** Запись журнала тяги. `at` — ISO-время, если известно. */
export interface UrgeEntry {
  id?: string
  date: string
  urge: string
  intensity: number
  emotion: string | null
  at?: string
  /** Местный час записи 0–23 (считается при сохранении, чтобы движок оставался чистым). */
  hour?: number
  intensityAfter?: number | null
  triggerCategory?: UrgeTriggerCategory | null
  antecedent?: string | null
  automaticThought?: string | null
  haltFlags?: HaltKey[]
  copingUsed?: string | null
  outcome?: UrgeOutcome | null
}

/** Полная запись волны тяги в Dexie v7 (`urgesLog`, строго локальная). */
export interface UrgeRecord extends UrgeEntry {
  id: string
}

export type StageOfChange =
  | 'precontemplation'
  | 'contemplation'
  | 'preparation'
  | 'action'
  | 'maintenance'
  | 'relapse_recycling'

export type SchemaModeId =
  | 'impulsive_child'
  | 'punitive_critic'
  | 'detached_protector'
  | 'healthy_adult'

export type TherapySessionMode =
  | 'cbt_dialogue'
  | 'urge_surfing'
  | 'lapse_chain'
  | 'checkin'
  | 'advisor_strategy'
  | 'advisor_challenger'
  | 'advisor_mentor'

export type GrcsDomainId =
  | 'illusion_of_control'
  | 'predictive_control'
  | 'interpretive_bias'
  | 'inability_to_stop'
  | 'positive_expectancies'

export type GamblingPathwayId = 'conditioned' | 'emotional' | 'impulsive'

export interface CoreBeliefItem {
  id: string
  statement: string
  reframe: string | null
  convictionPct: number
  updatedAt: string
  validFrom?: string
  invalidatedAt?: string | null
}

export interface IntermediateRuleItem {
  id: string
  assumption: string
  alternative: string | null
  updatedAt: string
  validFrom?: string
  invalidatedAt?: string | null
}

export interface CdMemoryEntry {
  id: string
  distortionId: string
  grcsDomain: GrcsDomainId
  triggerQuote: string
  severity: number
  frequency: number
  validFrom: string
  lastSeenAt: string
  invalidatedAt?: string | null
  bestTechnique?: string | null
  avgConvictionDrop?: number
}

export interface GsasEntry {
  date: string
  score: number
}

export interface BehavioralExperiment {
  id: string
  hypothesis: string
  action: string
  predictedOutcome: string
  predictedAnxiety: number
  actualOutcome?: string | null
  actualAnxiety?: number | null
  learning?: string | null
  status: 'open' | 'done'
  linkedTaskId?: string | null
  createdAt: string
}

/** Клиническая КПТ-концептуализация случая по Беку (строго локальная таблица). */
export interface CaseFormulation {
  id: 'me'
  stageOfChange: StageOfChange
  pathway?: GamblingPathwayId
  coreBeliefs: CoreBeliefItem[]
  intermediateRules: IntermediateRuleItem[]
  activeModes: SchemaModeId[]
  cdMemory?: CdMemoryEntry[]
  gsasHistory?: GsasEntry[]
  trainerWeakSpots?: string[]
  updatedAt: string
}

export interface PersistedProposalStatus {
  status: 'idle' | 'done'
  appliedAt?: string
}

export interface TherapyTurnItem {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** Реплика без личных записей и источников: её можно использовать для памяти Наставника. */
  basicChat?: boolean
  /** Записи, на которые опирался ответ. */
  sources?: CoachSource[]
  createdAt?: string
  proposals?: unknown[]
  widgets?: unknown[]
  savedNotes?: Array<{ id: string; text: string }>
  proposalStatuses?: Record<string, PersistedProposalStatus>
}

/** Источник ответа Наставника: заметка Obsidian или запись Stride. */
export type CoachSource =
  | { kind: 'note'; vault: string; path: string }
  | { kind: 'stride'; table: string; id: string }

/** Вывод о человеке из карты личности (таблица схемы 8; клиент её пока не наполняет). */
export interface PersonaClaim {
  id: string
  dimension: string
  status: string
  updatedAt: string
}

/** Сессия живого КПТ-психолога (`therapySessions`). */
export interface TherapySession {
  id: string
  title: string
  mode: TherapySessionMode
  startedAt: string
  updatedAt: string
  archived?: boolean
  turns: TherapyTurnItem[]
  summary?: string | null
  keyInsights?: string[]
  distortionsAddressed?: string[]
  experiments?: BehavioralExperiment[]
}

/** Запись памяти или истории чата Наставника в БД для облачной синхронизации. */
export interface CoachMemoryRecord {
  id: string
  data: unknown
  updatedAt?: number
}
