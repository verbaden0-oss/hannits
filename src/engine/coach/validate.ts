/**
 * Pure validation engine for generated coach texts.
 * Checks length, sentence count, allowed numbers, banned words,
 * Cyrillic ratio, CJK absence, and markdown/link prohibitions.
 * Code complies with text-outside-ru via unicode escape ranges.
 */

export interface CoachValidationRules {
  allowedNumbers: ReadonlySet<number>
  bannedWords: readonly string[]
  maxChars: number
  maxSentences: number
  minCyrillicRatio?: number
}

export type ValidationResult =
  | { ok: true }
  | { ok: false; reason: string }

export function normalizeValidationText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\u0451/g, '\u0435') // \u0451 -> \u0435 (yo -> ye)
}

const CJK_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/
const MARKDOWN_OR_LINK_REGEX = /[*#_`]|(?:https?:\/\/)|(?:\bwww\.)|(?:\.(?:com|ru|org|net|io|me|ai)\b)/i
const CYRILLIC_CHAR_REGEX = /[\u0400-\u04FF\u0500-\u052F]/
const LETTER_CHAR_REGEX = /\p{L}/u

export function countSentences(text: string): number {
  const parts = text.split(/[.!?\n\u2026]+/g).map((s) => s.trim()).filter((s) => s.length > 0)
  return parts.length
}

export function validateCoachText(text: string, rules: CoachValidationRules): ValidationResult {
  if (typeof text !== 'string') {
    return { ok: false, reason: 'not-a-string' }
  }

  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return { ok: false, reason: 'empty-text' }
  }

  // 1. Max chars
  if (trimmed.length > rules.maxChars) {
    return { ok: false, reason: 'max-chars-exceeded' }
  }

  // 2. Max sentences
  const sentenceCount = countSentences(trimmed)
  if (sentenceCount > rules.maxSentences) {
    return { ok: false, reason: 'max-sentences-exceeded' }
  }

  // 3. Prohibited markdown and links
  if (MARKDOWN_OR_LINK_REGEX.test(trimmed)) {
    return { ok: false, reason: 'markdown-or-link' }
  }

  // 4. Prohibited CJK glyphs
  if (CJK_REGEX.test(trimmed)) {
    return { ok: false, reason: 'cjk-detected' }
  }

  // 5. Cyrillic letter ratio
  let totalLetters = 0
  let cyrillicLetters = 0
  for (const ch of trimmed) {
    if (LETTER_CHAR_REGEX.test(ch)) {
      totalLetters++
      if (CYRILLIC_CHAR_REGEX.test(ch)) {
        cyrillicLetters++
      }
    }
  }

  const minRatio = rules.minCyrillicRatio ?? 0.8
  if (totalLetters > 0 && cyrillicLetters / totalLetters < minRatio) {
    return { ok: false, reason: 'insufficient-cyrillic' }
  }

  // 6. Number verification: every integer in text must be allowed
  const numberMatches = trimmed.match(/\b\d+\b/g)
  if (numberMatches) {
    for (const match of numberMatches) {
      const num = parseInt(match, 10)
      if (!rules.allowedNumbers.has(num)) {
        return { ok: false, reason: `unauthorized-number: ${num}` }
      }
    }
  }

  // 7. Banned words and phrases
  const normalized = normalizeValidationText(trimmed)
  for (const banned of rules.bannedWords) {
    const normBanned = normalizeValidationText(banned.trim())
    if (normBanned.length > 0 && normalized.includes(normBanned)) {
      return { ok: false, reason: `banned-word: ${banned}` }
    }
  }

  return { ok: true }
}

export interface TherapistValidationRules {
  bannedPhrases: readonly string[]
  maxChars?: number
  maxSentences?: number
  minCyrillicRatio?: number
}

/**
 * Validator for live CBT therapist replies:
 * permits multi-paragraph prose and clinical numbers (60s, 90s, 24h, 100%)
 * while blocking URLs, CJK glitches, gambling encouragement, sycophancy, and AI-dependency claims.
 */
export function validateTherapistReply(text: string, rules: TherapistValidationRules): ValidationResult {
  if (typeof text !== 'string') {
    return { ok: false, reason: 'not-a-string' }
  }
  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return { ok: false, reason: 'empty-text' }
  }
  if (trimmed.length > (rules.maxChars ?? 2400)) {
    return { ok: false, reason: 'max-chars-exceeded' }
  }
  if (countSentences(trimmed) > (rules.maxSentences ?? 28)) {
    return { ok: false, reason: 'max-sentences-exceeded' }
  }
  if (MARKDOWN_OR_LINK_REGEX.test(trimmed)) {
    return { ok: false, reason: 'markdown-or-link' }
  }
  if (CJK_REGEX.test(trimmed)) {
    return { ok: false, reason: 'cjk-detected' }
  }

  let totalLetters = 0
  let cyrillicLetters = 0
  for (const ch of trimmed) {
    if (LETTER_CHAR_REGEX.test(ch)) {
      totalLetters++
      if (CYRILLIC_CHAR_REGEX.test(ch)) cyrillicLetters++
    }
  }
  const minRatio = rules.minCyrillicRatio ?? 0.72
  if (totalLetters > 0 && cyrillicLetters / totalLetters < minRatio) {
    return { ok: false, reason: 'insufficient-cyrillic' }
  }

  const normalized = normalizeValidationText(trimmed)
  for (const banned of rules.bannedPhrases) {
    const normBanned = normalizeValidationText(banned.trim())
    if (normBanned.length > 0 && normalized.includes(normBanned)) {
      return { ok: false, reason: `banned-phrase: ${banned}` }
    }
  }
  return { ok: true }
}
