/**
 * Pure deterministic CBT session state machine (CCDChat / MACBT / Blaszczynski Pathways).
 * Zero DOM/Date/DB calls, zero Cyrillic literals.
 */

import type { CdMemoryEntry, GamblingPathwayId, GrcsDomainId, TherapySessionMode } from '../../db/types'
import { diffDays, type DateString } from '../dates'

export type CbtStageId =
  | 'assessment_agenda'
  | 'socratic_inquiry'
  | 'cognitive_restructuring'
  | 'experiment_barriers'
  | 'consolidation'

export type JitaiTargetModule = 'curbing_cravings' | 'tackling_triggers' | 'exploring_expectancies'

export interface RankedCdTarget {
  distortionId: string
  grcsDomain: GrcsDomainId
  priorityScore: number
  frequency: number
  severity: number
  triggerQuote: string
  bestTechnique: string | null
  avgConvictionDrop: number | null
}

export interface CbtSessionStateResult {
  cbtStage: CbtStageId
  jitaiModule: JitaiTargetModule
  responseBudget: {
    maxSentencesHint: number
    preferInteractiveWidget: boolean
  }
}

/** Map any CBT/gambling distortion ID to one of the 5 clinical GRCS domains. */
export function grcsDomainOf(distortionId: string): GrcsDomainId {
  if (distortionId === 'illusionOfControl') return 'illusion_of_control'
  if (distortionId === 'gamblersFallacy' || distortionId === 'fortuneTelling') return 'predictive_control'
  if (
    distortionId === 'nearMiss' ||
    distortionId === 'mentalFilter' ||
    distortionId === 'discountingPositive' ||
    distortionId === 'overgeneralization'
  ) {
    return 'interpretive_bias'
  }
  if (
    distortionId === 'allOrNothing' ||
    distortionId === 'catastrophizing' ||
    distortionId === 'labeling' ||
    distortionId === 'shouldStatements'
  ) {
    return 'inability_to_stop'
  }
  return 'positive_expectancies'
}

/**
 * MACBT Dual-Loop CD Memory priority index:
 * P = 0.35 * recency + 0.35 * frequency + 0.30 * severity
 */
export function rankCdMemory(entries: readonly CdMemoryEntry[], today: DateString): RankedCdTarget[] {
  const active: RankedCdTarget[] = []
  for (const e of entries) {
    if (e.invalidatedAt) continue
    const lastDay = e.lastSeenAt.slice(0, 10)
    const daysAgo = /^\d{4}-\d{2}-\d{2}$/.test(lastDay) ? Math.max(0, diffDays(lastDay, today)) : 30
    const recency = Math.max(0, 1 - daysAgo / 30)
    const freq = Math.min(1, Math.max(1, e.frequency) / 8)
    const sev = Math.min(1, Math.max(1, e.severity) / 5)
    const priorityScore = Math.round((0.35 * recency + 0.35 * freq + 0.3 * sev) * 100) / 100
    active.push({
      distortionId: e.distortionId,
      grcsDomain: e.grcsDomain,
      priorityScore,
      frequency: e.frequency,
      severity: e.severity,
      triggerQuote: e.triggerQuote.slice(0, 140),
      bestTechnique: e.bestTechnique ?? null,
      avgConvictionDrop: typeof e.avgConvictionDrop === 'number' ? e.avgConvictionDrop : null,
    })
  }
  active.sort((a, b) => b.priorityScore - a.priorityScore || b.frequency - a.frequency)
  return active.slice(0, 5)
}

/** Режимы советника: обсуждаем решения и планы, а не разбираем мысли по шагам КПТ. */
const ADVISOR_MODES: ReadonlySet<TherapySessionMode> = new Set<TherapySessionMode>([
  'advisor_strategy',
  'advisor_challenger',
  'advisor_mentor',
])

export function inferCbtSessionState(params: {
  mode: TherapySessionMode
  userTurnCount: number
  highUrgeToday: boolean
  afterLapse: boolean
  pathway: GamblingPathwayId
  topTarget: RankedCdTarget | null
}): CbtSessionStateResult {
  const { mode, userTurnCount, highUrgeToday, afterLapse, pathway, topTarget } = params
  const isAdvisor = ADVISOR_MODES.has(mode)

  let cbtStage: CbtStageId
  let jitaiModule: JitaiTargetModule

  if (mode === 'urge_surfing' || highUrgeToday) {
    cbtStage = userTurnCount < 2 ? 'assessment_agenda' : 'experiment_barriers'
    jitaiModule = 'curbing_cravings'
  } else if (mode === 'lapse_chain' || afterLapse) {
    cbtStage = userTurnCount < 2 ? 'socratic_inquiry' : 'experiment_barriers'
    jitaiModule = 'tackling_triggers'
  } else if (isAdvisor) {
    if (userTurnCount <= 1) cbtStage = 'assessment_agenda'
    else if (userTurnCount <= 4) cbtStage = 'socratic_inquiry'
    else cbtStage = 'consolidation'
    jitaiModule = 'tackling_triggers'
  } else {
    if (userTurnCount <= 1) cbtStage = 'assessment_agenda'
    else if (userTurnCount <= 3) cbtStage = 'socratic_inquiry'
    else if (userTurnCount <= 5) cbtStage = 'cognitive_restructuring'
    else if (userTurnCount <= 7) cbtStage = 'experiment_barriers'
    else cbtStage = 'consolidation'

    if (
      topTarget &&
      (topTarget.grcsDomain === 'positive_expectancies' ||
        topTarget.grcsDomain === 'illusion_of_control' ||
        topTarget.grcsDomain === 'predictive_control')
    ) {
      jitaiModule = 'exploring_expectancies'
    } else if (topTarget?.grcsDomain === 'inability_to_stop') {
      jitaiModule = 'curbing_cravings'
    } else {
      jitaiModule = 'tackling_triggers'
    }
  }

  const isImpulsive = pathway === 'impulsive'
  const acute = mode === 'urge_surfing' || mode === 'lapse_chain' || highUrgeToday || afterLapse
  return {
    cbtStage,
    jitaiModule,
    responseBudget: {
      maxSentencesHint: isImpulsive && !isAdvisor ? 5 : 10,
      preferInteractiveWidget: acute
        ? isImpulsive || mode === 'urge_surfing'
        : !isAdvisor && (isImpulsive || cbtStage === 'cognitive_restructuring'),
    },
  }
}
