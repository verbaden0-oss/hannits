/** Shared formatting and pluralization helpers for Russian UI copy. */
export const plural = (n: number, one: string, few: string, many: string): string => {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]

/** «2026-11-16» → «16 ноября» (год — только если не текущий). */
export function formatDate(date: string, currentYear?: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const base = `${d} ${MONTHS_GENITIVE[m - 1]}`
  return currentYear !== undefined && y !== currentYear ? `${base} ${y}` : base
}

/** Число с запятой: 7.25 → «7,3». */
export function formatDecimal(value: number, digits = 1): string {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
