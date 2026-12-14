/**
 * Pure context & 7-day activity digest builder for Context-Aware Agentic Coach (#113).
 * Strict purity: zero Date/DOM/DB calls (timestamps resolved via injected hourOfMs).
 * Strict privacy: never includes raw recovery diaries, urges text, reflection notes, or contacts.
 */

import type { PracticeKey, RecoveryPlan, SkillKind, Weekday } from '../../db/types'
import { addDays, diffDays, eachDay, isoToLocalDate, startOfWeek, type DateString } from '../dates'
import { bestCleanPeriod, lastRelapse, sobrietyDays } from '../recovery'
import type { CoachCheckin, CoachHabit } from './analyze'
import type { HabitPair } from './friction'
import type { PacingMode } from './pacing'
import type { RiskWindow } from './riskWindows'
import type { CoachToneSetting } from './levers'
import type { DistortionId } from './distortions'

import type {
  PsychContradictionKind,
  PsychTacticKind,
  PsychologyDigest,
} from './psychology'

export type CoachMemoryCategory =
  | 'like'
  | 'dislike'
  | 'character'
  | 'distortion'
  | 'pattern'
  | 'contradiction'
  | 'tactic'
  | 'schedule'
  | 'preference'
  | 'trigger'
  | 'strength'
  | 'goal'

export type CoachMemoryAction = 'add' | 'replace' | 'contradict'

export interface CoachMemoryItem {
  /** Вывод из обычной беседы, без личных записей; иначе при смене аккаунта он не переносится. */
  basicChat?: boolean
  id: string
  category: CoachMemoryCategory
  text: string
  source: 'auto' | 'chat' | 'user'
  createdAt: string
  updatedAt?: string
  reasoning?: string
  evidenceCount?: number
  contradictsId?: string
}

export interface CoachMemoryUpdate {
  op: CoachMemoryAction
  category: CoachMemoryCategory
  text: string
  reasoning?: string
  targetId?: string
}

export interface SnapshotHabit {
  id: string
  title: string
  mini: string
  days: Weekday[]
  weeklyTarget: number | null
  time: string | null
  anchor: string | null
  fallback: string | null
  openToday: boolean
  level: number
  maxLevel: number
  /** Compact 7-day log oldest->newest: d=done, m=mini, x=miss, f=freeze, .=none */
  log7d: string
  /** Median local hour (0..23) when user actually marked done/mini over last 14d, or null. */
  actualHour: number | null
  /** Share of mini among done+mini in last 14d (0..100), if >= 5 checkins. */
  miniRate14d: number | null
}

export interface SnapshotTask {
  id: string
  title: string
  date: string | null
  time: string | null
  durationMin: number | null
  priority: 1 | 2 | 3
  postponedCount: number
  goalId: string | null
}

export interface SnapshotGoal {
  id: string
  title: string
  why: string | null
  targetDate: string | null
  hasHabit: boolean
  hasSkill: boolean
  openTasksCount: number
  nextMilestone: string | null
}

export interface SnapshotSkill {
  id: string
  kind: SkillKind
  title: string
  goal: string
  baseMinutes: number
  days: Weekday[]
  stageWeeks: number
  minutes: number
  sessions7d: number
  lastFocus: string | null
  lastRating: number | null
}

export type RecoveryPhase = 'acute_withdrawal' | 'dopamine_trough' | 'pink_cloud' | 'steady_maintenance'

