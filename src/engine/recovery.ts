/** Восстановление: «чистый путь», сэкономленные деньги и описательная статистика тяги. Чистые функции. */

import type { HaltKey, RecoveryPlan, UrgeEntry } from '../db/types'
import { diffDays, weekday, type DateString } from './dates'

/** Последняя дата срыва (или null). */
export function lastRelapse(plan: RecoveryPlan): DateString | null {
  let last: DateString | null = null
  for (const date of plan.relapses) {
    if (last === null || date > last) last = date
  }
  return last
}

/** С какого дня считается текущий чистый период: последний срыв или начало пути. */
export function cleanStart(plan: RecoveryPlan): DateString | null {
  return lastRelapse(plan) ?? plan.startedAt
}

/** Дней с последнего срыва (0 — сегодня был срыв или путь не начат). */
export function sobrietyDays(plan: RecoveryPlan, today: DateString): number {
  const start = cleanStart(plan)
  if (start === null) return 0
  return Math.max(0, diffDays(start, today))
}

/** Лучший чистый период между срывами. */
export function bestCleanPeriod(plan: RecoveryPlan, today: DateString): number {
  if (plan.startedAt === null) return 0
  const starts = [...plan.relapses].filter((d) => d >= (plan.startedAt ?? '')).sort()
  const points = [plan.startedAt, ...starts, today]
  let best = 0
  for (let i = 1; i < points.length; i++) {
    best = Math.max(best, diffDays(points[i - 1], points[i]))
  }
  return Math.max(0, best)
}

/** Сэкономленная сумма: только если пользователь сам ввёл средний расход. */
export function savedMoney(days: number, dailySpend: number | null): number | null {
  if (dailySpend === null || !Number.isFinite(dailySpend) || dailySpend <= 0) return null
  return Math.round(days * dailySpend)
}

export interface UrgeCount {
  key: string
  count: number
}

export interface UrgePatterns {
  total: number
  /** Средняя сила тяги, округлённая до 0,1. */
  average: number
  /** Сколько раз сила была 7 и выше. */
  high: number
  byWeekday: UrgeCount[]
  byEmotion: UrgeCount[]
  byHour: UrgeCount[]
}

function countBy(values: readonly string[]): UrgeCount[] {
  const map = new Map<string, number>()
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1)
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

/** Описательная статистика журнала: без прогнозов и клинических выводов. */
export function urgePatterns(entries: readonly UrgeEntry[]): UrgePatterns {
  const total = entries.length
  const average = total > 0 ? Math.round((entries.reduce((sum, e) => sum + e.intensity, 0) / total) * 10) / 10 : 0
  const high = entries.filter((e) => e.intensity >= 7).length
  const weekdays = entries.map((e) => `${weekday(e.date)}`)
  const emotions = entries.map((e) => e.emotion?.trim()).filter((e): e is string => Boolean(e))
  const hours = entries
    .map((e) => e.hour)
    .filter((h): h is number => h !== undefined && Number.isInteger(h) && h >= 0 && h <= 23)
    .map((h) => String(h))
  return { total, average, high, byWeekday: countBy(weekdays), byEmotion: countBy(emotions), byHour: countBy(hours) }
}

/** Выбранные HALT-причины без повторов, в порядке голод → злость → одиночество → усталость. */
export function haltAdvice(selected: readonly HaltKey[]): HaltKey[] {
  const order: HaltKey[] = ['hungry', 'angry', 'lonely', 'tired']
  return order.filter((key) => selected.includes(key))
}

/** Сколько сильных тяг (7+) отмечено за последние `days` дней — только факт, не оценка риска. */
export function recentHighUrges(entries: readonly UrgeEntry[], today: DateString, days = 7): number {
  return entries.filter((e) => {
    const ago = diffDays(e.date, today)
    return e.intensity >= 7 && ago >= 0 && ago < days
  }).length
}
