/** Интервальные повторения: 1 / 3 / 7 / 14 дней (PLAN §5). */

import { addDays, type DateString } from './dates'

export const SRS_INTERVALS = [1, 3, 7, 14] as const

/** Интервал следующего показа: успех — следующий шаг (после 14 остаётся 14), неудача — назад на 1 день. */
export function nextInterval(currentIntervalDays: number, success: boolean): number {
  if (!success) return SRS_INTERVALS[0]
  const index = SRS_INTERVALS.indexOf(currentIntervalDays as (typeof SRS_INTERVALS)[number])
  if (index === -1) return SRS_INTERVALS[0]
  return SRS_INTERVALS[Math.min(index + 1, SRS_INTERVALS.length - 1)]
}

export interface ScheduledCard {
  intervalDays: number
  dueDate: DateString
}

/** Дата следующего показа карточки после ответа. */
export function scheduleCard(currentIntervalDays: number, success: boolean, today: DateString): ScheduledCard {
  const intervalDays = nextInterval(currentIntervalDays, success)
  return { intervalDays, dueDate: addDays(today, intervalDays) }
}

/** Карточки, которые пора показать (срок наступил). */
export function dueCards<T extends { dueDate: DateString }>(cards: readonly T[], today: DateString): T[] {
  return cards.filter((card) => card.dueDate <= today)
}
