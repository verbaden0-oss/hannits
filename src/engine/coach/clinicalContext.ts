/**
 * Pure clinical context builder for CBT addiction therapy mode.
 * Assembles recovery pillars, MACBT CD Memory, Blaszczynski pathway,
 * G-SAS trend, urges, 7-column thought records, lapse chains, and past session summaries.
 * Strictly device-local until user grants Level-2 thought/diary consent.
 * Zero Date/DOM/DB calls, zero Cyrillic literals.
 */

import type {
  CaseFormulation,
  GamblingPathwayId,
  HaltKey,
  LapseReview,
  RecoveryPlan,
  Reflection,
  SchemaModeId,
  StageOfChange,
  TherapySession,
  TherapySessionMode,
  ThoughtRecord,
  UrgeEntry,
} from '../../db/types'
import { diffDays, isoToLocalDate, type DateString } from '../dates'
import { bestCleanPeriod, cumulativeResilience, lastRelapse, sobrietyDays } from '../recovery'
import {
  inferCbtSessionState,
  rankCdMemory,
  type CbtStageId,
  type JitaiTargetModule,
  type RankedCdTarget,
} from './cbtStageMachine'
import type { RecoveryPhase } from './chatContext'

export interface ClinicalContextV1 {
  v: 1
  mode: TherapySessionMode
  cbtStage: CbtStageId
  jitaiModule: JitaiTargetModule
  pathway: GamblingPathwayId
  responseBudget: {
    maxSentencesHint: number
    preferInteractiveWidget: boolean
  }
  resilience: {
    cleanDays: number
    totalDays: number
    ratioPct: number
    hasLapseHistory: boolean
  }
  latestGsas: {
    date: string
    score: number
    delta: number | null
  } | null
  topCdTargets: RankedCdTarget[]
  recoveryPillars: {
    sobrietyDays: number | null
    bestCleanDays: number
    lastRelapseDaysAgo: number | null
    recoveryPhase: RecoveryPhase | null
    values: string[]
    triggers: string[]
    warningSigns: string[]
    barriers: string[]
    copingCards: Array<{
      id: string
      title: string
      trigger: string
      thought: string
      action: string
      timesUsed: number
      helpfulCount: number
    }>
  }
  formulation: {
    stageOfChange: StageOfChange
    coreBeliefs: Array<{
      id: string
      statement: string
      reframe: string | null
      convictionPct: number
      resolved: boolean
    }>
    intermediateRules: Array<{
      id: string
      assumption: string
      alternative: string | null
    }>
    activeModes: SchemaModeId[]
    trainerWeakSpots: string[]
    openExperiments: Array<{
      id: string
      hypothesis: string
      action: string
      predictedOutcome: string
      predictedAnxiety: number
    }>
  }
  recentUrges: Array<{
    date: string
    hour: number | null
    urge: string
    intensity: number
    intensityAfter: number | null
    emotion: string | null
    triggerCategory: string | null
    haltFlags: HaltKey[]
    copingUsed: string | null
    outcome: string | null
  }>
  recentThoughts: Array<{
    id: string
    date: string
    situation: string
    automaticThought: string
    emotions: string
    distortions: string[]
    evidenceFor: string
    evidenceAgainst: string
    balancedThought: string
    convictionBefore: number | null
    convictionAfter: number | null
  }>
  recentLapses: Array<{
    id: string
    date: string
    episodeType: 'slip' | 'binge' | null
    whatHappened: string
    triggers: string[]
    thoughts: string[]
    chain: string[]
    breakPoint: string | null
    nextTime: string
  }>
  recentReflections: Array<{
    date: string
    mood: number
    energy: number | null
    stress: number | null
    note: string
  }>
  sessionSummaries: Array<{
    date: string
    mode: TherapySessionMode
    title: string
    summary: string
    keyInsights: string[]
  }>
}

function clip(value: string | null | undefined, max: number): string {
  if (!value) return ''
  const trimmed = value.trim().replace(/\s+/g, ' ')
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed
}

function clipList(items: readonly string[] | undefined, maxItems: number, maxLen: number): string[] {
  if (!items) return []
  const out: string[] = []
  for (const item of items) {
    const clean = clip(item, maxLen)
    if (clean) out.push(clean)
    if (out.length >= maxItems) break
  }
  return out
}

