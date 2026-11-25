/**
 * Чистый движок «Логика · Основы и практика»:
 * 1. Теория логики (8 фундаментальных принципов в 3 разделах: Законы логики, Формы вывода, Проверка истины).
 * 2. Схемы вывода (4 пары: строгая валидная форма против формальной ошибки-двойника).
 * 3. Тренажёр дедукции и силлогизмов (6 задач на строгий логический вывод из посылок).
 * 4. Двухшаговый практикум «Анатомия софизма» (распознать логическую уловку + выбрать точный контрвопрос).
 * 5. Тренажёр «Логический скальпель» (разделение проверяемого факта, гипотезы и оценочного домысла).
 *
 * Никаких импортов из React, DOM, Dexie или state; без Date.now(), Math.random() и текстов вне ru.
 */

export const LOGIC_CONCEPTS = [
  'identity',
  'nonContradiction',
  'excludedMiddle',
  'sufficientReason',
  'deductionVsInduction',
  'conditions',
  'falsifiability',
  'causalityVsCorrelation',
] as const

export type LogicConceptId = (typeof LOGIC_CONCEPTS)[number]

export type LogicConceptCategory = 'laws' | 'inference' | 'verification'

export const LOGIC_CONCEPT_CATEGORIES: Record<LogicConceptCategory, readonly LogicConceptId[]> = {
  laws: ['identity', 'nonContradiction', 'excludedMiddle', 'sufficientReason'],
  inference: ['deductionVsInduction', 'conditions'],
  verification: ['falsifiability', 'causalityVsCorrelation'],
}

export function isLogicConceptId(value: unknown): value is LogicConceptId {
  return typeof value === 'string' && (LOGIC_CONCEPTS as readonly string[]).includes(value)
}

/** Добавляет изученный принцип без дубликатов (чистая функция). */
export function markConceptStudied(
  studied: readonly LogicConceptId[],
  id: LogicConceptId,
): LogicConceptId[] {
  return studied.includes(id) ? [...studied] : [...studied, id]
}

/** Доля изученных разделов теории от 0 до 1. */
export function conceptStudyProgress(
  studied: readonly LogicConceptId[],
  total: number = LOGIC_CONCEPTS.length,
): number {
  if (total <= 0) return 0
  const unique = new Set(studied.filter(isLogicConceptId)).size
  return Math.min(1, Math.max(0, unique / total))
}

export const LOGIC_SCHEMAS = [
  'modusPonens',
  'modusTollens',
  'disjunctive',
  'contrapositive',
] as const

export type LogicSchemaId = (typeof LOGIC_SCHEMAS)[number]

export function isLogicSchemaId(value: unknown): value is LogicSchemaId {
  return typeof value === 'string' && (LOGIC_SCHEMAS as readonly string[]).includes(value)
}

export const LOGIC_DEDUCTION_CASES = [
  'modusTollensChain',
  'quantifierSome',
  'sufficientNotNecessary',
  'disjunctiveElimination',
  'contrapositiveRule',
  'independentEvents',
] as const

export type LogicDeductionCaseId = (typeof LOGIC_DEDUCTION_CASES)[number]

export interface DeductionEvaluation {
  answered: boolean
  correct: boolean
}

export function evaluateDeductionCase(params: {
  expectedIndex: number
  pickedIndex: number | null
}): DeductionEvaluation {
  if (params.pickedIndex === null) {
    return { answered: false, correct: false }
  }
  return {
    answered: true,
    correct: params.pickedIndex === params.expectedIndex,
  }
}

export const LOGIC_FALLACY_TYPES = [
  'strawMan',
  'falseDilemma',
  'postHoc',
  'survivorship',
  'sunkCost',
  'circular',
] as const

export type LogicFallacyTypeId = (typeof LOGIC_FALLACY_TYPES)[number]

export function isLogicFallacyTypeId(value: unknown): value is LogicFallacyTypeId {
  return typeof value === 'string' && (LOGIC_FALLACY_TYPES as readonly string[]).includes(value)
}

export const LOGIC_FALLACY_DRILLS = [
  'allOrNothingPlan',
  'luckyRitual',
  'dropoutBillionaire',
  'alreadyInvested',
  'twistedCritique',
  'selfSealingClaim',
] as const

export type LogicFallacyDrillId = (typeof LOGIC_FALLACY_DRILLS)[number]

export interface FallacyDrillEvaluation {
  fallacyCorrect: boolean
  counterCorrect: boolean
  fullySolved: boolean
}

export function evaluateFallacyDrill(params: {
  expectedFallacy: LogicFallacyTypeId
  pickedFallacy: LogicFallacyTypeId | null
  expectedCounterIndex: number
  pickedCounterIndex: number | null
}): FallacyDrillEvaluation {
  const fallacyCorrect =
    params.pickedFallacy !== null &&
    isLogicFallacyTypeId(params.pickedFallacy) &&
    params.pickedFallacy === params.expectedFallacy
  const counterCorrect =
    params.pickedCounterIndex !== null && params.pickedCounterIndex === params.expectedCounterIndex
  return {
    fallacyCorrect,
    counterCorrect,
    fullySolved: fallacyCorrect && counterCorrect,
  }
}

export const LOGIC_STATEMENT_KINDS = ['fact', 'hypothesis', 'opinion'] as const
export type LogicStatementKind = (typeof LOGIC_STATEMENT_KINDS)[number]

export const LOGIC_RAZOR_ITEMS = [
  'missedMessage',
  'sleepAndFocus',
  'projectFailureLabel',
  'heartRateReading',
  'marketPrediction',
  'characterVerdict',
] as const

export type LogicRazorItemId = (typeof LOGIC_RAZOR_ITEMS)[number]

export interface RazorEvaluation {
  answered: boolean
  correct: boolean
}

export function evaluateRazorItem(params: {
  expectedKind: LogicStatementKind
  pickedKind: LogicStatementKind | null
}): RazorEvaluation {
  if (params.pickedKind === null) {
    return { answered: false, correct: false }
  }
  return {
    answered: true,
    correct: params.pickedKind === params.expectedKind,
  }
}

/** Универсальное добавление id решённой задачи без дубликатов. */
export function appendUniqueSolved<T extends string>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? [...list] : [...list, item]
}
