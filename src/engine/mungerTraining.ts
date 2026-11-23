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
