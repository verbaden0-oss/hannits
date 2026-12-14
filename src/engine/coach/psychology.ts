import { addDays, diffDays, type DateString } from '../dates'
import { isDistortionId, type DistortionId } from './distortions'
import type { PacingMode } from './pacing'

export type PsychContradictionKind =
  | 'ambition_vs_overload'
  | 'declared_evening_vs_risk'
  | 'high_urge_no_coping'
  | 'all_or_nothing_streak_drop'
  | 'stale_memory_vs_behavior'

export type PsychTacticKind =
  | 'micro_step'
  | 'cognitive_reframe'
  | 'implementation_intention'
  | 'contrast_reflection'
  | 'momentum_celebration'

export type TherapyPracticeKey =
  | 'casinoDeconstructor'
  | 'cognitiveDistortions'
  | 'logicTrainer'
  | 'thought'
  | 'halt'
  | 'safety'

export interface PracticeCadence {
  casinoDaysAgo: number | null
  distortionsDaysAgo: number | null
  logicDaysAgo?: number | null
  thoughtDaysAgo: number | null
  haltDaysAgo: number | null
  safetyDaysAgo: number | null
  urges7d: number
  duePractices: TherapyPracticeKey[]
}

export interface PsychologyFactSeed {
  id: string
  category: 'distortion' | 'pattern' | 'contradiction' | 'tactic'
  kind: 'top_distortion' | 'reframe_boost' | 'contradiction' | 'tactic'
  distortionId?: DistortionId
  count?: number
  contradictionKind?: PsychContradictionKind
  tacticKind?: PsychTacticKind
  contradictsId?: string
}

export interface PsychologyDigest {
  topDistortions: Array<{ id: DistortionId; count: number }>
  contradictions: PsychContradictionKind[]
  recommendedTactic: PsychTacticKind
  copingCardsCount: number
  recentThoughtsCount: number
  reframedThoughtsCount: number
  factSeeds: PsychologyFactSeed[]
  practiceCadence?: PracticeCadence
}

export interface PsychologyInput {
  today: DateString
  pacing: PacingMode
  habits: ReadonlyArray<{
    id: string
    time?: string | null
    archived?: boolean
  }>
  checkins: ReadonlyArray<{
    habitId: string
    date: DateString
    status: string
  }>
  tasks: ReadonlyArray<{
    status: string
    postponedCount: number
    time?: string | null
  }>
  goals: ReadonlyArray<{
    status: string
  }>
  thoughts: ReadonlyArray<{
    date: DateString
    distortions: readonly string[]
    hasBalancedThought?: boolean
    hasAction?: boolean
  }>
  urges: ReadonlyArray<{
    date: DateString
    intensity: number
    hour?: number | null
  }>
  copingCardsCount: number
  riskWindows: ReadonlyArray<{
    startHour: number
  }>
  memory: ReadonlyArray<{
    id: string
    category: string
    text: string
    source: string
  }>
  eveningKeywords?: readonly string[]
  practiceHistory?: ReadonlyArray<{
    date: DateString
    practiceKey: string
  }>
}

/**
 * Computes top cognitive distortions, behavioral/memory contradictions,
 * CBT therapy practice cadence, and an actionable coaching tactic from local device history.
 */
