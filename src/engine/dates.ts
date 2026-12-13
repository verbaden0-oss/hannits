/** Даты — строка локальной даты YYYY-MM-DD (PLAN §4). Только здесь читается текущее время. */

import type { Weekday } from '../db/types'

export type { Weekday } from '../db/types'

export type DateString = string

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidDate(value: string): value is DateString {
  if (!DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

function toParts(date: DateString): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

function fromParts(y: number, m: number, d: number): DateString {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Единственное место, где движок может узнать «сегодня». */
export function today(): DateString {
  const d = new Date()
  return fromParts(d.getFullYear(), d.getMonth() + 1, d.getDate())
}

/** Текущий час 0–23 — для приветствия по времени суток. */
export function currentHour(): number {
  return new Date().getHours()
}

/** Текущее время «HH:MM» — для напоминаний. */
export function currentTime(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Сдвиг на N дней (отрицательный — назад). */
export function addDays(date: DateString, delta: number): DateString {
  const [y, m, d] = toParts(date)
  const next = new Date(y, m - 1, d + delta)
  return fromParts(next.getFullYear(), next.getMonth() + 1, next.getDate())
}

/** Разница в днях b − a. Без влияния DST: считаем через UTC-компоненты. */
export function diffDays(a: DateString, b: DateString): number {
  const [ay, am, ad] = toParts(a)
  const [by, bm, bd] = toParts(b)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/** Местные дата и время как момент; plusDays сдвигает день. null — дата записана неверно. */
export function localDateTime(date: DateString, hour: number, minute: number, plusDays = 0): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!day) return null
  return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]) + plusDays, hour, minute, 0, 0)
}

/** День недели: 1 = пн … 7 = вс. */
export function weekday(date: DateString): Weekday {
  const [y, m, d] = toParts(date)
  const js = new Date(y, m - 1, d).getDay() // 0 = вс
  return (js === 0 ? 7 : js) as Weekday
}

/** Понедельник недели, в которую входит дата. */
export function startOfWeek(date: DateString): DateString {
  const wd = weekday(date)
  return addDays(date, -(wd - 1))
}

/** Ключ календарной недели (дата её понедельника) — для лимита заморозок. */
export function weekKey(date: DateString): DateString {
  return startOfWeek(date)
}

export function compare(a: DateString, b: DateString): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** ISO-неделя в формате «YYYY-Www» (например, «2026-W47»). */
export function formatIsoWeek(date: DateString): string {
  const [y, m, d] = toParts(date)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const dayNum = dt.getUTCDay() || 7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((dt.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

/** Все даты от a до b включительно. Пусто, если a > b. */
export function eachDay(a: DateString, b: DateString): DateString[] {
  const result: DateString[] = []
  const [y, m, d] = toParts(a)
  // Счёт по UTC: сутки всегда 24 часа, переход на летнее время не сдвигает даты.
  const cursor = new Date(Date.UTC(y, m - 1, d))
  for (let date = a; compare(date, b) <= 0; date = fromParts(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate())) {
    result.push(date)
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return result
}

/** Переводит ISO-метку времени в локальную дату YYYY-MM-DD (или null, если строка невалидна). */
export function isoToLocalDate(iso: string | null | undefined): DateString | null {
  if (!iso) return null
  if (isValidDate(iso)) return iso
  const parsed = new Date(iso)
  if (!Number.isFinite(parsed.getTime())) return null
  return fromParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate())
}
