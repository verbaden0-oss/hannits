const MAX_SNAPSHOT_BYTES = 40 * 1024
const MAX_SNAPSHOT_DEPTH = 8
const MAX_SNAPSHOT_NODES = 5000
const MAX_SNAPSHOT_TEXT_BYTES = 36 * 1024

const MEMORY_CATEGORIES = new Set([
  'like', 'dislike', 'character', 'distortion', 'pattern', 'contradiction',
  'tactic', 'schedule', 'preference', 'trigger', 'strength', 'goal',
])
const PACING_MODES = new Set(['afterLapse', 'overload', 'momentum', 'steady'])
const TONES = new Set(['soft', 'direct', 'hard'])
const SKILL_KINDS = new Set(['skill', 'hobby'])

function fail() {
  throw new Error('invalid-chat-snapshot')
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function boundedText(value, max, nullable = false) {
  if (nullable && value === null) return null
  if (typeof value !== 'string') return fail()
  return value.trim().slice(0, max)
}

function boundedId(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) return fail()
  if (!/^[\p{L}\p{N}_.:@/-]+$/u.test(value)) return fail()
  return value
}

function integer(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) return fail()
  return value
}

function finite(value, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return fail()
  return value
}

function date(value, nullable = false) {
  if (nullable && value === null) return null
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fail()
  return value
}

function time(value) {
  if (value === null) return null
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return fail()
  return value
}

function stringList(value, maxItems, maxText) {
  if (!Array.isArray(value) || value.length > maxItems) return fail()
  return value.map((item) => {
    const result = boundedText(item, maxText)
    if (!result) return fail()
    return result
  })
}

function weekdayList(value) {
  if (!Array.isArray(value) || value.length > 7) return fail()
  return value.map((item) => integer(item, 1, 7))
}

function measureTree(root) {
  const stack = [[root, 0]]
  let nodes = 0
  let textBytes = 0
  const encoder = new TextEncoder()
  while (stack.length) {
    const [value, depth] = stack.pop()
    nodes += 1
    if (nodes > MAX_SNAPSHOT_NODES || depth > MAX_SNAPSHOT_DEPTH) return false
    if (typeof value === 'string') {
      textBytes += encoder.encode(value).byteLength
      if (textBytes > MAX_SNAPSHOT_TEXT_BYTES) return false
    } else if (Array.isArray(value)) {
      for (const item of value) stack.push([item, depth + 1])
    } else if (isRecord(value)) {
      for (const [key, item] of Object.entries(value)) {
        textBytes += encoder.encode(key).byteLength
        stack.push([item, depth + 1])
      }
      if (textBytes > MAX_SNAPSHOT_TEXT_BYTES) return false
    }
  }
  return true
}

const RECOVERY_PHASES = new Set(['acute_withdrawal', 'dopamine_trough', 'pink_cloud', 'steady_maintenance'])
const THERAPY_MODES = new Set(['cbt_dialogue', 'urge_surfing', 'lapse_chain', 'checkin'])
const PATHWAYS = new Set(['conditioned', 'emotional', 'impulsive'])
const CBT_STAGES = new Set(['assessment_agenda', 'socratic_inquiry', 'cognitive_restructuring', 'experiment_barriers', 'consolidation'])
const JITAI_MODULES = new Set(['curbing_cravings', 'tackling_triggers', 'exploring_expectancies'])
const GRCS_DOMAINS = new Set(['illusion_of_control', 'predictive_control', 'interpretive_bias', 'inability_to_stop', 'positive_expectancies'])

