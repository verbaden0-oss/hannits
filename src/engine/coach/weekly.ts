/**
 * src/engine/coach/weekly.ts — агрегация фактов недели для Наставника V2 (этап 6).
 * Чистые функции: никакого прямого чтения времени или обращений к базе/DOM.
 * Текст записей, дневников и заметок НЕ передаётся — только обезличенные числа и ID.
 */

import { addDays, eachDay, formatIsoWeek, startOfWeek, weekday } from '../dates'

export { formatIsoWeek }

export interface WeeklyHabitStat {
  habit: string
  plannedDays: number
  doneDays: number
  rate: number
  currentStreak: number
  bestStreak: number
}

export interface WeeklyBriefRecovery {
  urgesCount: number
  urgesByWeekday: Record<number, number>
  urgesBySlot: {
    morning: number
    day: number
    evening: number
    night: number
  }
  lapsesCount: number
  topDistortions: string[]
}

export interface WeeklyBriefV1 {
  v: 1
  week: string
  startDate: string
  endDate: string
  habits: WeeklyHabitStat[]
  totalPlanned: number
  totalDone: number
  bestWeekday: number | null
  worstWeekday: number | null
  maxStreakRecord: number
  recovery?: WeeklyBriefRecovery
  limits: {
    maxCards: 3
    maxCharsPerCard: 160
  }
}

export interface WeeklyInsightCard {
  kind: 'trap' | 'lever' | 'record'
  text: string
}

export interface WeeklyBriefInput {
  /** Дата конца недели (воскресенье) или любая дата недели */
  targetDate: string
  today?: string
  habits: Array<{
    id: string
    title: string
    schedule: number[]
    weeklyTarget?: number | null
    createdAt?: string
    targetCount?: number | null
  }>
  checkins: Array<{
    habitId: string
    date: string
    status: 'done' | 'mini' | 'skip' | 'miss' | 'progress' | 'freeze'
    count?: number
  }>
  streaks: Record<string, { current: number; best: number }>
  recovery?: {
    enabled: boolean
    urges: Array<{ date: string; intensity: number; hour?: number }>
    lapses: Array<{ date: string }>
    thoughts: Array<{ date: string; distortions?: string[] }>
  }
}

/**
 * Определяет целевую неделю для запроса инсайтов:
 * если сегодня воскресенье и >= 18:00 — берем текущую завершающуюся неделю,
 * иначе — берем предыдущую завершенную неделю.
 */
export function getInsightTargetWeek(todayStr: string, currentHour: number): {
  week: string
  startDate: string
  endDate: string
} {
  const wd = weekday(todayStr)
  let monday: string

  if (wd === 7 && currentHour >= 18) {
    // Воскресенье вечер: инсайты за эту неделю
    monday = startOfWeek(todayStr)
  } else {
    // В остальные дни: инсайты за предыдущую полную неделю
    const thisMonday = startOfWeek(todayStr)
    monday = addDays(thisMonday, -7)
  }

  const sunday = addDays(monday, 6)
  return {
    week: formatIsoWeek(sunday),
    startDate: monday,
    endDate: sunday,
  }
}

/**
 * Собирает детерминированный бриф недели без текста личных записей.
 */