export interface BuildClinicalContextInput {
  today: DateString
  mode: TherapySessionMode
  userTurnCount: number
  afterLapse: boolean
  recoveryPlan: RecoveryPlan | null
  formulation: CaseFormulation | null
  urges: readonly UrgeEntry[]
  thoughts: readonly ThoughtRecord[]
  reviews: readonly LapseReview[]
  reflections: readonly Reflection[]
  sessions: readonly TherapySession[]
  activeSessionId: string | null
}

export function buildClinicalContext(input: BuildClinicalContextInput): ClinicalContextV1 {
  const plan = input.recoveryPlan
  const formulation = input.formulation
  const pathway: GamblingPathwayId = formulation?.pathway ?? 'conditioned'
  const topCdTargets = rankCdMemory(formulation?.cdMemory ?? [], input.today)
  const highUrgeToday = input.urges.some((u) => u.date === input.today && u.intensity >= 7)

  const state = inferCbtSessionState({
    mode: input.mode,
    userTurnCount: input.userTurnCount,
    highUrgeToday,
    afterLapse: input.afterLapse,
    pathway,
    topTarget: topCdTargets[0] ?? null,
  })

  const resilience = plan
    ? cumulativeResilience(plan, input.today)
    : { cleanDays: 0, totalDays: 0, ratioPct: 100, cumulativeSaved: null, hasLapseHistory: false }

  let sobrietyDaysCount: number | null = null
  let bestCleanDays = 0
  let lastRelapseDaysAgo: number | null = null
  let recoveryPhase: RecoveryPhase | null = null
  if (plan?.enabled) {
    sobrietyDaysCount = sobrietyDays(plan, input.today)
    bestCleanDays = bestCleanPeriod(plan, input.today)
    const lastSlip = lastRelapse(plan)
    lastRelapseDaysAgo = lastSlip ? Math.max(0, diffDays(lastSlip, input.today)) : null
    if (plan.startedAt || lastSlip) {
      if (sobrietyDaysCount < 7) recoveryPhase = 'acute_withdrawal'
      else if (sobrietyDaysCount <= 20) recoveryPhase = 'dopamine_trough'
      else if (sobrietyDaysCount <= 45) recoveryPhase = 'pink_cloud'
      else recoveryPhase = 'steady_maintenance'
    }
  }

  const gsas = formulation?.gsasHistory ?? []
  const latestGsasRaw = gsas.length > 0 ? gsas[gsas.length - 1] : null
  const prevGsasRaw = gsas.length > 1 ? gsas[gsas.length - 2] : null
  const latestGsas = latestGsasRaw
    ? {
        date: latestGsasRaw.date,
        score: latestGsasRaw.score,
        delta: prevGsasRaw ? latestGsasRaw.score - prevGsasRaw.score : null,
      }
    : null

  const openExperiments: ClinicalContextV1['formulation']['openExperiments'] = []
  for (const session of input.sessions) {
    for (const exp of session.experiments ?? []) {
      if (exp.status !== 'open') continue
      openExperiments.push({
        id: exp.id,
        hypothesis: clip(exp.hypothesis, 140),
        action: clip(exp.action, 140),
        predictedOutcome: clip(exp.predictedOutcome, 140),
        predictedAnxiety: exp.predictedAnxiety,
      })
      if (openExperiments.length >= 6) break
    }
    if (openExperiments.length >= 6) break
  }

  const sortedThoughts = [...input.thoughts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
  const sortedLapses = [...input.reviews].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const sortedReflections = [...input.reflections]
    .filter((r) => typeof r.note === 'string' && r.note.trim().length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)

  const sessionSummaries: ClinicalContextV1['sessionSummaries'] = []
  for (const session of input.sessions) {
    if (session.id === input.activeSessionId) continue
    if (!session.summary || !session.summary.trim()) continue
    sessionSummaries.push({
      date: isoToLocalDate(session.updatedAt) ?? session.updatedAt.slice(0, 10),
      mode: session.mode,
      title: clip(session.title, 80),
      summary: clip(session.summary, 240),
      keyInsights: clipList(session.keyInsights, 3, 120),
    })
    if (sessionSummaries.length >= 4) break
  }

  return {
    v: 1,
    mode: input.mode,
    cbtStage: state.cbtStage,
    jitaiModule: state.jitaiModule,
    pathway,
    responseBudget: state.responseBudget,
    resilience: {
      cleanDays: resilience.cleanDays,
      totalDays: resilience.totalDays,
      ratioPct: resilience.ratioPct,
      hasLapseHistory: resilience.hasLapseHistory,
    },
    latestGsas,
    topCdTargets,
    recoveryPillars: {
      sobrietyDays: sobrietyDaysCount,
      bestCleanDays,
      lastRelapseDaysAgo,
      recoveryPhase,
      values: clipList(plan?.values, 10, 120),
      triggers: clipList(plan?.triggers, 12, 120),
      warningSigns: clipList(plan?.warningSigns, 12, 120),
      barriers: clipList(plan?.barriers, 12, 120),
      copingCards: (plan?.copingCards ?? []).slice(0, 12).map((c) => ({
        id: c.id,
        title: clip(c.title, 80),
        trigger: clip(c.trigger, 120),
        thought: clip(c.thought, 140),
        action: clip(c.action, 140),
        timesUsed: c.timesUsed ?? 0,
        helpfulCount: c.helpfulCount ?? 0,
      })),
    },
    formulation: {
      stageOfChange: formulation?.stageOfChange ?? 'action',
      coreBeliefs: (formulation?.coreBeliefs ?? []).slice(0, 10).map((b) => ({
        id: b.id,
        statement: clip(b.statement, 160),
        reframe: b.reframe ? clip(b.reframe, 180) : null,
        convictionPct: b.convictionPct,
        resolved: Boolean(b.invalidatedAt),
      })),
      intermediateRules: (formulation?.intermediateRules ?? [])
        .filter((r) => !r.invalidatedAt)
        .slice(0, 10)
        .map((r) => ({
          id: r.id,
          assumption: clip(r.assumption, 160),
          alternative: r.alternative ? clip(r.alternative, 180) : null,
        })),
      activeModes: [...(formulation?.activeModes ?? [])].slice(0, 4),
      trainerWeakSpots: clipList(formulation?.trainerWeakSpots, 12, 48),
      openExperiments,
    },
    recentUrges: input.urges.slice(0, 8).map((u) => ({
      date: u.date,
      hour: u.hour ?? null,
      urge: clip(u.urge, 140),
      intensity: u.intensity,
      intensityAfter: u.intensityAfter ?? null,
      emotion: u.emotion ? clip(u.emotion, 80) : null,
      triggerCategory: u.triggerCategory ?? null,
      haltFlags: [...(u.haltFlags ?? [])].slice(0, 4),
      copingUsed: u.copingUsed ? clip(u.copingUsed, 80) : null,
      outcome: u.outcome ?? null,
    })),
    recentThoughts: sortedThoughts.map((t) => ({
      id: t.id,
      date: t.date,
      situation: clip(t.situation, 180),
      automaticThought: clip(t.automaticThought, 180),
      emotions: clip(t.emotions, 100),
      distortions: [...(t.distortions ?? [])].slice(0, 5),
      evidenceFor: clip(t.evidenceFor, 150),
      evidenceAgainst: clip(t.evidenceAgainst, 150),
      balancedThought: clip(t.balancedThought, 180),
      convictionBefore: t.convictionBefore ?? null,
      convictionAfter: t.convictionAfter ?? null,
    })),
    recentLapses: sortedLapses.map((r) => ({
      id: r.id,
      date: r.date,
      episodeType: r.episodeType ?? null,
      whatHappened: clip(r.whatHappened, 180),
      triggers: clipList(r.triggers, 4, 80),
      thoughts: clipList(r.thoughts, 4, 80),
      chain: clipList(r.chain, 5, 100),
      breakPoint: r.breakPoint ? clip(r.breakPoint, 140) : null,
      nextTime: clip(r.nextTime, 140),
    })),
    recentReflections: sortedReflections.map((r) => ({
      date: r.date,
      mood: r.mood,
      energy: r.energy ?? null,
      stress: r.stress ?? null,
      note: clip(r.note, 180),
    })),
    sessionSummaries,
  }
}