function parseSnapshot(snapshot) {
  if (!isRecord(snapshot) || snapshot.v !== 2 || !measureTree(snapshot)) return fail()
  if (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > MAX_SNAPSHOT_BYTES) return fail()

  const now = snapshot.now
  if (!isRecord(now) || !PACING_MODES.has(now.pacing) || !TONES.has(now.tone)) return fail()
  if (!Number.isInteger(now.weekday) || now.weekday < 1 || now.weekday > 7) return fail()

  const { habits, tasks, goals, skills } = snapshot
  if (!Array.isArray(habits) || habits.length > 30) return fail()
  if (!Array.isArray(tasks) || tasks.length > 40) return fail()
  if (!Array.isArray(goals) || goals.length > 20) return fail()
  if (!Array.isArray(skills) || skills.length > 20) return fail()
  if (!Array.isArray(snapshot.mood7d) || snapshot.mood7d.length > 7) return fail()
  if (!Array.isArray(snapshot.memory) || snapshot.memory.length > 40) return fail()

  const completed = snapshot.completedTasks7d
  const recovery = snapshot.recoveryMeta
  const history = snapshot.coachHistory
  if (!isRecord(completed) || !isRecord(recovery) || !isRecord(history)) return fail()
  if (typeof recovery.enabled !== 'boolean' || typeof recovery.hasRiskWindowGap !== 'boolean') return fail()
  if (!Array.isArray(history.acceptedKinds) || !Array.isArray(history.dismissedKinds)) return fail()
  if (history.acceptedKinds.length > 6 || history.dismissedKinds.length > 6) return fail()

  const cleaned = {
    v: 2,
    now: {
      date: date(now.date),
      weekday: integer(now.weekday, 1, 7),
      hour: integer(now.hour, 0, 23),
      pacing: now.pacing,
      tone: now.tone,
    },
    habits: habits.map((item) => {
      if (!isRecord(item) || typeof item.openToday !== 'boolean') return fail()
      const log7d = boundedText(item.log7d, 7)
      if (!/^[dmxf.]*$/.test(log7d)) return fail()
      return {
        id: boundedId(item.id),
        title: boundedText(item.title, 100),
        mini: boundedText(item.mini, 80),
        days: weekdayList(item.days),
        weeklyTarget: item.weeklyTarget === null ? null : integer(item.weeklyTarget, 0, 7),
        time: time(item.time),
        anchor: boundedText(item.anchor, 100, true),
        fallback: boundedText(item.fallback, 100, true),
        openToday: item.openToday,
        level: integer(item.level, 0, 100),
        maxLevel: integer(item.maxLevel, 0, 100),
        log7d,
        actualHour: item.actualHour === null ? null : integer(item.actualHour, 0, 23),
        miniRate14d: item.miniRate14d === null ? null : integer(item.miniRate14d, 0, 100),
      }
    }),
    tasks: tasks.map((item) => {
      if (!isRecord(item)) return fail()
      return {
        id: boundedId(item.id),
        title: boundedText(item.title, 120),
        date: date(item.date, true),
        time: time(item.time),
        durationMin: item.durationMin === null ? null : integer(item.durationMin, 0, 1440),
        priority: integer(item.priority, 1, 3),
        postponedCount: integer(item.postponedCount, 0, 10000),
        goalId: item.goalId === null ? null : boundedId(item.goalId),
        ...(item.practiceKey !== undefined
          ? { practiceKey: item.practiceKey === null ? null : boundedText(item.practiceKey, 40) }
          : {}),
      }
    }),
    completedTasks7d: {
      count: integer(completed.count, 0, 100000),
      recentTitles: stringList(completed.recentTitles, 3, 60),
    },
    goals: goals.map((item) => {
      if (!isRecord(item) || typeof item.hasHabit !== 'boolean' || typeof item.hasSkill !== 'boolean') return fail()
      return {
        id: boundedId(item.id),
        title: boundedText(item.title, 100),
        why: boundedText(item.why, 160, true),
        targetDate: date(item.targetDate, true),
        hasHabit: item.hasHabit,
        hasSkill: item.hasSkill,
        openTasksCount: integer(item.openTasksCount, 0, 10000),
        nextMilestone: boundedText(item.nextMilestone, 100, true),
      }
    }),
    skills: skills.map((item) => {
      if (!isRecord(item) || !SKILL_KINDS.has(item.kind)) return fail()
      return {
        id: boundedId(item.id),
        kind: item.kind,
        title: boundedText(item.title, 100),
        goal: boundedText(item.goal, 160),
        baseMinutes: integer(item.baseMinutes, 0, 1440),
        days: weekdayList(item.days),
        stageWeeks: integer(item.stageWeeks, 0, 52),
        minutes: integer(item.minutes, 0, 1440),
        sessions7d: integer(item.sessions7d, 0, 1000),
        lastFocus: boundedText(item.lastFocus, 100, true),
        lastRating: item.lastRating === null ? null : finite(item.lastRating, 0, 10),
      }
    }),
    mood7d: snapshot.mood7d.map((item) => {
      if (!isRecord(item)) return fail()
      return {
        date: date(item.date),
        mood: finite(item.mood, 1, 5),
        ...(item.energy !== undefined ? { energy: integer(item.energy, 1, 5) } : {}),
        ...(item.stress !== undefined ? { stress: integer(item.stress, 1, 5) } : {}),
      }
    }),
    recoveryMeta: {
      enabled: recovery.enabled,
      riskWindowHourToday:
        recovery.riskWindowHourToday === null ? null : integer(recovery.riskWindowHourToday, 0, 23),
      hasRiskWindowGap: recovery.hasRiskWindowGap,
      ...(recovery.sobrietyDays !== undefined
        ? { sobrietyDays: recovery.sobrietyDays === null ? null : integer(recovery.sobrietyDays, 0, 36500) }
        : {}),
      ...(recovery.bestCleanDays !== undefined ? { bestCleanDays: integer(recovery.bestCleanDays, 0, 36500) } : {}),
      ...(recovery.lastRelapseDaysAgo !== undefined
        ? { lastRelapseDaysAgo: recovery.lastRelapseDaysAgo === null ? null : integer(recovery.lastRelapseDaysAgo, 0, 36500) }
        : {}),
      ...(recovery.recoveryPhase !== undefined
        ? { recoveryPhase: recovery.recoveryPhase === null ? null : RECOVERY_PHASES.has(recovery.recoveryPhase) ? recovery.recoveryPhase : fail() }
        : {}),
    },
    coachHistory: {
      acceptedKinds: stringList(history.acceptedKinds, 6, 40),
      dismissedKinds: stringList(history.dismissedKinds, 6, 40),
    },
    memory: snapshot.memory.map((item) => {
      if (!isRecord(item) || !MEMORY_CATEGORIES.has(item.category)) return fail()
      return {
        id: boundedId(item.id),
        category: item.category,
        text: boundedText(item.text, 160),
        ...(item.evidenceCount === undefined ? {} : { evidenceCount: integer(item.evidenceCount, 1, 100000) }),
        ...(typeof item.reasoning === 'string' && item.reasoning.trim() ? { reasoning: boundedText(item.reasoning, 160) } : {}),
      }
    }),
  }

  if (snapshot.psychology !== undefined) {
    const p = snapshot.psychology
    if (!isRecord(p)) return fail()
    const nullableDays = (v) => (v === null || v === undefined ? null : integer(v, 0, 10000))
    let practiceCadence
    if (p.practiceCadence !== undefined) {
      if (!isRecord(p.practiceCadence)) return fail()
      practiceCadence = {
        casinoDaysAgo: nullableDays(p.practiceCadence.casinoDaysAgo),
        distortionsDaysAgo: nullableDays(p.practiceCadence.distortionsDaysAgo),
        ...(p.practiceCadence.logicDaysAgo !== undefined
          ? { logicDaysAgo: nullableDays(p.practiceCadence.logicDaysAgo) }
          : {}),
        thoughtDaysAgo: nullableDays(p.practiceCadence.thoughtDaysAgo),
        haltDaysAgo: nullableDays(p.practiceCadence.haltDaysAgo),
        safetyDaysAgo: nullableDays(p.practiceCadence.safetyDaysAgo),
        urges7d: integer(p.practiceCadence.urges7d ?? 0, 0, 10000),
      }
    }
    cleaned.psychology = {
      topDistortions: stringList(p.topDistortions, 8, 40),
      contradictions: stringList(p.contradictions, 8, 40),
      recommendedTactic: boundedText(p.recommendedTactic, 50),
      copingCardsCount: integer(p.copingCardsCount, 0, 10000),
      recentThoughtsCount: integer(p.recentThoughtsCount, 0, 10000),
      ...(p.duePractices !== undefined ? { duePractices: stringList(p.duePractices, 7, 40) } : {}),
      ...(practiceCadence ? { practiceCadence } : {}),
    }
  }
  return cleaned
}

