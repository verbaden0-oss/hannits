import { isDistortionId, type DistortionId } from './coach/distortions'
import { isMungerTendencyId, type MungerTendencyId } from './coach/munger-tendencies'

export interface MungerQuizQuestion {
  id: string
  prompt: string
  correctId: MungerTendencyId
  options: readonly MungerTendencyId[]
  explanation: string
}

export interface GeneratedMungerExample {
  scenario: string
  reflectionPrompt: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function boundedText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text.length >= min && text.length <= max ? text : null
}

/** Keep model output small and plain; invalid output falls back to curated local examples. */
export function parseGeneratedMungerExample(value: unknown): GeneratedMungerExample | null {
  if (!isRecord(value)) return null
  const scenario = boundedText(value.scenario, 20, 220)
  const reflectionPrompt = boundedText(value.reflectionPrompt, 10, 160)
  if (!scenario || !reflectionPrompt) return null
  return { scenario, reflectionPrompt }
}

export function isMungerQuizQuestion(value: unknown): value is MungerQuizQuestion {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.trim().length === 0) return false
  if (typeof value.prompt !== 'string' || value.prompt.trim().length < 10) return false
  if (typeof value.explanation !== 'string' || value.explanation.trim().length < 10) return false
  if (!isMungerTendencyId(value.correctId) || !Array.isArray(value.options) || value.options.length !== 3) return false
  return value.options.every(isMungerTendencyId)
    && new Set(value.options).size === value.options.length
    && value.options.includes(value.correctId)
}

export function filterMungerQuizQuestions(candidates: readonly unknown[]): MungerQuizQuestion[] {
  return candidates.filter(isMungerQuizQuestion)
}

/** Select a stable, wraparound round without random ordering or hidden time dependencies. */
export function mungerQuizRound(
  questions: readonly MungerQuizQuestion[],
  startIndex: number,
  count = 5,
): MungerQuizQuestion[] {
  if (questions.length === 0 || !Number.isInteger(count) || count <= 0) return []
  const start = ((Math.trunc(startIndex) % questions.length) + questions.length) % questions.length
  const length = Math.min(count, questions.length)
  return Array.from({ length }, (_, index) => questions[(start + index) % questions.length])
}

/**
 * Расширенные упражнения КПТ-рефрейминга («Ловушка и Антидот»):
 * Шаг 1 — определить когнитивное искажение из 15 ловушек КПТ;
 * Шаг 2 — выбрать реалистичный взвешенный ответ (без токсичного позитива и без самобичевания).
 */
export const CBT_REFRAME_EXERCISES = [
  'missedHabitDay',
  'eveningUrgeChase',
  'workMistakeCatastrophe',
  'anxietyAsProof',
  'nearMissIllusion',
  'harshShouldRigid',
] as const

export type CbtReframeExerciseId = (typeof CBT_REFRAME_EXERCISES)[number]

export function isCbtReframeExerciseId(value: unknown): value is CbtReframeExerciseId {
  return typeof value === 'string' && (CBT_REFRAME_EXERCISES as readonly string[]).includes(value)
}

export interface CbtReframeEvaluation {
  distortionCorrect: boolean
  reframeCorrect: boolean
  completedBoth: boolean
}

export function evaluateCbtReframeExercise(params: {
  expectedDistortion: DistortionId
  pickedDistortion: DistortionId | null
  expectedReframeIndex: number
  pickedReframeIndex: number | null
}): CbtReframeEvaluation {
  const distortionCorrect =
    params.pickedDistortion !== null &&
    isDistortionId(params.pickedDistortion) &&
    params.pickedDistortion === params.expectedDistortion
  const reframeCorrect =
    params.pickedReframeIndex !== null &&
    params.pickedReframeIndex === params.expectedReframeIndex
  return {
    distortionCorrect,
    reframeCorrect,
    completedBoth: params.pickedDistortion !== null && params.pickedReframeIndex !== null,
  }
}

/**
 * Упражнение «Эффект Лоллапалузы · Разбор связки»:
 * В каждом сложном сценарии одновременно действуют 3 психологические тенденции из 5 предложенных.
 */
export const LOLLAPALOOZA_CASES = [
  'impulseRecoverySlip',
  'perfectionistFreeze',
  'crowdFomoTrap',
  'authorityFatigue',
] as const

export type LollapaloozaCaseId = (typeof LOLLAPALOOZA_CASES)[number]

export function toggleLollapaloozaTendency(
  picked: readonly MungerTendencyId[],
  id: MungerTendencyId,
): MungerTendencyId[] {
  return picked.includes(id)
    ? picked.filter((item) => item !== id)
    : [...picked, id]
}

export interface LollapaloozaEvaluation {
  foundCount: number
  totalRequired: number
  falsePositives: number
  solved: boolean
}

export function evaluateLollapaloozaCase(
  activeDrivers: readonly MungerTendencyId[],
  picked: readonly MungerTendencyId[],
): LollapaloozaEvaluation {
  const activeSet = new Set(activeDrivers)
  let foundCount = 0
  let falsePositives = 0
  for (const id of picked) {
    if (activeSet.has(id)) foundCount += 1
    else falsePositives += 1
  }
  return {
    foundCount,
    totalRequired: activeDrivers.length,
    falsePositives,
    solved: foundCount === activeDrivers.length && falsePositives === 0 && activeDrivers.length > 0,
  }
}
