/**
 * server/coach/limits.js — проверка лимитов и бюджета Наставника.
 */

import { ServiceError } from '../telegram/transport.js'

export const USER_DAILY_LIMITS = {
  line: 100,
  thought: 200,
  distortionExercise: 20,
  push: 100,
  insights: 40,
  lapse: 50,
  suggest: 50,
  chat: 200,
  monthly: 20,
  agentTick: 24,
  weeklyBrief: 3,
}

export function checkLimits({ db, userId, kind, day, budgetUsd = 30, dailyLimit = 5000 }) {
  // 1. Месячный бюджет
  const monthPrefix = `${day.slice(0, 7)}%`
  const monthlyUsd = db.getMonthlyUsd(monthPrefix)
  if (monthlyUsd >= budgetUsd) {
    throw new ServiceError('coach-budget-exceeded', 429)
  }

  // 2. Глобальный дневной лимит
  const globalCalls = db.getGlobalDailyCalls(day)
  if (globalCalls >= dailyLimit) {
    throw new ServiceError('coach-rate-limited', 429)
  }

  // 3. Лимит пользователя на этот вид запроса в текущий день
  const userKindLimit = USER_DAILY_LIMITS[kind] ?? 10
  const userCalls = db.getDailyCalls(day, userId, kind)
  if (userCalls >= userKindLimit) {
    throw new ServiceError('coach-rate-limited', 429)
  }
}
