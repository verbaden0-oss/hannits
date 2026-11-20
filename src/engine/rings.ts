/** Три кольца дня (PLAN §5). */

/** Эффект прогресса: кольцо начинается не с нуля (SPEC). */
export const RING_START = 0.08

export interface Ring {
  /** Заполненность 0..1 для отрисовки (учитывает стартовые 8%). */
  ratio: number
  /** На сегодня есть план по этому кольцу. */
  hasPlan: boolean
  /** Кольцо закрыто. */
  complete: boolean
}

/** Красное/зелёное кольцо: доля выполненного из запланированного. Пусто — серое и закрытое. */
export function ring(planned: number, done: number): Ring {
  if (planned <= 0) return { ratio: 1, hasPlan: false, complete: true }
  const ratio = done / planned
  return { ratio: Math.max(RING_START, Math.min(1, ratio)), hasPlan: true, complete: ratio >= 1 }
}

export interface DayRingsInput {
  plannedHabits: number
  doneHabits: number
  plannedMinutes: number
  doneMinutes: number
  reflectionDone: boolean
}

export interface DayRings {
  red: Ring
  green: Ring
  blue: Ring
}

export function dayRings(input: DayRingsInput): DayRings {
  return {
    red: ring(input.plannedHabits, input.doneHabits),
    green: ring(input.plannedMinutes, input.doneMinutes),
    blue: input.reflectionDone
      ? { ratio: 1, hasPlan: true, complete: true }
      : { ratio: RING_START, hasPlan: true, complete: false },
  }
}