export function buildWeeklyBrief(input: WeeklyBriefInput): WeeklyBriefV1 {
  const monday = startOfWeek(input.targetDate)
  const sunday = addDays(monday, 6)
  const weekDays = eachDay(monday, sunday)
  const weekStr = formatIsoWeek(sunday)

  const checkinMap = new Map<string, string>() // `${habitId}:${date}` -> status
  for (const c of input.checkins) {
    if (c.date >= monday && c.date <= sunday) {
      checkinMap.set(`${c.habitId}:${c.date}`, c.status)
    }
  }

  const habitStats: WeeklyHabitStat[] = []
  let totalPlanned = 0
  let totalDone = 0
  let maxStreakRecord = 0

  const weekdayPlanned = [0, 0, 0, 0, 0, 0, 0, 0] // 1..7
  const weekdayDone = [0, 0, 0, 0, 0, 0, 0, 0]

  for (const h of input.habits) {
    const s = input.streaks[h.id] ?? { current: 0, best: 0 }
    if (s.best > maxStreakRecord) maxStreakRecord = s.best
    if (s.current > maxStreakRecord) maxStreakRecord = s.current

    let plannedDays = 0
    let doneDays = 0

    for (const d of weekDays) {
      const wd = weekday(d)
      if ((h.createdAt && d < h.createdAt) || (input.today && d > input.today)) continue
      if (h.weeklyTarget && h.weeklyTarget >= 1) {
        plannedDays = Math.min(plannedDays + 1, h.weeklyTarget)
        const status = checkinMap.get(`${h.id}:${d}`)
        if (status === 'done' || status === 'mini') doneDays = Math.min(doneDays + 1, h.weeklyTarget)
      } else if (h.schedule.includes(wd)) {
        plannedDays++
        weekdayPlanned[wd]++

        const st = checkinMap.get(`${h.id}:${d}`)
        if (st === 'done' || st === 'mini') {
          doneDays++
          weekdayDone[wd]++
        }
      }
    }

    totalPlanned += plannedDays
    totalDone += doneDays

    const rate = plannedDays > 0 ? Math.round((doneDays / plannedDays) * 100) : 100
    habitStats.push({
      habit: h.title,
      plannedDays,
      doneDays,
      rate,
      currentStreak: s.current,
      bestStreak: s.best,
    })
  }

  let bestWeekday: number | null = null
  let bestRate = -1
  let worstWeekday: number | null = null
  let worstRate = 101

  for (let wd = 1; wd <= 7; wd++) {
    const p = weekdayPlanned[wd]
    if (p > 0) {
      const r = (weekdayDone[wd] / p) * 100
      if (r > bestRate) {
        bestRate = r
        bestWeekday = wd
      }
      if (r < worstRate) {
        worstRate = r
        worstWeekday = wd
      }
    }
  }

  let recovery: WeeklyBriefRecovery | undefined
  if (input.recovery?.enabled) {
    const urgesByWeekday: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }
    const urgesBySlot = { morning: 0, day: 0, evening: 0, night: 0 }
    let urgesCount = 0

    for (const u of input.recovery.urges) {
      if (u.date >= monday && u.date <= sunday) {
        urgesCount++
        const wd = weekday(u.date)
        urgesByWeekday[wd] = (urgesByWeekday[wd] ?? 0) + 1

        const h = u.hour ?? 12
        if (h >= 5 && h < 12) urgesBySlot.morning++
        else if (h >= 12 && h < 18) urgesBySlot.day++
        else if (h >= 18) urgesBySlot.evening++
        else urgesBySlot.night++
      }
    }

    let lapsesCount = 0
    for (const l of input.recovery.lapses) {
      if (l.date >= monday && l.date <= sunday) {
        lapsesCount++
      }
    }

    const distortionCounts = new Map<string, number>()
    for (const t of input.recovery.thoughts) {
      if (t.date < monday || t.date > sunday) continue
      if (t.distortions && t.distortions.length > 0) {
        for (const dist of t.distortions) {
          distortionCounts.set(dist, (distortionCounts.get(dist) ?? 0) + 1)
        }
      }
    }

    const topDistortions = Array.from(distortionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id)

    recovery = {
      urgesCount,
      urgesByWeekday,
      urgesBySlot,
      lapsesCount,
      topDistortions,
    }
  }

  return {
    v: 1,
    week: weekStr,
    startDate: monday,
    endDate: sunday,
    habits: habitStats,
    totalPlanned,
    totalDone,
    bestWeekday,
    worstWeekday,
    maxStreakRecord,
    ...(recovery ? { recovery } : {}),
    limits: {
      maxCards: 3,
      maxCharsPerCard: 160,
    },
  }
}

/**
 * Извлекает все известные числа из брифа для контроля выдуманных цифр в карточке record.
 */