export function parseChatSnapshot(snapshot) {
  try {
    return parseSnapshot(snapshot)
  } catch {
    return null
  }
}

export function parseClinicalContext(raw) {
  try {
    if (!isRecord(raw) || raw.v !== 1 || !measureTree(raw)) return null
    if (!THERAPY_MODES.has(raw.mode) || !CBT_STAGES.has(raw.cbtStage) || !JITAI_MODULES.has(raw.jitaiModule) || !PATHWAYS.has(raw.pathway)) {
      return null
    }
    const pillars = isRecord(raw.recoveryPillars) ? raw.recoveryPillars : null
    const form = isRecord(raw.formulation) ? raw.formulation : null
    const res = isRecord(raw.resilience) ? raw.resilience : null
    if (!pillars || !form || !res) return null

    const safeText = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
    const safeList = (arr, maxItems, maxLen) =>
      Array.isArray(arr)
        ? arr.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, maxLen)).slice(0, maxItems)
        : []

    return {
      v: 1,
      mode: raw.mode,
      cbtStage: raw.cbtStage,
      jitaiModule: raw.jitaiModule,
      pathway: raw.pathway,
      responseBudget: {
        maxSentencesHint: Number.isInteger(raw.responseBudget?.maxSentencesHint) ? Math.min(20, Math.max(2, raw.responseBudget.maxSentencesHint)) : 10,
        preferInteractiveWidget: Boolean(raw.responseBudget?.preferInteractiveWidget),
      },
      resilience: {
        cleanDays: Number.isFinite(res.cleanDays) ? Math.max(0, Math.round(res.cleanDays)) : 0,
        totalDays: Number.isFinite(res.totalDays) ? Math.max(0, Math.round(res.totalDays)) : 0,
        ratioPct: Number.isFinite(res.ratioPct) ? Math.max(0, Math.min(100, Number(res.ratioPct))) : 100,
        hasLapseHistory: Boolean(res.hasLapseHistory),
      },
      latestGsas: isRecord(raw.latestGsas) && typeof raw.latestGsas.date === 'string' && Number.isFinite(raw.latestGsas.score)
        ? {
            date: raw.latestGsas.date.slice(0, 16),
            score: Math.max(0, Math.min(48, Math.round(raw.latestGsas.score))),
            delta: typeof raw.latestGsas.delta === 'number' && Number.isFinite(raw.latestGsas.delta) ? Math.round(raw.latestGsas.delta) : null,
          }
        : null,
      topCdTargets: Array.isArray(raw.topCdTargets)
        ? raw.topCdTargets.slice(0, 5).filter(isRecord).map((t) => ({
            distortionId: safeText(t.distortionId, 48),
            grcsDomain: GRCS_DOMAINS.has(t.grcsDomain) ? t.grcsDomain : 'positive_expectancies',
            priorityScore: Number.isFinite(t.priorityScore) ? Number(t.priorityScore) : 0,
            frequency: Number.isFinite(t.frequency) ? Math.round(t.frequency) : 1,
            severity: Number.isFinite(t.severity) ? Math.round(t.severity) : 3,
            triggerQuote: safeText(t.triggerQuote, 140),
            bestTechnique: typeof t.bestTechnique === 'string' ? t.bestTechnique.slice(0, 60) : null,
            avgConvictionDrop: typeof t.avgConvictionDrop === 'number' ? Math.round(t.avgConvictionDrop) : null,
          }))
        : [],
      recoveryPillars: {
        sobrietyDays: typeof pillars.sobrietyDays === 'number' ? Math.max(0, Math.round(pillars.sobrietyDays)) : null,
        bestCleanDays: typeof pillars.bestCleanDays === 'number' ? Math.max(0, Math.round(pillars.bestCleanDays)) : 0,
        lastRelapseDaysAgo: typeof pillars.lastRelapseDaysAgo === 'number' ? Math.max(0, Math.round(pillars.lastRelapseDaysAgo)) : null,
        recoveryPhase: typeof pillars.recoveryPhase === 'string' ? pillars.recoveryPhase.slice(0, 40) : null,
        values: safeList(pillars.values, 10, 120),
        triggers: safeList(pillars.triggers, 12, 120),
        warningSigns: safeList(pillars.warningSigns, 12, 120),
        barriers: safeList(pillars.barriers, 12, 120),
        copingCards: Array.isArray(pillars.copingCards)
          ? pillars.copingCards.slice(0, 12).filter(isRecord).map((c) => ({
              id: safeText(c.id, 128),
              title: safeText(c.title, 80),
              trigger: safeText(c.trigger, 120),
              thought: safeText(c.thought, 140),
              action: safeText(c.action, 140),
              timesUsed: Number.isFinite(c.timesUsed) ? Math.round(c.timesUsed) : 0,
              helpfulCount: Number.isFinite(c.helpfulCount) ? Math.round(c.helpfulCount) : 0,
            })).filter((c) => c.id.length > 0)
          : [],
      },
      formulation: {
        stageOfChange: safeText(form.stageOfChange, 32),
        coreBeliefs: Array.isArray(form.coreBeliefs)
          ? form.coreBeliefs.slice(0, 10).filter(isRecord).map((b) => ({
              id: safeText(b.id, 128),
              statement: safeText(b.statement, 160),
              reframe: typeof b.reframe === 'string' ? b.reframe.slice(0, 180) : null,
              convictionPct: Number.isFinite(b.convictionPct) ? Math.round(b.convictionPct) : 50,
              resolved: Boolean(b.resolved),
            }))
          : [],
        intermediateRules: Array.isArray(form.intermediateRules)
          ? form.intermediateRules.slice(0, 10).filter(isRecord).map((r) => ({
              id: safeText(r.id, 128),
              assumption: safeText(r.assumption, 160),
              alternative: typeof r.alternative === 'string' ? r.alternative.slice(0, 180) : null,
            }))
          : [],
        activeModes: safeList(form.activeModes, 4, 40),
        trainerWeakSpots: safeList(form.trainerWeakSpots, 12, 48),
        openExperiments: Array.isArray(form.openExperiments)
          ? form.openExperiments.slice(0, 6).filter(isRecord).map((e) => ({
              id: safeText(e.id, 128),
              hypothesis: safeText(e.hypothesis, 140),
              action: safeText(e.action, 140),
              predictedOutcome: safeText(e.predictedOutcome, 140),
              predictedAnxiety: Number.isFinite(e.predictedAnxiety) ? Math.round(e.predictedAnxiety) : 5,
            }))
          : [],
      },
      recentUrges: Array.isArray(raw.recentUrges)
        ? raw.recentUrges.slice(0, 8).filter(isRecord).map((u) => ({
            date: safeText(u.date, 16),
            hour: typeof u.hour === 'number' ? u.hour : null,
            urge: safeText(u.urge, 140),
            intensity: Number.isFinite(u.intensity) ? Math.round(u.intensity) : 5,
            intensityAfter: typeof u.intensityAfter === 'number' ? Math.round(u.intensityAfter) : null,
            emotion: typeof u.emotion === 'string' ? u.emotion.slice(0, 80) : null,
            triggerCategory: typeof u.triggerCategory === 'string' ? u.triggerCategory.slice(0, 32) : null,
            haltFlags: safeList(u.haltFlags, 4, 24),
            copingUsed: typeof u.copingUsed === 'string' ? u.copingUsed.slice(0, 80) : null,
            outcome: typeof u.outcome === 'string' ? u.outcome.slice(0, 32) : null,
          }))
        : [],
      recentThoughts: Array.isArray(raw.recentThoughts)
        ? raw.recentThoughts.slice(0, 5).filter(isRecord).map((t) => ({
            id: safeText(t.id, 128),
            date: safeText(t.date, 16),
            situation: safeText(t.situation, 180),
            automaticThought: safeText(t.automaticThought, 180),
            emotions: safeText(t.emotions, 100),
            distortions: safeList(t.distortions, 5, 48),
            evidenceFor: safeText(t.evidenceFor, 150),
            evidenceAgainst: safeText(t.evidenceAgainst, 150),
            balancedThought: safeText(t.balancedThought, 180),
            convictionBefore: typeof t.convictionBefore === 'number' ? Math.round(t.convictionBefore) : null,
            convictionAfter: typeof t.convictionAfter === 'number' ? Math.round(t.convictionAfter) : null,
          }))
        : [],
      recentLapses: Array.isArray(raw.recentLapses)
        ? raw.recentLapses.slice(0, 3).filter(isRecord).map((r) => ({
            id: safeText(r.id, 128),
            date: safeText(r.date, 16),
            episodeType: r.episodeType === 'slip' || r.episodeType === 'binge' ? r.episodeType : null,
            whatHappened: safeText(r.whatHappened, 180),
            triggers: safeList(r.triggers, 4, 80),
            thoughts: safeList(r.thoughts, 4, 80),
            chain: safeList(r.chain, 5, 100),
            breakPoint: typeof r.breakPoint === 'string' ? r.breakPoint.slice(0, 140) : null,
            nextTime: safeText(r.nextTime, 140),
          }))
        : [],
      recentReflections: Array.isArray(raw.recentReflections)
        ? raw.recentReflections.slice(0, 5).filter(isRecord).map((r) => ({
            date: safeText(r.date, 16),
            mood: Number.isFinite(r.mood) ? Number(r.mood) : 3,
            energy: typeof r.energy === 'number' ? r.energy : null,
            stress: typeof r.stress === 'number' ? r.stress : null,
            note: safeText(r.note, 180),
          }))
        : [],
      sessionSummaries: Array.isArray(raw.sessionSummaries)
        ? raw.sessionSummaries.slice(0, 4).filter(isRecord).map((s) => ({
            date: safeText(s.date, 16),
            mode: safeText(s.mode, 32),
            title: safeText(s.title, 80),
            summary: safeText(s.summary, 240),
            keyInsights: safeList(s.keyInsights, 3, 120),
          }))
        : [],
    }
  } catch {
    return null
  }
}
