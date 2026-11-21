/**
 * src/engine/coach/copingAdvice.ts — чистые функции генерации персональных
 * подсказок Наставника для Coping-карт на основе контекста пользователя.
 *
 * Инвариант CLAUDE.md §4: чистая функция, без зависимостей от времени (nowHour передаётся аргументом),
 * без обращений к DOM, React, Zustand или базе данных, без кириллицы (все тексты и ключевые слова
 * передаются через аргумент lexicon из src/content/ru.ts).
 */

export interface CopingAdviceLexicon {
  readonly nightOrFatigue: string
  readonly gamblingOrUrge: string
  readonly boredomOrVoid: string
  readonly stressOrOverwhelm: string
  readonly defaultTip: string
  readonly fromNotes: (text: string) => string
  readonly habitsDone: (count: number) => string
  readonly tasksDone: (count: number) => string
  readonly discussPrompt: string
  readonly keywords: {
    readonly fatigue: readonly string[]
    readonly gambling: readonly string[]
    readonly boredom: readonly string[]
    readonly stress: readonly string[]
    readonly noteGambling: readonly string[]
    readonly noteFatigue: readonly string[]
    readonly noteStress: readonly string[]
  }
}

export interface CopingAdviceInput {
  card: {
    title: string
    trigger: string
    thought: string
    action: string
  }
  lexicon: CopingAdviceLexicon
  notes?: readonly { category?: string; text: string }[]
  checkins?: readonly { habitId: string; date: string }[]
  tasks?: readonly { status: string; completedAt?: string | null }[]
  todayStr?: string
  todayHabitsDone?: number
  todayTasksDone?: number
  nowHour?: number
}

export interface CopingAdviceResult {
  tips: string[]
}

function matchesAny(haystack: string, needles: readonly string[]): boolean {
  const lower = haystack.toLowerCase()
  return needles.some((needle) => lower.includes(needle.toLowerCase()))
}

export function generateCopingAdvice(input: CopingAdviceInput): CopingAdviceResult {
  const {
    card,
    lexicon,
    notes = [],
    checkins = [],
    tasks = [],
    todayStr = '',
    nowHour = 12,
  } = input

  const fullTrigger = `${card.title} ${card.trigger}`
  const tips: string[] = []

  // 1. Анализ триггера по психологическим паттернам КПТ
  const isNightOrFatigue =
    matchesAny(fullTrigger, lexicon.keywords.fatigue) || nowHour >= 22 || nowHour < 6
  const isGamblingOrUrge = matchesAny(fullTrigger, lexicon.keywords.gambling)
  const isBoredomOrVoid = matchesAny(fullTrigger, lexicon.keywords.boredom)
  const isStressOrOverwhelm = matchesAny(fullTrigger, lexicon.keywords.stress)

  if (isNightOrFatigue) {
    tips.push(lexicon.nightOrFatigue)
  } else if (isGamblingOrUrge) {
    tips.push(lexicon.gamblingOrUrge)
  } else if (isBoredomOrVoid) {
    tips.push(lexicon.boredomOrVoid)
  } else if (isStressOrOverwhelm) {
    tips.push(lexicon.stressOrOverwhelm)
  } else {
    tips.push(lexicon.defaultTip)
  }

  // 2. Персонализация на основе заметок памяти ИИ
  const relevantNote = notes.find((n) => {
    if (isGamblingOrUrge && matchesAny(n.text, lexicon.keywords.noteGambling)) return true
    if (isNightOrFatigue && matchesAny(n.text, lexicon.keywords.noteFatigue)) return true
    if (isStressOrOverwhelm && matchesAny(n.text, lexicon.keywords.noteStress)) return true
    return n.category === 'methods' || n.category === 'preferences'
  })

  // Подсчёт выполненных привычек и задач в движке (не в компоненте)
  const habitsDone =
    input.todayHabitsDone !== undefined
      ? input.todayHabitsDone
      : checkins.filter((c) => c.date === todayStr).length

  const tasksDone =
    input.todayTasksDone !== undefined
      ? input.todayTasksDone
      : tasks.filter((t) => t.status === 'done' && Boolean(t.completedAt && t.completedAt.startsWith(todayStr))).length

  if (relevantNote) {
    tips.push(lexicon.fromNotes(relevantNote.text))
  } else if (habitsDone > 0) {
    tips.push(lexicon.habitsDone(habitsDone))
  } else if (tasksDone > 0) {
    tips.push(lexicon.tasksDone(tasksDone))
  } else {
    tips.push(lexicon.discussPrompt)
  }

  return { tips }
}
