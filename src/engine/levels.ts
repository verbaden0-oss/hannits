/** Уровни привычки: предложения повысить/вернуть уровень (PLAN §5). */

import { addDays, type DateString, type Weekday, weekday } from './dates'
import type { CheckinEntry } from './streak'

export type LevelSuggestion = 'up' | 'down' | null

export interface LevelRuns {
  /** Подряд запланированных дней со статусом «done», считая назад от сегодня. */
  doneRun: number
  /** Подряд пропущенных запланированных дней (без заморозки), считая назад от вчера. */
  missRun: number
}

const MAX_STEPS = 3700 // ~10 лет — защита от бесконечного цикла

/**
 * Считает серии «сделано» и пропусков на конец «сегодня».
 * - doneRun учитывает только статус done (не mini и не freeze);
 * - сегодняшний день без отметки серию done не начинает: считаем от вчера;
 * - missRun не считает сегодняшний день (день ещё не кончился);
 * - заморозки (явные и автоматические из computeStreak) прерывают серию пропусков;
 * - дни по `since` включительно не считаются (смена уровня или «позже»): после повышения
 *   нужно заново набрать 7 дней, а не получать то же предложение назавтра.
 */
export function computeRuns(
  scheduleDays: Weekday[],
  checkins: CheckinEntry[],
  freezeDates: DateString[],
  today: DateString,
  since: DateString | null = null,
  minDate: DateString | null = null,
): LevelRuns {
  const scheduled = new Set(scheduleDays)
  if (scheduled.size === 0) return { doneRun: 0, missRun: 0 }
  const counts = (date: DateString) => (since === null || date > since) && (minDate === null || date >= minDate)

  const status = new Map(checkins.map((c) => [c.date, c.status]))
  const frozen = new Set(freezeDates)

  let doneRun = 0
  let cursor = addDays(today, -1)
  if (scheduled.has(weekday(today)) && status.get(today) === 'done' && counts(today)) {
    doneRun = 1
  }
  for (let i = 0; i < MAX_STEPS; i++) {
    if (!counts(cursor)) break
    if (!scheduled.has(weekday(cursor))) {
      cursor = addDays(cursor, -1)
      continue
    }
    if (status.get(cursor) === 'done') {
      doneRun += 1
      cursor = addDays(cursor, -1)
    } else {
      break
    }
  }

  let missRun = 0
  cursor = addDays(today, -1)
  for (let i = 0; i < MAX_STEPS; i++) {
    if (!counts(cursor)) break
    if (!scheduled.has(weekday(cursor))) {
      cursor = addDays(cursor, -1)
      continue
    }
    const s = status.get(cursor)
    if (s === 'done' || s === 'mini' || s === 'freeze' || frozen.has(cursor)) break
    missRun += 1
    cursor = addDays(cursor, -1)
  }

  return { doneRun, missRun }
}

/**
 * После 7 дней подряд со статусом «done» — предложение повысить уровень.
 * После 2 пропусков подряд — предложение вернуться на прошлый. Серия не теряется.
 */
export function computeLevelSuggestion(
  runs: LevelRuns,
  levelCount: number,
  currentLevel: number,
): LevelSuggestion {
  if (runs.missRun >= 2 && currentLevel > 0) return 'down'
  if (runs.doneRun >= 7 && currentLevel < levelCount - 1) return 'up'
  return null
}
