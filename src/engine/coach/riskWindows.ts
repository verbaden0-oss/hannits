/**
 * Pure risk window detection (weekday x 2-hour bucket) from local recovery/habit logs (#109).
 * Descriptive statistics only — never leaves the device except as anonymous { weekday, hour } pairs.
 */

import { diffDays, weekday, type DateString, type Weekday } from '../dates'

export interface RiskUrgeSignal {
  date: DateString
  hour?: number | null
  intensity: number
}

export interface RiskMissSignal {
  date: DateString
  hour?: number | null
}

export interface RiskWindow {
  weekday: Weekday
  startHour: number
  endHour: number
  score: number
  count: number
  avgIntensity: number | null
}

export interface ServerRiskWindow {
  weekday: Weekday
  hour: number
}

export function detectRiskWindows(
  input: {
    urges: readonly RiskUrgeSignal[]
    lapses?: readonly DateString[]
    misses?: readonly RiskMissSignal[]
  },
  today: DateString,
  windowDays = 60,
): RiskWindow[] {
  const buckets = new Map<
    string,
    { weekday: Weekday; startHour: number; score: number; count: number; intensitySum: number; intensityCount: number }
  >()

  const add = (wd: Weekday, rawHour: number, weight: number, intensity: number | null) => {
    const clampedHour = Math.max(0, Math.min(23, Math.floor(rawHour)))
    const startHour = Math.floor(clampedHour / 2) * 2
    const key = `${wd}:${startHour}`
    const prev = buckets.get(key) ?? {
      weekday: wd,
      startHour,
      score: 0,
      count: 0,
      intensitySum: 0,
      intensityCount: 0,
    }
    prev.score += weight
    prev.count += 1
    if (intensity !== null) {
      prev.intensitySum += intensity
      prev.intensityCount += 1
    }
    buckets.set(key, prev)
  }

  const inWindow = (date: DateString): boolean => {
    const ago = diffDays(date, today)
    return ago >= 0 && ago < windowDays
  }

  for (const u of input.urges) {
    if (!inWindow(u.date)) continue
    if (typeof u.hour !== 'number' || !Number.isFinite(u.hour)) continue
    const weight = u.intensity >= 7 ? 3 : 1.5
    add(weekday(u.date), u.hour, weight, u.intensity)
  }

  for (const d of input.lapses ?? []) {
    if (!inWindow(d)) continue
    // Если час срыва неизвестен, учитываем в типовом вечернем слоте 20:00 с небольшим весом
    add(weekday(d), 20, 1.5, null)
  }

  for (const m of input.misses ?? []) {
    if (!inWindow(m.date)) continue
    if (typeof m.hour !== 'number' || !Number.isFinite(m.hour)) continue
    add(weekday(m.date), m.hour, 1, null)
  }

  const results: RiskWindow[] = []
  for (const b of buckets.values()) {
    if (b.count < 2 && b.score < 4) continue
    results.push({
      weekday: b.weekday,
      startHour: b.startHour,
      endHour: b.startHour + 2,
      score: Math.round(b.score * 10) / 10,
      count: b.count,
      avgIntensity: b.intensityCount > 0 ? Math.round((b.intensitySum / b.intensityCount) * 10) / 10 : null,
    })
  }

  return results
    .sort((a, b) => b.score - a.score || b.count - a.count || a.weekday - b.weekday || a.startHour - b.startHour)
    .slice(0, 2)
}

/** Минимальный обезличенный формат для упреждающих пушей (0 приватных данных). */
export function toServerRiskWindows(windows: readonly RiskWindow[]): ServerRiskWindow[] {
  return windows.slice(0, 2).map((w) => ({
    weekday: w.weekday,
    hour: w.startHour,
  }))
}

/** The plan stores unique dates. Separate reviews on the same date are separate events. */
export function lapseDates(plan: readonly string[], reviews: readonly { date: string }[]): string[] {
  const dates = reviews.map(review => review.date)
  const reviewed = new Set(dates)
  return [...plan.filter(date => !reviewed.has(date)), ...dates]
}