export interface ChatSnapshotV2 {
  v: 2
  now: {
    date: DateString
    weekday: Weekday
    hour: number
    pacing: PacingMode
    tone: CoachToneSetting
  }
  habits: SnapshotHabit[]
  tasks: SnapshotTask[]
  completedTasks7d: {
    count: number
    recentTitles: string[]
  }
  goals: SnapshotGoal[]
  skills: SnapshotSkill[]
  mood7d: Array<{ date: DateString; mood: number; energy?: number; stress?: number }>
  recoveryMeta: {
    enabled: boolean
    riskWindowHourToday: number | null
    hasRiskWindowGap: boolean
    sobrietyDays?: number | null
    bestCleanDays?: number
    lastRelapseDaysAgo?: number | null
    recoveryPhase?: RecoveryPhase | null
  }
  coachHistory: {
    acceptedKinds: string[]
    dismissedKinds: string[]
  }
  memory: Array<{
    id: string
    category: CoachMemoryCategory
    text: string
    evidenceCount?: number
    reasoning?: string
  }>
  psychology?: {
    topDistortions: string[]
    contradictions: PsychContradictionKind[]
    recommendedTactic: PsychTacticKind
    copingCardsCount: number
    recentThoughtsCount: number
    duePractices?: Array<'casinoDeconstructor' | 'cognitiveDistortions' | 'logicTrainer' | 'thought' | 'halt' | 'safety'>
    practiceCadence?: {
      casinoDaysAgo: number | null
      distortionsDaysAgo: number | null
      logicDaysAgo?: number | null
      thoughtDaysAgo: number | null
      haltDaysAgo: number | null
      safetyDaysAgo: number | null
      urges7d: number
    }
  }
}

export interface ChatSnapshotInput {
  today: DateString
  weekday: Weekday
  hour: number
  pacing: PacingMode
  tone: CoachToneSetting
  habits: ReadonlyArray<
    CoachHabit & {
      mini?: string
      time?: string | null
      anchor?: string | null
      fallback?: string | null
      days: readonly Weekday[]
      weeklyTarget?: number | null
      progression?: readonly string[]
    }
  >
  checkins: ReadonlyArray<CoachCheckin & { updatedAt?: number }>
  tasks: ReadonlyArray<{
    id: string
    title: string
    status: string
    date: string | null
    time: string | null
    durationMin?: number | null
    priority: 1 | 2 | 3
    postponedCount?: number
    goalId: string | null
    completedAt?: string | null
    practiceKey?: PracticeKey | null
  }>
  goals: ReadonlyArray<{
    id: string
    title: string
    status: string
    why: string | null
    targetDate: string | null
    habitId: string | null
    skillId: string | null
    milestones: ReadonlyArray<{ id: string; title: string; done: boolean }>
  }>
  skills: ReadonlyArray<{
    id: string
    kind: SkillKind
    title: string
    goal: string
    minutesPerSession: number
    days: readonly Weekday[]
    stageWeeks: number
    stages: ReadonlyArray<{ minutes: number }>
    currentStage: number
  }>
  sessions: ReadonlyArray<{
    skillId: string
    date: DateString
    minutes: number
    focus: string | null
    rating: number
  }>
  reflections: ReadonlyArray<{ date: DateString; mood: number; energy?: number; stress?: number }>
  recoveryEnabled: boolean
  recoveryPlan?: RecoveryPlan | null
  riskWindows: readonly RiskWindow[]
  memory?: readonly CoachMemoryItem[]
  coachHistory?: { acceptedKinds: readonly string[]; dismissedKinds: readonly string[] }
  psychology?: PsychologyDigest | null
  /** Pure mapper from epoch ms to user's local hour (0..23). */
  hourOfMs?: (ms: number) => number
}

function clip(s: string | null | undefined, max: number): string {
  if (!s) return ''
  const t = s.trim().replace(/\s+/g, ' ')
  return t.length > max ? t.slice(0, max) : t
}

function parseMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
}

function statusChar(status: string | undefined): string {
  if (status === 'done') return 'd'
  if (status === 'mini') return 'm'
  if (status === 'miss') return 'x'
  if (status === 'freeze') return 'f'
  return '.'
}

