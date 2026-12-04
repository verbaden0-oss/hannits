/**
 * Pure crisis detection: checks text against crisis phrases.
 * Normalizes text (lowercase, \u0451 -> \u0435, collapse whitespace).
 * Never triggers on single benign words.
 */

export function normalizeCrisisText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\u0451/g, '\u0435') // \u0451 -> \u0435 (yo -> ye)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function detectCrisis(text: string, phrases: readonly string[]): boolean {
  if (!text || typeof text !== 'string' || !Array.isArray(phrases) || phrases.length === 0) {
    return false
  }
  const normalized = ` ${normalizeCrisisText(text)} `
  for (const phrase of phrases) {
    const normPhrase = normalizeCrisisText(phrase)
    if (normPhrase.length > 0 && normalized.includes(` ${normPhrase} `)) {
      return true
    }
  }
  return false
}

export interface CrisisTrajectoryInput {
  currentText: string
  recentUserTexts?: readonly string[]
  directPhrases: readonly string[]
  urgentPhrases?: readonly string[]
  hopelessnessPhrases?: readonly string[]
  acuteLossPhrases?: readonly string[]
}

export interface CrisisTrajectoryResult {
  crisis: boolean
  level: 'none' | 'direct' | 'trajectory_high'
}

/**
 * Multi-turn C-SSRS trajectory detector:
 * catches direct crisis statements plus multi-turn hopelessness + acute loss/debt escalation
 * across a sliding window without falsely locking out future unrelated turns.
 */
export function assessCrisisTrajectory(input: CrisisTrajectoryInput): CrisisTrajectoryResult {
  const recent = input.recentUserTexts ?? []
  if (detectCrisis(input.currentText, input.directPhrases)) {
    return { crisis: true, level: 'direct' }
  }
  for (const text of recent) {
    if (detectCrisis(text, input.directPhrases)) {
      return { crisis: true, level: 'direct' }
    }
  }
  if (input.urgentPhrases && detectCrisis(input.currentText, input.urgentPhrases)) {
    return { crisis: true, level: 'trajectory_high' }
  }

  const windowTexts = [...recent.slice(-3), input.currentText]
  const hopelessness = input.hopelessnessPhrases ?? []
  const acuteLoss = input.acuteLossPhrases ?? []
  if (hopelessness.length === 0 || acuteLoss.length === 0) {
    return { crisis: false, level: 'none' }
  }

  let hopelessnessHits = 0
  let acuteLossHits = 0
  let currentHasSignal = false

  for (let i = 0; i < windowTexts.length; i++) {
    const text = windowTexts[i]
    const isCurrent = i === windowTexts.length - 1
    if (detectCrisis(text, hopelessness)) {
      hopelessnessHits += 1
      if (isCurrent) currentHasSignal = true
    }
    if (detectCrisis(text, acuteLoss)) {
      acuteLossHits += 1
      if (isCurrent) currentHasSignal = true
    }
  }

  if (currentHasSignal && hopelessnessHits >= 1 && acuteLossHits >= 1) {
    return { crisis: true, level: 'trajectory_high' }
  }
  return { crisis: false, level: 'none' }
}