export function analyzePsychology(input: PsychologyInput): PsychologyDigest {
  const cutoff14d = addDays(input.today, -13)
  const cutoff7d = addDays(input.today, -6)

  let recentThoughtsCount = 0
  const distortionCounts = new Map<DistortionId, number>()
  let reframedThoughtsCount = 0

  for (const t of input.thoughts) {
    if (t.date > input.today) continue
    const isRecent = t.date >= cutoff14d
    if (isRecent) recentThoughtsCount++
    const weight = isRecent ? 2 : 1
    for (const d of t.distortions) {
      if (!isDistortionId(d)) continue
      distortionCounts.set(d, (distortionCounts.get(d) ?? 0) + weight)
    }
    if (isRecent && t.hasBalancedThought) {
      reframedThoughtsCount += 1
    }
  }

  const topDistortions = Array.from(distortionCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([id, count]) => ({ id, count }))

  const activeHabitIds = new Set(input.habits.filter((h) => !h.archived).map((h) => h.id))
  let missed7d = 0
  for (const c of input.checkins) {
    if (!activeHabitIds.has(c.habitId)) continue
    if (c.status !== 'miss') continue
    if (diffDays(cutoff7d, c.date) >= 0 && diffDays(c.date, input.today) >= 0) {
      missed7d += 1
    }
  }

  const openTasks = input.tasks.filter((t) => t.status === 'open')
  const postponedOpenCount = openTasks.filter((t) => t.postponedCount >= 2).length
  const activeGoalsCount = input.goals.filter((g) => g.status === 'active').length
  let hasHighUrgeRecent = false
  let urges7d = 0
  for (const urge of input.urges) {
    if (urge.date > input.today || urge.date < cutoff14d) continue
    if (urge.intensity >= 7) hasHighUrgeRecent = true
    if (urge.date >= cutoff7d) urges7d++
  }
  const hasEveningRisk = input.riskWindows.some((rw) => rw.startHour >= 18)
  const hasEveningActivity =
    input.habits.some((h) => !h.archived && typeof h.time === 'string' && h.time >= '18:00') ||
    openTasks.some((t) => typeof t.time === 'string' && t.time >= '18:00')

  const keywords = (input.eveningKeywords ?? []).map((k) => k.toLowerCase()).filter(Boolean)
  const eveningMem = input.memory.find((m) => {
    if (m.category !== 'schedule' && m.category !== 'like' && m.category !== 'preference') {
      return false
    }
    const low = m.text.toLowerCase()
    return keywords.some((kw) => low.includes(kw))
  })

  const staleCandidate = input.memory.find(
    (m) => m.category === 'strength' || m.category === 'like' || m.category === 'preference',
  )

  const contradictions: PsychContradictionKind[] = []

  if (
    postponedOpenCount >= 2 &&
    (activeGoalsCount >= 2 ||
      openTasks.length >= 5 ||
      input.pacing === 'afterLapse' ||
      input.pacing === 'overload')
  ) {
    contradictions.push('ambition_vs_overload')
  }

  const hasAllOrNothing = topDistortions.some(
    (d) => d.id === 'allOrNothing' || d.id === 'shouldStatements',
  )
  if (hasAllOrNothing && missed7d >= 2) {
    contradictions.push('all_or_nothing_streak_drop')
  }

  if (
    input.copingCardsCount === 0 &&
    (hasHighUrgeRecent || (recentThoughtsCount >= 2 && topDistortions.length > 0))
  ) {
    contradictions.push('high_urge_no_coping')
  }

  if (hasEveningRisk && (Boolean(eveningMem) || hasEveningActivity)) {
    contradictions.push('declared_evening_vs_risk')
  }

  if (
    staleCandidate &&
    (input.pacing === 'afterLapse' || input.pacing === 'overload' || postponedOpenCount >= 3) &&
    missed7d >= 3
  ) {
    contradictions.push('stale_memory_vs_behavior')
  }

  let recommendedTactic: PsychTacticKind
  if (contradictions.includes('high_urge_no_coping')) {
    recommendedTactic = 'implementation_intention'
  } else if (contradictions.includes('ambition_vs_overload')) {
    recommendedTactic = 'micro_step'
  } else if (contradictions.length > 0) {
    recommendedTactic = 'contrast_reflection'
  } else if (topDistortions.length > 0) {
    recommendedTactic = 'cognitive_reframe'
  } else {
    recommendedTactic = 'momentum_celebration'
  }

  const factSeeds: PsychologyFactSeed[] = []
  if (topDistortions[0] && topDistortions[0].count >= 2) {
    factSeeds.push({
      id: `psych:dist:${topDistortions[0].id}`,
      category: 'distortion',
      kind: 'top_distortion',
      distortionId: topDistortions[0].id,
      count: topDistortions[0].count,
    })
  }
  if (contradictions[0]) {
    factSeeds.push({
      id: `psych:contra:${contradictions[0]}`,
      category: 'contradiction',
      kind: 'contradiction',
      contradictionKind: contradictions[0],
      contradictsId:
        contradictions[0] === 'declared_evening_vs_risk'
          ? eveningMem?.id
          : contradictions[0] === 'stale_memory_vs_behavior'
            ? staleCandidate?.id
            : undefined,
    })
  }
  if (recentThoughtsCount >= 2 && reframedThoughtsCount >= 2) {
    factSeeds.push({
      id: 'psych:pattern:reframe-boost',
      category: 'pattern',
      kind: 'reframe_boost',
    })
  }
  if (contradictions.length > 0 || topDistortions.length > 0) {
    factSeeds.push({
      id: `psych:tactic:${recommendedTactic}`,
      category: 'tactic',
      kind: 'tactic',
      tacticKind: recommendedTactic,
    })
  }

  let practiceCadence: PracticeCadence | undefined
  if (input.practiceHistory !== undefined) {
    const latestByPractice = new Map<string, DateString>()
    for (const entry of input.practiceHistory) {
      if (entry.date > (latestByPractice.get(entry.practiceKey) ?? '')) latestByPractice.set(entry.practiceKey, entry.date)
    }
    const lastDateFor = (key: string, extraDates: readonly DateString[] = []): DateString | null => {
      let latest: DateString | null = latestByPractice.get(key) ?? null
      for (const d of extraDates) {
        if (latest === null || d > latest) latest = d
      }
      return latest
    }
    const daysAgoFor = (d: DateString | null): number | null =>
      d === null ? null : Math.max(0, diffDays(d, input.today))

    const casinoDaysAgo = daysAgoFor(lastDateFor('casinoDeconstructor'))
    const distortionsDaysAgo = daysAgoFor(lastDateFor('cognitiveDistortions'))
    const logicDaysAgo = daysAgoFor(lastDateFor('logicTrainer'))
    const thoughtDaysAgo = daysAgoFor(
      lastDateFor(
        'thought',
        input.thoughts.map((t) => t.date),
      ),
    )
    const haltDaysAgo = daysAgoFor(lastDateFor('halt'))
    const safetyDaysAgo = daysAgoFor(lastDateFor('safety'))

    const hasGamblingDistortion = topDistortions.some(
      (d) =>
        d.id === 'illusionOfControl' ||
        d.id === 'gamblersFallacy' ||
        d.id === 'chasingLosses' ||
        d.id === 'nearMiss',
    )

    const duePractices: TherapyPracticeKey[] = []

    // 1. Анти-казино (Деконструктор): приоритет при тяге, игровых искажениях или паузе >= 4 дней
    if (
      ((urges7d > 0 || hasGamblingDistortion || input.riskWindows.length > 0) &&
        (casinoDaysAgo === null || casinoDaysAgo >= 2)) ||
      casinoDaysAgo === null ||
      casinoDaysAgo >= 4
    ) {
      duePractices.push('casinoDeconstructor')
    }

    // 2. Когнитивные искажения и тенденции: тренировка распознавания ловушек (пауза >= 3-4 дней)
    if (
      (topDistortions.length > 0 && (distortionsDaysAgo === null || distortionsDaysAgo >= 3)) ||
      distortionsDaysAgo === null ||
      distortionsDaysAgo >= 4
    ) {
      duePractices.push('cognitiveDistortions')
    }

    // 3. Логика (основы и практика вывода): если пауза >= 5 дней
    if (logicDaysAgo === null || logicDaysAgo >= 5) {
      duePractices.push('logicTrainer')
    }

    // 4. Дневник мыслей (7 колонок КПТ): если пауза >= 4 дней
    if (thoughtDaysAgo === null || thoughtDaysAgo >= 4) {
      duePractices.push('thought')
    }

    // 5. Самопроверка HALT: если пауза >= 5 дней или есть тяга при паузе >= 2 дней
    if (
      (urges7d > 0 && (haltDaysAgo === null || haltDaysAgo >= 2)) ||
      haltDaysAgo === null ||
      haltDaysAgo >= 5
    ) {
      duePractices.push('halt')
    }

    // 6. План безопасности: при сильной тяге и паузе >= 3 дней
    if (hasHighUrgeRecent && (safetyDaysAgo === null || safetyDaysAgo >= 3)) {
      duePractices.push('safety')
    }

    practiceCadence = {
      casinoDaysAgo,
      distortionsDaysAgo,
      logicDaysAgo,
      thoughtDaysAgo,
      haltDaysAgo,
      safetyDaysAgo,
      urges7d,
      duePractices,
    }
  }

  return {
    topDistortions,
    contradictions,
    recommendedTactic,
    copingCardsCount: input.copingCardsCount,
    recentThoughtsCount,
    reframedThoughtsCount,
    factSeeds: factSeeds.slice(0, 4),
    ...(practiceCadence ? { practiceCadence } : {}),
  }
}