function medianInt(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/** Build compact privacy-safe ChatSnapshotV2 with 7-day behavioral digest. */
export function buildChatSnapshot(input: ChatSnapshotInput): ChatSnapshotV2 {
  const days7 = eachDay(addDays(input.today, -6), input.today)
  const from14 = addDays(input.today, -13)

  const checkinByKey = new Map<string, string>()
  const hoursByHabit = new Map<string, number[]>()
  const miniStats14 = new Map<string, { mini: number; total: number }>()

  for (const c of input.checkins) {
    if (c.date >= days7[0] && c.date <= input.today) {
      checkinByKey.set(`${c.habitId}:${c.date}`, c.status)
    }
    if (c.date >= from14 && c.date <= input.today && (c.status === 'done' || c.status === 'mini')) {
      const stat = miniStats14.get(c.habitId) ?? { mini: 0, total: 0 }
      stat.total += 1
      if (c.status === 'mini') stat.mini += 1
      miniStats14.set(c.habitId, stat)

      if (typeof c.updatedAt === 'number' && input.hourOfMs) {
        const h = input.hourOfMs(c.updatedAt)
        if (Number.isInteger(h) && h >= 0 && h <= 23) {
          const arr = hoursByHabit.get(c.habitId) ?? []
          arr.push(h)
          hoursByHabit.set(c.habitId, arr)
        }
      }
    }
  }

  const activeHabits = input.habits.filter((h) => !h.archived && h.createdAt <= input.today)
  const monday = startOfWeek(input.today)
  const scheduled = (h: typeof activeHabits[number]) => {
    if (!h.weeklyTarget) return h.days.length === 0 || h.days.includes(input.weekday)
    let completed = 0
    for (const day of days7) {
      if (day < monday || day < h.createdAt) continue
      const status = checkinByKey.get(`${h.id}:${day}`)
      if (status === 'done' || status === 'mini') completed++
    }
    return completed < h.weeklyTarget
  }
  const habits: SnapshotHabit[] = activeHabits.slice(0, 30).map((h) => {
    const todayStatus = checkinByKey.get(`${h.id}:${input.today}`)
    const scheduledToday = scheduled(h)
    const openToday = scheduledToday && todayStatus !== 'done' && todayStatus !== 'mini' && todayStatus !== 'miss' && todayStatus !== 'freeze'
    const log7d = days7.map((d) => statusChar(checkinByKey.get(`${h.id}:${d}`))).join('')
    const hours = hoursByHabit.get(h.id) ?? []
    const actualHour = hours.length >= 5 ? medianInt(hours) : null
    const mStat = miniStats14.get(h.id)
    const miniRate14d = mStat && mStat.total >= 5 ? Math.round((mStat.mini / mStat.total) * 100) : null
    const maxLevel = Math.max(0, (h.progression?.length ?? h.levels ?? 1) - 1)

    return {
      id: h.id,
      title: clip(h.title, 35),
      mini: clip(h.mini ?? h.progression?.[0] ?? '', 40),
      days: [...h.days],
      weeklyTarget: h.weeklyTarget ?? null,
      time: h.time ?? null,
      anchor: h.anchor ? clip(h.anchor, 35) : null,
      fallback: h.fallback ? clip(h.fallback, 40) : null,
      openToday,
      level: h.level ?? 0,
      maxLevel,
      log7d,
      actualHour,
      miniRate14d,
    }
  })

  // Open tasks: prioritize today/overdue/high-postponed, cap at 8
  const openTasks = input.tasks
    .filter((t) => t.status === 'open')
    .sort((a, b) => {
      const aUrgent = (a.date !== null && a.date <= input.today ? 2 : 0) + ((a.postponedCount ?? 0) >= 2 ? 2 : 0)
      const bUrgent = (b.date !== null && b.date <= input.today ? 2 : 0) + ((b.postponedCount ?? 0) >= 2 ? 2 : 0)
      if (bUrgent !== aUrgent) return bUrgent - aUrgent
      return a.priority - b.priority
    })

  const tasks: SnapshotTask[] = openTasks.slice(0, 40).map((t) => ({
    id: t.id,
    title: clip(t.title, 45),
    date: t.date,
    time: t.time,
    durationMin: t.durationMin ?? null,
    priority: t.priority,
    postponedCount: t.postponedCount ?? 0,
    goalId: t.goalId,
  }))

  const done7d = input.tasks.filter(
    (t) => {
      const date = isoToLocalDate(t.completedAt) ?? t.date
      return t.status === 'done' && date !== null && date >= days7[0] && date <= input.today
    },
  )

  const openTaskCountByGoal = new Map<string, number>()
  for (const t of openTasks) {
    if (t.goalId) {
      openTaskCountByGoal.set(t.goalId, (openTaskCountByGoal.get(t.goalId) ?? 0) + 1)
    }
  }

  const goals: SnapshotGoal[] = input.goals
    .filter((g) => g.status === 'active')
    .slice(0, 20)
    .map((g) => {
      const nextMs = g.milestones.find((m) => !m.done)
      return {
        id: g.id,
        title: clip(g.title, 40),
        why: g.why ? clip(g.why, 80) : null,
        targetDate: g.targetDate ?? null,
        hasHabit: Boolean(g.habitId),
        hasSkill: Boolean(g.skillId),
        openTasksCount: openTaskCountByGoal.get(g.id) ?? 0,
        nextMilestone: nextMs ? clip(nextMs.title, 40) : null,
      }
    })

  const sessionStats = new Map<string, { latest: typeof input.sessions[number]; count: number }>()
  for (const session of input.sessions) {
    if (session.date > input.today) continue
    const stats = sessionStats.get(session.skillId) ?? { latest: session, count: 0 }
    if (session.date >= days7[0]) stats.count++
    if (session.date > stats.latest.date) stats.latest = session
    sessionStats.set(session.skillId, stats)
  }
  const skills: SnapshotSkill[] = input.skills.slice(0, 20).map((s) => {
    const stats = sessionStats.get(s.id)
    const sessions7d = stats?.count ?? 0
    const latest = stats?.latest
    const stageMinutes = s.stages[s.currentStage]?.minutes ?? s.minutesPerSession
    return {
      id: s.id,
      kind: s.kind,
      title: clip(s.title, 35),
      goal: clip(s.goal, 80),
      baseMinutes: s.minutesPerSession,
      days: [...s.days],
      stageWeeks: s.stageWeeks,
      minutes: stageMinutes,
      sessions7d,
      lastFocus: latest?.focus ? clip(latest.focus, 35) : null,
      lastRating: latest ? latest.rating : null,
    }
  })

  const mood7d = input.reflections
    .filter((r) => r.date >= days7[0] && r.date <= input.today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((r) => ({
      date: r.date,
      mood: r.mood,
      ...(typeof r.energy === 'number' ? { energy: r.energy } : {}),
      ...(typeof r.stress === 'number' ? { stress: r.stress } : {}),
    }))

  let sobrietyDaysCount: number | null = null
  let bestCleanDays: number | undefined
  let lastRelapseDaysAgo: number | null = null
  let recoveryPhase: RecoveryPhase | null = null
  if (input.recoveryEnabled && input.recoveryPlan) {
    const clean = sobrietyDays(input.recoveryPlan, input.today)
    sobrietyDaysCount = clean
    bestCleanDays = bestCleanPeriod(input.recoveryPlan, input.today)
    const lastSlip = lastRelapse(input.recoveryPlan)
    lastRelapseDaysAgo = lastSlip ? Math.max(0, diffDays(lastSlip, input.today)) : null
    if (input.recoveryPlan.startedAt || lastSlip) {
      if (clean < 7) recoveryPhase = 'acute_withdrawal'
      else if (clean <= 20) recoveryPhase = 'dopamine_trough'
      else if (clean <= 45) recoveryPhase = 'pink_cloud'
      else recoveryPhase = 'steady_maintenance'
    }
  }

  // Balanced memory selection (max 40): preserve auto psychological facts + top custom/chat notes
  const allMemory = input.memory ?? []
  const autoMem = allMemory.filter((m) => m.source === 'auto').slice(0, 10)
  const customMem = [...allMemory.filter((m) => m.source !== 'auto')]
    .sort((a, b) => (b.evidenceCount ?? 1) - (a.evidenceCount ?? 1))
    .slice(0, 30)
  const selectedMemory = [...customMem, ...autoMem].slice(0, 40)

  // Today's upcoming risk window check (pure metadata, zero diary strings)
  let riskWindowHourToday: number | null = null
  let hasRiskWindowGap = false
  if (input.recoveryEnabled) {
    const upcoming = input.riskWindows
      .filter((w) => w.weekday === input.weekday && w.startHour >= input.hour && w.startHour <= input.hour + 6)
      .sort((a, b) => a.startHour - b.startHour)[0]
    if (upcoming) {
      riskWindowHourToday = upcoming.startHour
      const windowMin = upcoming.startHour * 60
      const hasScheduledTask = openTasks.some((t) => {
        if (t.date !== input.today) return false
        const m = parseMinutes(t.time)
        return m !== null && Math.abs(m - windowMin) <= 45
      })
      const hasScheduledHabit = activeHabits.some((h) => {
        if (!scheduled(h)) return false
        const m = parseMinutes(h.time)
        return m !== null && Math.abs(m - windowMin) <= 45
      })
      hasRiskWindowGap = !hasScheduledTask && !hasScheduledHabit
    }
  }

  return {
    v: 2,
    now: {
      date: input.today,
      weekday: input.weekday,
      hour: input.hour,
      pacing: input.pacing,
      tone: input.tone,
    },
    habits,
    tasks,
    completedTasks7d: {
      count: done7d.length,
      recentTitles: done7d.slice(0, 3).map((t) => clip(t.title, 30)),
    },
    goals,
    skills,
    mood7d,
    recoveryMeta: {
      enabled: input.recoveryEnabled,
      riskWindowHourToday,
      hasRiskWindowGap,
      ...(input.recoveryEnabled && input.recoveryPlan
        ? {
            sobrietyDays: sobrietyDaysCount,
            bestCleanDays,
            lastRelapseDaysAgo,
            recoveryPhase,
          }
        : {}),
    },
    coachHistory: {
      acceptedKinds: [...(input.coachHistory?.acceptedKinds ?? [])].slice(0, 6),
      dismissedKinds: [...(input.coachHistory?.dismissedKinds ?? [])].slice(0, 6),
    },
    memory: selectedMemory.map((m) => ({
      id: m.id,
      category: m.category,
      text: clip(m.text, 140),
      ...(m.evidenceCount && m.evidenceCount > 1 ? { evidenceCount: m.evidenceCount } : {}),
      ...(m.reasoning ? { reasoning: clip(m.reasoning, 120) } : {}),
    })),
    ...(input.psychology
      ? {
          psychology: {
            topDistortions: input.psychology.topDistortions.map((d) => d.id),
            contradictions: [...input.psychology.contradictions],
            recommendedTactic: input.psychology.recommendedTactic,
            copingCardsCount: input.psychology.copingCardsCount,
            recentThoughtsCount: input.psychology.recentThoughtsCount,
            ...(input.psychology.practiceCadence
              ? {
                  duePractices: [...input.psychology.practiceCadence.duePractices],
                  practiceCadence: {
                    casinoDaysAgo: input.psychology.practiceCadence.casinoDaysAgo,
                    distortionsDaysAgo: input.psychology.practiceCadence.distortionsDaysAgo,
                    ...(input.psychology.practiceCadence.logicDaysAgo !== undefined
                      ? { logicDaysAgo: input.psychology.practiceCadence.logicDaysAgo }
                      : {}),
                    thoughtDaysAgo: input.psychology.practiceCadence.thoughtDaysAgo,
                    haltDaysAgo: input.psychology.practiceCadence.haltDaysAgo,
                    safetyDaysAgo: input.psychology.practiceCadence.safetyDaysAgo,
                    urges7d: input.psychology.practiceCadence.urges7d,
                  },
                }
              : {}),
          },
        }
      : {}),
  }
}

export type AutoMemoryFact =
  | { id: string; category: 'schedule'; kind: 'habitActualHour'; habitTitle: string; hour: number }
  | { id: string; category: 'strength'; kind: 'habitPair'; anchorTitle: string; targetTitle: string; ratePct: number }
  | { id: string; category: 'strength'; kind: 'bestWeekday'; weekday: Weekday; ratePct: number }
  | { id: string; category: 'trigger'; kind: 'worstWeekday'; weekday: Weekday; ratePct: number }
  | { id: string; category: 'preference'; kind: 'highMiniHabit'; habitTitle: string; miniRate: number }
  | { id: string; category: 'distortion'; kind: 'psychDistortion'; distortionId: DistortionId; count: number }
  | { id: string; category: 'contradiction'; kind: 'psychContradiction'; contradictionKind: PsychContradictionKind; contradictsId?: string }
  | { id: string; category: 'pattern'; kind: 'psychReframeBoost' }
  | { id: string; category: 'tactic'; kind: 'psychTactic'; tacticKind: PsychTacticKind }

/**
 * Derive deterministic auto-memory facts from real logs and psychological analysis (no LLM cost, no Russian hardcode).
 */
export function deriveAutoMemoryFacts(params: {
  snapshot: ChatSnapshotV2
  pairs: readonly HabitPair[]
  bestWeekday: Weekday | null
  worstWeekday: Weekday | null
  weekdayRate: Record<number, number | null>
  psychology?: PsychologyDigest | null
}): AutoMemoryFact[] {
  const out: AutoMemoryFact[] = []

  if (params.bestWeekday !== null) {
    const rate = Math.round((params.weekdayRate[params.bestWeekday] ?? 0) * 100)
    if (rate >= 75) {
      out.push({
        id: `auto:best_wd:${params.bestWeekday}`,
        category: 'strength',
        kind: 'bestWeekday',
        weekday: params.bestWeekday,
        ratePct: rate,
      })
    }
  }

  if (params.worstWeekday !== null) {
    const rate = Math.round((params.weekdayRate[params.worstWeekday] ?? 1) * 100)
    if (rate <= 55) {
      out.push({
        id: `auto:worst_wd:${params.worstWeekday}`,
        category: 'trigger',
        kind: 'worstWeekday',
        weekday: params.worstWeekday,
        ratePct: rate,
      })
    }
  }

  for (const p of params.pairs.slice(0, 1)) {
    out.push({
      id: `auto:pair:${p.anchorHabitId}:${p.targetHabitId}`,
      category: 'strength',
      kind: 'habitPair',
      anchorTitle: p.anchorTitle,
      targetTitle: p.targetTitle,
      ratePct: p.ratePct,
    })
  }

  for (const h of params.snapshot.habits) {
    if (out.length >= 5) break
    if (h.actualHour !== null) {
      out.push({
        id: `auto:hour:${h.id}`,
        category: 'schedule',
        kind: 'habitActualHour',
        habitTitle: h.title,
        hour: h.actualHour,
      })
    } else if (h.miniRate14d !== null && h.miniRate14d >= 65) {
      out.push({
        id: `auto:mini:${h.id}`,
        category: 'preference',
        kind: 'highMiniHabit',
        habitTitle: h.title,
        miniRate: h.miniRate14d,
      })
    }
  }

  const baseOut = out.slice(0, 5)
  if (params.psychology) {
    for (const seed of params.psychology.factSeeds) {
      if (baseOut.length >= 9) break
      if (seed.kind === 'top_distortion' && seed.distortionId) {
        baseOut.push({
          id: seed.id,
          category: 'distortion',
          kind: 'psychDistortion',
          distortionId: seed.distortionId,
          count: seed.count ?? 2,
        })
      } else if (seed.kind === 'contradiction' && seed.contradictionKind) {
        baseOut.push({
          id: seed.id,
          category: 'contradiction',
          kind: 'psychContradiction',
          contradictionKind: seed.contradictionKind,
          contradictsId: seed.contradictsId,
        })
      } else if (seed.kind === 'reframe_boost') {
        baseOut.push({
          id: seed.id,
          category: 'pattern',
          kind: 'psychReframeBoost',
        })
      } else if (seed.kind === 'tactic' && seed.tacticKind) {
        baseOut.push({
          id: seed.id,
          category: 'tactic',
          kind: 'psychTactic',
          tacticKind: seed.tacticKind,
        })
      }
    }
  }

  return baseOut.slice(0, 9)
}
