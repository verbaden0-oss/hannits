/** Время суток для живого фона: утро 5–11, день 12–17, вечер 18–22, ночь 23–4. Час — аргументом (движок чистый). */
export type Daypart = 'morning' | 'day' | 'evening' | 'night'

export function daypartOf(hour: number): Daypart {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'day'
  if (hour >= 18 && hour < 23) return 'evening'
  return 'night'
}
