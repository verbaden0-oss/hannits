/**
 * server/coach/scrub.js — вырезание персональных данных (ПДн) из текста мыслей.
 * Заменяет на «[скрыто]»: email, международные телефоны, 13–19 цифр подряд (карты), ссылки и @handles.
 */

const RE_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
const RE_PHONE = /(?<![\p{L}\p{N}])\+?\d(?:[\s().-]*\d){8,14}(?![\p{L}\p{N}])/gu
const RE_CARD_OR_LONG_DIGITS = /\b\d(?:[\s-]*\d){12,18}\b/g
const RE_URL_HTTP = /\bhttps?:\/\/[^\s]+/gi
const RE_URL_WWW = /\bwww\.[^\s]+/gi
const RE_HANDLE = /(?<=^|\s)@[A-Za-z0-9_]{3,32}\b/g

export function scrub(text) {
  if (typeof text !== 'string' || !text) return ''
  return text
    .replace(RE_URL_HTTP, '[скрыто]')
    .replace(RE_URL_WWW, '[скрыто]')
    .replace(RE_EMAIL, '[скрыто]')
    .replace(RE_PHONE, '[скрыто]')
    .replace(RE_CARD_OR_LONG_DIGITS, '[скрыто]')
    .replace(RE_HANDLE, '[скрыто]')
}

/** Recursively scrub user-authored text before sending structured context to the model. */
export function scrubValue(value) {
  if (typeof value === 'string') return scrub(value)
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, scrubValue(child)]))
  }
  return value
}
