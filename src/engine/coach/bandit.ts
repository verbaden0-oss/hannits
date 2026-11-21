/**
 * Pure multi-armed bandit for coach lever personalization (#109).
 * Uses UCB1 with Beta(1, 1) smoothing and deterministic cold-start fallback.
 * Safety invariant: afterLapse (aveReset) and overload (compassion) NEVER pass through the bandit.
 */

import type { CoachPlan, Lever } from './levers'

export interface LeverStat {
  wins: number
  trials: number
}

export type LeverStats = Partial<Record<Lever, LeverStat>>

export interface LeverCandidate {
  plan: CoachPlan
  priorRank: number
}

const COLD_START_MIN_TRIALS = 3

/**
 * Selects the best eligible lever candidate using UCB1 scores derived from local user outcomes.
 * Cold start (< 3 total trials across candidates) preserves clinical priorRank ordering.
 */
export function selectLeverWithBandit(
  candidates: readonly LeverCandidate[],
  stats?: LeverStats,
  explorationC = 0.8,
): CoachPlan | null {
  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0].plan

  const sortedByPrior = [...candidates].sort((a, b) => a.priorRank - b.priorRank)
  if (!stats) return sortedByPrior[0].plan

  let totalTrials = 0
  for (const c of sortedByPrior) {
    const lever = c.plan.lever
    if (!lever) continue
    totalTrials += Math.max(0, stats[lever]?.trials ?? 0)
  }

  if (totalTrials < COLD_START_MIN_TRIALS) {
    return sortedByPrior[0].plan
  }

  let bestPlan = sortedByPrior[0].plan
  let bestScore = -Infinity

  for (const c of sortedByPrior) {
    const lever = c.plan.lever
    const s = lever ? stats[lever] : undefined
    const trials = Math.max(0, s?.trials ?? 0)
    const wins = Math.min(trials, Math.max(0, s?.wins ?? 0))

    // Beta(1, 1) smoothed mean + UCB1 exploration bonus + tiny prior tie-breaker
    const mean = (wins + 1) / (trials + 2)
    const bonus = explorationC * Math.sqrt(Math.log(totalTrials + 2) / (trials + 1))
    const score = mean + bonus - c.priorRank * 0.001

    if (score > bestScore) {
      bestScore = score
      bestPlan = c.plan
    }
  }

  return bestPlan
}
