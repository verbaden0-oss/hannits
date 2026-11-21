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
