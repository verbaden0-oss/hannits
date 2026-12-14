/** Восстановление: «чистый путь», сэкономленные деньги и описательная статистика тяги. Чистые функции. */

import type { CopingCard, HaltKey, LapseReview, PracticeKey, RecoveryPlan, ThoughtRecord, UrgeEntry } from '../db/types'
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

export interface CumulativeResilience {
  cleanDays: number
  totalDays: number
  ratioPct: number
  cumulativeSaved: number | null
  hasLapseHistory: boolean
}

/**
 * Накопительная устойчивость без обнуления в ноль (анти-AVE метрика по Марлатту и Гордону).
 * Учитывает все чистые дни с начала пути и процент устойчивости даже после единичных срывов.
 */
export function cumulativeResilience(plan: RecoveryPlan, today: DateString): CumulativeResilience {
  if (plan.startedAt === null) {
    return { cleanDays: 0, totalDays: 0, ratioPct: 100, cumulativeSaved: null, hasLapseHistory: false }
  }
  const totalDays = Math.max(1, diffDays(plan.startedAt, today) + 1)
  const uniqueLapses = new Set(plan.relapses.filter((d) => d >= plan.startedAt! && d <= today))
  const relapseCount = uniqueLapses.size
  const cleanDays = Math.max(0, totalDays - relapseCount)
  const ratioPct = Math.round((cleanDays / totalDays) * 1000) / 10
  return {
    cleanDays,
    totalDays,
    ratioPct,
    cumulativeSaved: savedMoney(cleanDays, plan.dailySpend),
    hasLapseHistory: relapseCount > 0,
  }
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

export type RecoveryMilestoneKey = 'reasons' | 'signals' | 'barriers' | 'practice' | 'reflection'

export interface RecoveryProgress {
  /** Отмеченные опоры личного плана и использования практик — не показатель лечения. */
  milestones: { key: RecoveryMilestoneKey; complete: boolean }[]
  completedMilestones: number
  totalMilestones: number
  activitiesLast7Days: number
  activeDaysLast7Days: number
}

/**
 * Описывает заполненность личных опор и активность в приложении.
 * Не оценивает тяжесть зависимости, вероятность срыва или результат лечения.
 */
export function recoveryProgress(
  plan: RecoveryPlan,
  urges: readonly UrgeEntry[],
  reviews: readonly LapseReview[],
  thoughts: readonly ThoughtRecord[],
  today: DateString,
): RecoveryProgress {
  const milestones: RecoveryProgress['milestones'] = [
    { key: 'reasons', complete: plan.values.length > 0 },
    { key: 'signals', complete: plan.warningSigns.length > 0 || plan.triggers.length > 0 },
    { key: 'barriers', complete: plan.barriers.length > 0 },
    { key: 'practice', complete: urges.length > 0 || reviews.length > 0 || thoughts.length > 0 || (plan.practiceHistory?.length ?? 0) > 0 },
    { key: 'reflection', complete: reviews.length > 0 || thoughts.length > 0 },
  ]
  const activityDates = [
    ...urges.map((entry) => entry.date),
    ...reviews.map((entry) => entry.date),
    ...thoughts.map((entry) => entry.date),
    ...(plan.practiceHistory ?? []).map((entry) => entry.date),
  ]
  const recentDates = activityDates.filter((date) => {
    const daysAgo = diffDays(date, today)
    return daysAgo >= 0 && daysAgo < 7
  })
  return {
    milestones,
    completedMilestones: milestones.filter((milestone) => milestone.complete).length,
    totalMilestones: milestones.length,
    activitiesLast7Days: recentDates.length,
    activeDaysLast7Days: new Set(recentDates).size,
  }
}

export type RecoveryRecommendationKey = 'safety-plan' | 'add-barrier' | 'previous-step' | 'start-small' | 'choose-practice'

export interface RecoveryRecommendation {
  key: RecoveryRecommendationKey
  /** Число наблюдений, на которых основана подсказка; для личного шага — 0. */
  observations: number
  /** Следующий шаг из собственной записи пользователя, если он есть. */
  nextStep: string | null
}

/**
 * Выбирает один спокойный следующий шаг из фактов, уже записанных пользователем.
 * Это правило интерфейса, не оценка риска и не клиническая рекомендация.
 */
export function recoveryRecommendation(
  plan: RecoveryPlan,
  urges: readonly UrgeEntry[],
  reviews: readonly LapseReview[],
  thoughts: readonly ThoughtRecord[],
  today: DateString,
): RecoveryRecommendation {
  const strongUrges = recentHighUrges(urges, today, 7)
  if (strongUrges > 0) return { key: 'safety-plan', observations: strongUrges, nextStep: null }
  if (plan.triggers.length > 0 && plan.barriers.length === 0) {
    return { key: 'add-barrier', observations: plan.triggers.length, nextStep: null }
  }
  const latestStep = [...reviews]
    .filter((review) => review.nextTime.trim().length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0]?.nextTime.trim()
  if (latestStep) return { key: 'previous-step', observations: 1, nextStep: latestStep }
  const hasEntries = urges.length > 0 || reviews.length > 0 || thoughts.length > 0 || (plan.practiceHistory?.length ?? 0) > 0
  return hasEntries
    ? { key: 'choose-practice', observations: urges.length + reviews.length + thoughts.length + (plan.practiceHistory?.length ?? 0), nextStep: null }
    : { key: 'start-small', observations: 0, nextStep: null }
}

const PRACTICE_ORDER: readonly PracticeKey[] = ['thought', 'urge', 'halt', 'safety', 'lapse']

export interface PracticeTileSummary {
  key: PracticeKey
  doneToday: boolean
  lastDate: DateString | null
  daysAgo: number | null
  count: number
}

/** Сводка по каждой из 5 практик для плиточного отображения: выполнена ли сегодня, когда в последний раз и сколько всего. */
export function practiceTileSummaries(
  plan: RecoveryPlan,
  urges: readonly UrgeEntry[],
  reviews: readonly LapseReview[],
  thoughts: readonly ThoughtRecord[],
  today: DateString,
): PracticeTileSummary[] {
  const stats = new Map<PracticeKey, { count: number; lastDate: DateString }>()
  function record(key: PracticeKey, date: DateString) {
    const stat = stats.get(key) ?? { count: 0, lastDate: date }
    stat.count++
    if (date > stat.lastDate) stat.lastDate = date
    stats.set(key, stat)
  }
  for (const entry of plan.practiceHistory ?? []) record(entry.practiceKey, entry.date)
  for (const entry of urges) record('urge', entry.date)
  for (const entry of thoughts) record('thought', entry.date)
  for (const entry of reviews) record('lapse', entry.date)
  return PRACTICE_ORDER.map((key) => {
    const stat = stats.get(key)
    const lastDate = stat?.lastDate ?? null
    return {
      key,
      doneToday: lastDate === today,
      lastDate,
      daysAgo: lastDate ? Math.max(0, diffDays(lastDate, today)) : null,
      count: stat?.count ?? 0,
    }
  })
}

export interface SupportPlanPillars {
  values: number
  signals: number
  triggers: number
  barriers: number
  total: number
}

/** Счётчики заполненных опор личного плана для плитки «Что важно помнить». */
export function supportPlanPillarsCount(plan: RecoveryPlan): SupportPlanPillars {
  const values = plan.values.length
  const signals = plan.warningSigns.length
  const triggers = plan.triggers.length
  const barriers = plan.barriers.length
  return { values, signals, triggers, barriers, total: values + signals + triggers + barriers }
}

/** Самое частое когнитивное искажение в записях дневника мыслей (чисто описательно). */
export function topThoughtDistortion(thoughts: readonly ThoughtRecord[]): string | null {
  const counts = new Map<string, number>()
  for (const thought of thoughts) {
    for (const id of thought.distortions ?? []) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  let bestId: string | null = null
  let bestCount = 0
  for (const [id, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && bestId !== null && id < bestId)) {
      bestId = id
      bestCount = count
    }
  }
  return bestId
}

/** Записи дневника мыслей, отсортированные от новых к старым. */
export function sortThoughtsDesc(thoughts: readonly ThoughtRecord[]): ThoughtRecord[] {
  return [...thoughts].sort((a, b) => {
    if (b.date !== a.date) return b.date > a.date ? 1 : -1
    if (b.createdAt !== a.createdAt) return b.createdAt > a.createdAt ? 1 : -1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

/** Уникальные даты записей дневника мыслей от новых к старым. */
export function thoughtDates(thoughts: readonly ThoughtRecord[]): DateString[] {
  const seen = new Set<DateString>()
  const out: DateString[] = []
  for (const item of sortThoughtsDesc(thoughts)) {
    if (!seen.has(item.date)) {
      seen.add(item.date)
      out.push(item.date)
    }
  }
  return out
}

/** Записи дневника мыслей за выбранный день или все дни. */
export function thoughtsForFilter(thoughts: readonly ThoughtRecord[], selectedDate: DateString | 'all'): ThoughtRecord[] {
  const sorted = sortThoughtsDesc(thoughts)
  return selectedDate === 'all' ? sorted : sorted.filter((item) => item.date === selectedDate)
}

/** Coping-карты, отсортированные по последнему обновлению от новых к старым. */
export function sortCopingCards(cards: readonly CopingCard[]): CopingCard[] {
  return [...cards].sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) return b.updatedAt > a.updatedAt ? 1 : -1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}