export function extractBriefNumbers(brief: WeeklyBriefV1): Set<number> {
  const nums = new Set<number>()
  if (brief.totalPlanned > 0) nums.add(brief.totalPlanned)
  if (brief.totalDone > 0) nums.add(brief.totalDone)
  if (brief.maxStreakRecord > 0) nums.add(brief.maxStreakRecord)

  for (const h of brief.habits) {
    if (h.plannedDays > 0) nums.add(h.plannedDays)
    if (h.doneDays > 0) nums.add(h.doneDays)
    if (h.rate > 0) nums.add(h.rate)
    if (h.currentStreak > 0) nums.add(h.currentStreak)
    if (h.bestStreak > 0) nums.add(h.bestStreak)
  }

  if (brief.recovery) {
    if (brief.recovery.urgesCount > 0) nums.add(brief.recovery.urgesCount)
    if (brief.recovery.lapsesCount > 0) nums.add(brief.recovery.lapsesCount)
  }

  return nums
}

const MARKDOWN_RE = /[*_#`~[\]]/
const EMOJI_RE = /\p{Extended_Pictographic}/u

/**
 * Валидатор ответа модели на инсайты недели.
 */
export function validateWeeklyInsights(
  response: unknown,
  brief: WeeklyBriefV1,
  bannedWords: readonly string[] = []
): { ok: true; cards: WeeklyInsightCard[] } | { ok: false; reason: string } {
  if (!response || typeof response !== 'object') {
    return { ok: false, reason: 'not_an_object' }
  }

  const rawCards = (response as { cards?: unknown }).cards
  if (!Array.isArray(rawCards) || rawCards.length !== 3) {
    return { ok: false, reason: 'must_have_exactly_3_cards' }
  }

  const kindsSeen = new Set<string>()
  const validKinds = ['trap', 'lever', 'record'] as const
  const parsedCards: WeeklyInsightCard[] = []

  const briefNumbers = extractBriefNumbers(brief)

  for (const c of rawCards) {
    if (!c || typeof c !== 'object') {
      return { ok: false, reason: 'invalid_card_structure' }
    }
    const { kind, text } = c as { kind?: unknown; text?: unknown }

    if (typeof kind !== 'string' || !validKinds.includes(kind as typeof validKinds[number])) {
      return { ok: false, reason: `invalid_kind_${String(kind)}` }
    }
    if (kindsSeen.has(kind)) {
      return { ok: false, reason: `duplicate_kind_${kind}` }
    }
    kindsSeen.add(kind)

    if (typeof text !== 'string') {
      return { ok: false, reason: 'text_not_string' }
    }

    const trimmed = text.trim()
    if (trimmed.length === 0) {
      return { ok: false, reason: 'empty_text' }
    }
    if (trimmed.length > 160) {
      return { ok: false, reason: 'text_too_long' }
    }
    if (MARKDOWN_RE.test(trimmed)) {
      return { ok: false, reason: 'markdown_forbidden' }
    }
    if (EMOJI_RE.test(trimmed)) {
      return { ok: false, reason: 'emoji_forbidden' }
    }

    const lower = trimmed.toLowerCase()
    for (const banned of bannedWords) {
      if (banned && lower.includes(banned.toLowerCase())) {
        return { ok: false, reason: `banned_word_${banned}` }
      }
    }

    // Для карточки record: число должно присутствовать в тексте и совпадать с числом из брифа
    if (kind === 'record' && briefNumbers.size > 0) {
      const numbersInText = (trimmed.match(/\d+/g) ?? []).map(Number)
      if (numbersInText.length === 0) {
        return { ok: false, reason: 'record_must_contain_number' }
      }
      const hasFactNumber = numbersInText.some((n) => briefNumbers.has(n))
      if (!hasFactNumber) {
        return { ok: false, reason: 'record_number_not_in_brief' }
      }
    }

    parsedCards.push({ kind: kind as 'trap' | 'lever' | 'record', text: trimmed })
  }

  return { ok: true, cards: parsedCards }
}
