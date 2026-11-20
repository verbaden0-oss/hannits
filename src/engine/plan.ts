/** План прогрессии навыка (PLAN §5). */

import { addDays, startOfWeek, type DateString } from './dates'
import type { PlanStage, SkillKind, StageKey } from '../db/types'

export type { PlanStage, SkillKind, StageKey } from '../db/types'

/** Пять этапов по порядку. Названия для показа — `ru.stages[key]`. */
export const STAGE_KEYS = ['intro', 'basics', 'practice', 'confidence', 'mastery'] as const satisfies readonly StageKey[]

export type UserLevel = 1 | 2 | 3 | 4 | 5

export interface Plan {
  /** Индекс стартового этапа в STAGE_KEYS (уровень пользователя − 1). */
  startStage: number
  stages: PlanStage[]
}

export interface PlanInput {
  level: UserLevel
  kind: SkillKind
  baseMinutes: number
  daysPerWeek: number
  /** Только для навыков: 2–4, по умолчанию 3. У хобби игнорируется. */
  stageWeeks?: number
}

function clampWeeks(kind: SkillKind, weeks: number): number {
  if (kind === 'hobby') return 3
  return Math.min(4, Math.max(2, weeks))
}

/** Длина сессии: 50% от выбранной на старте, +25% за каждый следующий этап, не больше 125%. Округление до 5, минимум 5. */
export function sessionMinutes(baseMinutes: number, stageIndex: number, startStage: number): number {
  const ratio = Math.min(1.25, 0.5 + 0.25 * (stageIndex - startStage))
  return Math.max(5, Math.round((baseMinutes * ratio) / 5) * 5)
}

/** Сборка плана: начинается с этапа, равного уровню пользователя (PLAN §5). */
export function buildPlan(input: PlanInput): Plan {
  const startStage = input.level - 1
  const weeks = clampWeeks(input.kind, input.stageWeeks ?? 3)
  const stages = STAGE_KEYS.slice(startStage).map((key, i) => ({
    key,
    weeks,
    minutes: sessionMinutes(input.baseMinutes, startStage + i, startStage),
    targetSessions: input.daysPerWeek * weeks,
  }))
  return { startStage, stages }
}

/**
 * Пересчёт плана после правки навыка (дни, длина сессии, длина этапа):
 * пройденные этапы не трогаем — это история; текущий и следующие собираются заново по тем же правилам.
 */
export function replanFrom(stages: readonly PlanStage[], currentStage: number, input: PlanInput): PlanStage[] {
  const fresh = buildPlan(input).stages
  return stages.map((stage, i) => (i < currentStage ? stage : (fresh[i] ?? stage)))
}

/** Общая длина плана в неделях. */
export function planWeeks(stages: readonly PlanStage[]): number {
  return stages.reduce((sum, s) => sum + s.weeks, 0)
}

/**
 * Переход на следующий этап: навык — ≥80% сессий и средняя самооценка ≥ 7;
 * хобби — без порогов (переход по истечении срока).
 */
export function shouldAdvanceStage(
  kind: SkillKind,
  doneSessions: number,
  targetSessions: number,
  avgRating: number,
): boolean {
  if (kind === 'hobby') return true
  if (targetSessions <= 0) return false
  return doneSessions / targetSessions >= 0.8 && avgRating >= 7
}

/** Две календарные недели подряд с выполнением < 50% — предложение замедлиться. */
export function shouldSlowDown(lastWeeksCompletion: readonly number[]): boolean {
  if (lastWeeksCompletion.length < 2) return false
  const lastTwo = lastWeeksCompletion.slice(-2)
  return lastTwo.every((ratio) => ratio < 0.5)
}

/**
 * Выполнение по последним полным календарным неделям (пн–вс), в хронологическом порядке.
 * Учитываются только недели, целиком начавшиеся не раньше `from` (начало этапа или последний
 * ответ на предложение замедлиться): дни до создания навыка не считаются провалом.
 */
export function weeklyCompletion(
  sessionDates: readonly DateString[],
  daysPerWeek: number,
  from: DateString,
  today: DateString,
  weeks = 2,
): number[] {
  if (daysPerWeek <= 0) return []
  const monday = startOfWeek(today)
  const ratios: number[] = []
  for (let i = weeks; i >= 1; i--) {
    const weekStart = addDays(monday, -7 * i)
    if (weekStart < from) continue
    const weekEnd = addDays(weekStart, 7)
    const done = sessionDates.filter((d) => d >= weekStart && d < weekEnd).length
    ratios.push(done / daysPerWeek)
  }
  return ratios
}

/** Средняя самооценка; 0, если оценок нет. */
export function averageRating(ratings: readonly number[]): number {
  return ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0
}

/** Варианты замедления при перегрузке. */
export const SLOW_DOWN_OPTIONS = ['extend', 'shorten'] as const
export type SlowDownOption = (typeof SLOW_DOWN_OPTIONS)[number]
