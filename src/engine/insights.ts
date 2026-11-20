/** Выводы из истории: настроение и выполнение привычек, «голоса» за идентичность. Чистые функции. */

export interface DayMood {
  /** Настроение 1–5. */
  mood: number
  /** Доля выполненных запланированных привычек 0..1. */
  ratio: number
}

export interface MoodInsight {
  /** Среднее настроение в «хорошие» дни (выполнено ≥ порога) и в остальные. */
  good: number
  rest: number
  /** good − rest. */
  diff: number
}

/** Порог «хорошего дня» и минимум дней в каждой группе, чтобы вывод был честным. */
export const GOOD_DAY = 0.8
export const MIN_DAYS = 3

/**
 * Настроение в дни, когда сделано ≥ 80% привычек, против остальных.
 * null — данных мало (меньше 3 дней в любой группе) или разницы нет: не выдумываем закономерностей.
 */
export function moodInsight(days: readonly DayMood[]): MoodInsight | null {
  const good = days.filter((d) => d.ratio >= GOOD_DAY)
  const rest = days.filter((d) => d.ratio < GOOD_DAY)
  if (good.length < MIN_DAYS || rest.length < MIN_DAYS) return null
  const avg = (list: readonly DayMood[]) => list.reduce((s, d) => s + d.mood, 0) / list.length
  const g = avg(good)
  const r = avg(rest)
  const diff = Math.round((g - r) * 10) / 10
  if (Math.abs(diff) < 0.3) return null
  return { good: g, rest: r, diff }
}

export interface IdentityVotes {
  identity: string
  votes: number
}

/** «Голоса» (Atomic Habits): каждая отметка «сделано»/«мини» — голос за идентичность её привычки. */
export function identityVotes(entries: readonly { identity: string | null }[]): IdentityVotes[] {
  const counts = new Map<string, number>()
  for (const e of entries) {
    const id = e.identity?.trim()
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts].map(([identity, votes]) => ({ identity, votes })).sort((a, b) => b.votes - a.votes)
}
