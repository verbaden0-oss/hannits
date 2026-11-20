/** Награды: сюрпризы после отметки и достижения (PLAN §5). Тексты — `ru.achievements[id]`. */

/** Сюрприз выпадает с вероятностью 1 из 4, но не дважды подряд. */
export const SURPRISE_CHANCE = 0.25

/**
 * Бросок сюрприза. rng передаётся извне — в тестах он предсказуем.
 * Если в прошлый раз уже был сюрприз, этот бросок всегда проигрывает.
 */
export function rollSurprise(rng: () => number, gotSurpriseLastTime: boolean): boolean {
  if (gotSurpriseLastTime) return false
  return rng() < SURPRISE_CHANCE
}

/** Достижения по порядку показа. */
export const ACHIEVEMENT_IDS = [
  'first-checkin',
  'streak-7',
  'streak-30',
  'streak-100',
  'first-stage',
  'first-level-up',
  'first-reflection',
] as const

export type AchievementId = (typeof ACHIEVEMENT_IDS)[number]

export interface AchievementContext {
  totalCheckins: number
  bestStreak: number
  stagesCompleted: number
  levelsUpped: number
  reflections: number
}

/** Новые достижения по правилам; уже полученные не выдаются повторно. */
export function evaluateAchievements(ctx: AchievementContext, alreadyEarned: readonly string[]): AchievementId[] {
  const earned = new Set(alreadyEarned)
  const result: AchievementId[] = []

  const grant = (id: AchievementId) => {
    if (!earned.has(id)) {
      earned.add(id)
      result.push(id)
    }
  }

  if (ctx.totalCheckins >= 1) grant('first-checkin')
  if (ctx.bestStreak >= 7) grant('streak-7')
  if (ctx.bestStreak >= 30) grant('streak-30')
  if (ctx.bestStreak >= 100) grant('streak-100')
  if (ctx.stagesCompleted >= 1) grant('first-stage')
  if (ctx.levelsUpped >= 1) grant('first-level-up')
  if (ctx.reflections >= 1) grant('first-reflection')

  return result
}
