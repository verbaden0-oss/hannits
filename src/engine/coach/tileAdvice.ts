/**
 * Чистый движок генерации контекстных советов Наставника для плиток привычек и задач (#136).
 * 0 React, 0 DOM, чистые детерминированные функции. Тексты передаются через lexicon из ru.ts.
 */

export interface HabitAdviceInput {
  habit: {
    title: string
    mini?: string | null
    time?: string | null
    anchor?: string | null
    fallback?: string | null
  }
  streak?: number
  done?: boolean
  lexicon: {
    coachTitle: string
    miniTip: (mini: string) => string
    anchorTip: (anchor: string) => string
    timeTip: (time: string) => string
    streakTip: (streak: number) => string
    fallbackTip: (fallback: string) => string
    antiProcrastination: string
    discuss: string
    discussPrompt: (title: string) => string
  }
}

export interface TaskAdviceInput {
  task: {
    title: string
    time?: string | null
    durationMin?: number | null
  }
  overdue?: boolean
  lexicon: {
    coachTitle: string
    overdueTip: string
    longTaskTip: (min: number) => string
    timeTip: (time: string) => string
    defaultTip: string
    discussPrompt: (title: string) => string
  }
}

export interface TileAdviceResult {
  title: string
  fullText?: string
  advice: string
  discussPrompt: string
}

export type TileAdviceKind = 'habit' | 'task' | 'skill' | 'coping'

export interface TileAdviceTarget {
  id: string
  kind: TileAdviceKind
  title: string
  details?: Readonly<Record<string, string | number | boolean | null | undefined>>
}

export interface TileAdvicePromptLexicon {
  kind: Record<TileAdviceKind, string>
  header: (kind: string) => string
  instruction: string
}

function clipped(value: string, max: number): string {
  const clean = value.trim().replace(/\s+/g, ' ')
  return clean.length > max ? clean.slice(0, max) : clean
}

/** Короткий prompt для одного явного запроса на плитке; максимум 400 символов на сервере. */
export function buildTileAdvicePrompt(target: TileAdviceTarget, lexicon: TileAdvicePromptLexicon): string {
  const header = lexicon.header(lexicon.kind[target.kind])
  const instruction = lexicon.instruction

  const entries = Object.entries(target.details ?? {})
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== null && entry[1] !== undefined && entry[1] !== '')
    .slice(0, 4)
    .map(([key, value]) => [clipped(key, 16), typeof value === 'string' ? clipped(value, 30) : value] as const)

  const makePayload = (title: string, detailEntries: readonly (readonly [string, string | number | boolean])[]) =>
    JSON.stringify({ title: clipped(title, 72), details: Object.fromEntries(detailEntries) })

  const fullPayload = makePayload(target.title, entries)
  if (header.length + fullPayload.length + instruction.length <= 400) return `${header}${fullPayload}${instruction}`

  const compactPayload = makePayload(
    target.title,
    entries.slice(0, 2).map(([key, value]) => [key, typeof value === 'string' ? clipped(value, 16) : value] as const),
  )
  if (header.length + compactPayload.length + instruction.length <= 400) return `${header}${compactPayload}${instruction}`

  const minimalPayload = makePayload(target.title, [])
  return `${header}${minimalPayload}${instruction}`.slice(0, 400)
}

export function generateHabitTileAdvice(input: HabitAdviceInput): TileAdviceResult {
  const { habit, streak = 0, lexicon } = input

  let advice = lexicon.antiProcrastination
  if (habit.mini && habit.mini.trim().length > 0) {
    advice = lexicon.miniTip(habit.mini.trim())
  } else if (habit.anchor && habit.anchor.trim().length > 0) {
    advice = lexicon.anchorTip(habit.anchor.trim())
  } else if (habit.time && habit.time.trim().length > 0) {
    advice = lexicon.timeTip(habit.time.trim())
  } else if (streak >= 3) {
    advice = lexicon.streakTip(streak)
  } else if (habit.fallback && habit.fallback.trim().length > 0) {
    advice = lexicon.fallbackTip(habit.fallback.trim())
  }

  return {
    title: lexicon.coachTitle,
    fullText: habit.title,
    advice,
    discussPrompt: lexicon.discussPrompt(habit.title),
  }
}

export function generateTaskTileAdvice(input: TaskAdviceInput): TileAdviceResult {
  const { task, overdue = false, lexicon } = input

  let advice = lexicon.defaultTip
  if (overdue) {
    advice = lexicon.overdueTip
  } else if (task.durationMin && task.durationMin > 25) {
    advice = lexicon.longTaskTip(task.durationMin)
  } else if (task.time && task.time.trim().length > 0) {
    advice = lexicon.timeTip(task.time.trim())
  }

  return {
    title: lexicon.coachTitle,
    fullText: task.title,
    advice,
    discussPrompt: lexicon.discussPrompt(task.title),
  }
}
