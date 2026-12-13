import type { GrcsDomainId, HaltKey, PracticeKey, UrgeOutcome, UrgeTriggerCategory, Weekday } from '../../../db/types'
import { isDistortionId } from '../distortions'
import type { ChatSnapshotV2, CoachMemoryCategory, CoachMemoryUpdate } from '../chatContext'
import type {
  AiBridgeProposal,
  BarrierLayerKey,
  BridgeAction,
  BridgeDomain,
  BridgeNavigateTarget,
  ChatWidgetSpec,
} from './types'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const CJK_OR_MD_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]|[*#_`]/
const PII_OR_LINK_RE = /(?:https?:\/\/|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\+?\d[\d\s\-()]{8,}\d|\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b)/i
const VALID_PRACTICES = new Set<PracticeKey>([
  'halt',
  'urge',
  'thought',
  'lapse',
  'safety',
  'cognitiveDistortions',
  'casinoDeconstructor',
  'logicTrainer',
])
const VALID_NAV = new Set<BridgeNavigateTarget>([
  '/sos',
  '/recovery?open=thought',
  '/recovery?open=lapse',
  '/recovery?open=halt',
  '/recovery?open=coping',
  '/recovery?open=distortions',
  '/recovery?open=casino',
  '/recovery?open=logic',
  '/recovery?open=safety',
  '/plan',
  '/path',
])
const VALID_MEM_CATS = new Set<CoachMemoryCategory>([
  'like',
  'dislike',
  'character',
  'distortion',
  'pattern',
  'contradiction',
  'tactic',
  'schedule',
  'preference',
  'trigger',
  'strength',
  'goal',
])
const VALID_GRCS_DOMAINS = new Set<GrcsDomainId>([
  'illusion_of_control',
  'predictive_control',
  'interpretive_bias',
  'inability_to_stop',
  'positive_expectancies',
])
const VALID_URGE_CATS = new Set<UrgeTriggerCategory>([
  'boredom',
  'stress',
  'conflict',
  'fatigue',
  'loneliness',
  'financial',
  'cue',
  'celebration',
  'other',
])
const VALID_URGE_OUTCOMES = new Set<UrgeOutcome>(['surf_success', 'delayed', 'lapse'])
const VALID_HALT_KEYS = new Set<HaltKey>(['hungry', 'angry', 'lonely', 'tired'])
const VALID_BARRIER_KEYS = new Set<BarrierLayerKey>([
  'self_exclusion',
  'blocker_app',
  'bank_limit',
  'trusted_contact',
  'promo_unsubscribe',
])

const VALID_COPING_COLORS = new Set(['blue', 'green', 'purple', 'orange', 'pink', 'teal', 'indigo', 'yellow'])
const VALID_COPING_ICONS = new Set([
  'shield-check',
  'heart-handshake',
  'sparkles',
  'waves',
  'wind',
  'sun',
  'leaf',
  'brain',
  'flame',
  'notebook-pen',
])

function inSet<T extends string>(set: ReadonlySet<T>, value: unknown): value is T {
  return typeof value === 'string' && (set as ReadonlySet<string>).has(value)
}

function parseWeekdays(value: unknown): Weekday[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 7) return null
  if (value.some((day) => typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7)) return null
  const days = value as Weekday[]
  return new Set(days).size === days.length ? days : null
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1) return false
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day <= daysInMonth[month - 1]
}

const RU_ENDINGS_RE = /(?:\u0430\u044f|\u044f\u044f|\u043e\u0435|\u0435\u0435|\u0441\u044f|\u0441\u044c|[\u0430\u044f\u043e\u0435\u0438\u044b\u0443\u044e\u044c\u0439])$/g

function isCleanStr(v: unknown, min: number, max: number, bannedWords: readonly string[]): v is string {
  if (typeof v !== 'string') return false
  const t = v.trim()
  if (t.length < min || t.length > max) return false
  if (CJK_OR_MD_RE.test(t) || PII_OR_LINK_RE.test(t)) return false
  const low = t.toLowerCase().replace(/\u0451/g, '\u0435')
  for (const w of bannedWords) {
    const bw = w.trim().toLowerCase().replace(/\u0451/g, '\u0435')
    const stem = bw.replace(RU_ENDINGS_RE, '')
    const needle = stem.length >= 4 ? stem : bw
    if (needle.length >= 3 && low.includes(needle)) return false
  }
  return true
}

function domainOfAction(action: BridgeAction): BridgeDomain {
  switch (action.kind) {
    case "create_task":
    case "split_task":
    case "reschedule_tasks":
    case "update_task":
      return "plan";
    case "mark_mini":
    case "create_habit":
    case "update_habit":
      return "today";
    case "link_goal":
    case "add_skill_cards":
    case "create_goal_plan":
    case "create_skill":
    case "update_goal":
    case "update_skill":
      return "path";
    case "add_recovery_item":
    case "create_coping_card":
    case "update_coping_card":
    case "save_thought_record":
    case "log_urge":
    case "save_lapse_review":
    case "upsert_belief":
    case "create_experiment":
    case "navigate":
      return action.kind === "navigate" && action.to === "/plan" ? "plan" : action.kind === "navigate" && action.to === "/path" ? "path" : "recovery";
  }
}

/**
 * Strictly validate AI-returned chat proposals against snapshot ID allowlists, formats, and safety rules.
 * Drops invalid items gracefully while preserving valid ones (max 3).
 */
export function validateAiProposals(
  raw: unknown,
  snapshot: ChatSnapshotV2 | null,
  bannedWords: readonly string[],
  extraAllowIds?: { copingCardIds?: ReadonlySet<string> },
): AiBridgeProposal[] {
  if (!Array.isArray(raw)) return []

  const habitIds = new Set(snapshot?.habits.map((h) => h.id) ?? [])
  const habitsById = new Map(snapshot?.habits.map((h) => [h.id, h]) ?? [])
  const taskIds = new Set(snapshot?.tasks.map((t) => t.id) ?? [])
  const goalIds = new Set(snapshot?.goals.map((g) => g.id) ?? [])
  const skillIds = new Set(snapshot?.skills.map((s) => s.id) ?? [])
  const skillsById = new Map(snapshot?.skills.map((s) => [s.id, s]) ?? [])
  const copingCardIds = extraAllowIds?.copingCardIds ?? new Set<string>()

  const valid: AiBridgeProposal[] = []

  for (let i = 0; i < raw.length && valid.length < 3; i++) {
    const item = raw[i]
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (!isCleanStr(rec.title, 3, 60, bannedWords)) continue
    if (!isCleanStr(rec.ctaLabel, 2, 30, bannedWords)) continue
    const act = rec.action
    if (!act || typeof act !== 'object') continue
    const a = act as Record<string, unknown>

    let parsed: BridgeAction | null = null

    if (a.kind === 'create_task') {
      if (!isCleanStr(a.title, 2, 70, bannedWords)) continue
      const date = a.date === null || a.date === undefined ? null : isValidDate(a.date) ? a.date : undefined
      if (date === undefined) continue
      const time = a.time === null || a.time === undefined ? null : typeof a.time === 'string' && TIME_RE.test(a.time) ? a.time : undefined
      if (time === undefined) continue
      const goalId = typeof a.goalId === 'string' && goalIds.has(a.goalId) ? a.goalId : null
      const skillId = typeof a.skillId === 'string' && skillIds.has(a.skillId) ? a.skillId : null
      const practiceKey = typeof a.practiceKey === 'string' && VALID_PRACTICES.has(a.practiceKey as PracticeKey)
        ? (a.practiceKey as PracticeKey)
        : null
      const priority: 1 | 2 | 3 = a.priority === 1 || a.priority === 2 || a.priority === 3 ? a.priority : 2
      const durationMin = typeof a.durationMin === 'number' && a.durationMin >= 1 && a.durationMin <= 180 ? Math.round(a.durationMin) : null
      parsed = {
        kind: 'create_task',
        title: a.title.trim(),
        date,
        time,
        durationMin,
        priority,
        goalId,
        skillId,
        practiceKey,
        remind: Boolean(time && a.remind !== false),
      }
    } else if (a.kind === 'split_task') {
      if (typeof a.taskId !== 'string' || !taskIds.has(a.taskId) || !Array.isArray(a.steps)) continue
      const steps: Array<{ title: string; date: string; durationMin?: number }> = []
      for (const st of a.steps.slice(0, 3)) {
        if (!st || typeof st !== 'object') continue
        const s = st as Record<string, unknown>
        if (!isCleanStr(s.title, 2, 65, bannedWords)) continue
        const d = isValidDate(s.date) ? s.date : (snapshot?.now.date ?? '')
        if (!isValidDate(d)) continue
        const dur = typeof s.durationMin === 'number' && s.durationMin >= 1 && s.durationMin <= 60 ? Math.round(s.durationMin) : undefined
        steps.push({ title: s.title.trim(), date: d, ...(dur ? { durationMin: dur } : {}) })
      }
      if (steps.length < 2) continue
      parsed = { kind: 'split_task', taskId: a.taskId, steps }
    } else if (a.kind === 'reschedule_tasks') {
      if (!Array.isArray(a.taskIds) || !isValidDate(a.targetDate)) continue
      const ids = a.taskIds.filter((id): id is string => typeof id === 'string' && taskIds.has(id)).slice(0, 8)
      if (ids.length === 0) continue
      parsed = {
        kind: 'reschedule_tasks',
        taskIds: [...new Set(ids)],
        targetDate: a.targetDate,
        guiltFree: a.guiltFree !== false,
      }
    } else if (a.kind === 'mark_mini') {
      if (!Array.isArray(a.habitIds)) continue
      const ids = a.habitIds.filter((id): id is string => typeof id === 'string' && habitIds.has(id)).slice(0, 6)
      if (ids.length === 0) continue
      parsed = { kind: 'mark_mini', habitIds: [...new Set(ids)] }
    } else if (a.kind === 'create_habit') {
      if (
        !isCleanStr(a.title, 2, 50, bannedWords) ||
        !isCleanStr(a.mini, 2, 70, bannedWords) ||
        !isCleanStr(a.full, 2, 80, bannedWords)
      ) {
        continue
      }
      const anchor = isCleanStr(a.anchor, 2, 65, bannedWords) ? a.anchor.trim() : null
      const fallback = isCleanStr(a.fallback, 2, 70, bannedWords) ? a.fallback.trim() : null
      const time = typeof a.time === 'string' && TIME_RE.test(a.time) ? a.time : null
      const goalId = typeof a.goalId === 'string' && goalIds.has(a.goalId) ? a.goalId : null
      parsed = {
        kind: 'create_habit',
        title: a.title.trim(),
        mini: a.mini.trim(),
        full: a.full.trim(),
        anchor,
        fallback,
        time,
        goalId,
      }
    } else if (a.kind === 'update_habit') {
      if (typeof a.habitId !== 'string' || !habitIds.has(a.habitId) || !a.patch || typeof a.patch !== 'object') continue
      const p = a.patch as Record<string, unknown>
      const allowed = new Set(['title', 'anchor', 'time', 'level', 'fallback', 'obstacle', 'days'])
      if (Object.keys(p).some((key) => !allowed.has(key))) continue
      const patch: Extract<BridgeAction, { kind: 'update_habit' }>['patch'] = {}
      if (p.title !== undefined) {
        if (!isCleanStr(p.title, 2, 50, bannedWords)) continue
        patch.title = p.title.trim()
      }
      if (p.anchor !== undefined) {
        if (p.anchor === null) patch.anchor = null
        else if (isCleanStr(p.anchor, 2, 65, bannedWords)) patch.anchor = p.anchor.trim()
        else continue
      }
      if (p.time !== undefined) {
        if (p.time === null) patch.time = null
        else if (typeof p.time === 'string' && TIME_RE.test(p.time)) patch.time = p.time
        else continue
      }
      const habit = habitsById.get(a.habitId)
      if (p.level !== undefined) {
        if (typeof p.level !== 'number' || !Number.isInteger(p.level) || p.level < 0 || p.level > (habit?.maxLevel ?? 0)) continue
        patch.level = p.level
      }
      if (p.fallback !== undefined) {
        if (p.fallback === null) patch.fallback = null
        else if (isCleanStr(p.fallback, 2, 70, bannedWords)) patch.fallback = p.fallback.trim()
        else continue
      }
      if (p.obstacle !== undefined) {
        if (p.obstacle === null) patch.obstacle = null
        else if (isCleanStr(p.obstacle, 2, 70, bannedWords)) patch.obstacle = p.obstacle.trim()
        else continue
      }
      if (p.days !== undefined) {
        const days = parseWeekdays(p.days)
        if (!days || habit?.weeklyTarget) continue
        patch.days = days
      }
      if (Object.keys(patch).length === 0) continue
      parsed = { kind: 'update_habit', habitId: a.habitId, patch }
    } else if (a.kind === 'update_task') {
      if (typeof a.taskId !== 'string' || !taskIds.has(a.taskId) || !a.patch || typeof a.patch !== 'object') continue
      const p = a.patch as Record<string, unknown>
      const allowed = new Set(['title', 'date', 'time', 'durationMin', 'priority', 'goalId'])
      if (Object.keys(p).some((key) => !allowed.has(key))) continue
      const patch: Extract<BridgeAction, { kind: 'update_task' }>['patch'] = {}
      if (p.title !== undefined) {
        if (!isCleanStr(p.title, 2, 70, bannedWords)) continue
        patch.title = p.title.trim()
      }
      if (p.date !== undefined) {
        if (p.date === null) patch.date = null
        else if (isValidDate(p.date)) patch.date = p.date
        else continue
      }
      if (p.time !== undefined) {
        if (p.time === null) patch.time = null
        else if (typeof p.time === 'string' && TIME_RE.test(p.time)) patch.time = p.time
        else continue
      }
      if (p.durationMin !== undefined) {
        if (p.durationMin === null) patch.durationMin = null
        else if (typeof p.durationMin === 'number' && Number.isInteger(p.durationMin) && p.durationMin >= 1 && p.durationMin <= 180) patch.durationMin = p.durationMin
        else continue
      }
      if (p.priority !== undefined) {
        if (p.priority !== 1 && p.priority !== 2 && p.priority !== 3) continue
        patch.priority = p.priority
      }
      if (p.goalId !== undefined) {
        if (p.goalId === null) patch.goalId = null
        else if (typeof p.goalId === 'string' && goalIds.has(p.goalId)) patch.goalId = p.goalId
        else continue
      }
      if (Object.keys(patch).length === 0) continue
      parsed = { kind: 'update_task', taskId: a.taskId, patch }
    } else if (a.kind === 'update_goal') {
      if (typeof a.goalId !== 'string' || !goalIds.has(a.goalId) || !a.patch || typeof a.patch !== 'object') continue
      const p = a.patch as Record<string, unknown>
      const allowed = new Set(['title', 'why', 'targetDate'])
      if (Object.keys(p).some((key) => !allowed.has(key))) continue
      const patch: Extract<BridgeAction, { kind: 'update_goal' }>['patch'] = {}
      if (p.title !== undefined) {
        if (!isCleanStr(p.title, 2, 70, bannedWords)) continue
        patch.title = p.title.trim()
      }
      if (p.why !== undefined) {
        if (p.why === null) patch.why = null
        else if (isCleanStr(p.why, 2, 160, bannedWords)) patch.why = p.why.trim()
        else continue
      }
      if (p.targetDate !== undefined) {
        if (p.targetDate === null) patch.targetDate = null
        else if (isValidDate(p.targetDate)) patch.targetDate = p.targetDate
        else continue
      }
      if (Object.keys(patch).length === 0) continue
      parsed = { kind: 'update_goal', goalId: a.goalId, patch }
    } else if (a.kind === "create_skill") {
      if (!isCleanStr(a.title, 2, 70, bannedWords))
        continue;
      const hasGoal = typeof a.goal === "string" && a.goal.trim().length > 0;
      if (hasGoal && !isCleanStr(a.goal, 2, 160, bannedWords))
        continue;
      const goal = hasGoal && typeof a.goal === 'string' ? a.goal.trim() : "";
      const skillKind = a.skillKind === "hobby" ? "hobby" : "skill";
      const startLevel = typeof a.startLevel === "number" && Number.isInteger(a.startLevel) && a.startLevel >= 1 && a.startLevel <= 5 ? a.startLevel : 1;
      const minutesPerSession = typeof a.minutesPerSession === "number" && Number.isInteger(a.minutesPerSession) && a.minutesPerSession >= 5 && a.minutesPerSession <= 120 ? a.minutesPerSession : 15;
      const days = parseWeekdays(a.days) ?? [1, 3, 5];
      const stageWeeks = skillKind === "hobby" ? 3 : typeof a.stageWeeks === "number" && Number.isInteger(a.stageWeeks) && a.stageWeeks >= 2 && a.stageWeeks <= 4 ? a.stageWeeks : 3;
      const goalId = typeof a.goalId === "string" && goalIds.has(a.goalId) ? a.goalId : null;
      const cards: Array<{ front: string; back: string }> = [];
      if (Array.isArray(a.cards)) {
        for (const c of a.cards.slice(0, 4)) {
          if (!c || typeof c !== "object")
            continue;
          const cr = c as Record<string, unknown>;
          if (!isCleanStr(cr.front, 2, 140, bannedWords) || !isCleanStr(cr.back, 2, 140, bannedWords))
            continue;
          cards.push({ front: cr.front.trim(), back: cr.back.trim() });
        }
      }
      parsed = { kind: "create_skill", skillKind, title: a.title.trim(), goal, startLevel, minutesPerSession, days, stageWeeks, goalId, cards }
    } else if (a.kind === "update_skill") {
      if (typeof a.skillId !== "string" || !skillIds.has(a.skillId) || !a.patch || typeof a.patch !== "object") continue
      const p = a.patch as Record<string, unknown>;
      const allowed = new Set(["title", "goal", "days", "minutesPerSession", "stageWeeks"]);
      if (Object.keys(p).some((key) => !allowed.has(key)))
        continue;
      const patch: Extract<BridgeAction, { kind: 'update_skill' }>['patch'] = {};
      if (p.title !== undefined) {
        if (!isCleanStr(p.title, 2, 70, bannedWords))
          continue;
        patch.title = p.title.trim();
      }
      if (p.goal !== undefined) {
        if (!isCleanStr(p.goal, 2, 160, bannedWords))
          continue;
        patch.goal = p.goal.trim();
      }
      if (p.days !== undefined) {
        const days = parseWeekdays(p.days);
        if (!days)
          continue;
        patch.days = days;
      }
      if (p.minutesPerSession !== undefined) {
        if (typeof p.minutesPerSession !== "number" || !Number.isInteger(p.minutesPerSession) || p.minutesPerSession < 5 || p.minutesPerSession > 180)
          continue;
        patch.minutesPerSession = p.minutesPerSession;
      }
      if (p.stageWeeks !== undefined) {
        if (typeof p.stageWeeks !== "number" || !Number.isInteger(p.stageWeeks) || p.stageWeeks < 2 || p.stageWeeks > 4)
          continue;
        if (skillsById.get(a.skillId)?.kind === "hobby" && p.stageWeeks !== 3)
          continue;
        patch.stageWeeks = p.stageWeeks;
      }
      if (Object.keys(patch).length === 0)
        continue;
      parsed = { kind: "update_skill", skillId: a.skillId, patch }
    } else if (a.kind === "link_goal") {
      if (typeof a.goalId !== "string" || !goalIds.has(a.goalId)) continue
      const habitId = typeof a.habitId === "string" && habitIds.has(a.habitId) ? a.habitId : undefined;
      const skillId = typeof a.skillId === "string" && skillIds.has(a.skillId) ? a.skillId : undefined;
      if (!habitId && !skillId) continue
      parsed = { kind: "link_goal", goalId: a.goalId, ...habitId ? { habitId } : {}, ...skillId ? { skillId } : {} }
    } else if (a.kind === "add_skill_cards") {
      if (typeof a.skillId !== "string" || !skillIds.has(a.skillId) || !Array.isArray(a.cards)) continue
      const cards: Array<{ front: string; back: string }> = [];
      for (const c of a.cards.slice(0, 5)) {
        if (!c || typeof c !== "object")
          continue;
        const cr = c as Record<string, unknown>;
        if (!isCleanStr(cr.front, 2, 95, bannedWords) || !isCleanStr(cr.back, 2, 140, bannedWords))
          continue;
        cards.push({ front: cr.front.trim(), back: cr.back.trim() });
      }
      if (cards.length === 0)
        continue;
      parsed = { kind: "add_skill_cards", skillId: a.skillId, cards }
    } else if (a.kind === "add_recovery_item") {
      const field = a.field;
      if (field !== "values" && field !== "barriers" && field !== "triggers" && field !== "warningSigns")
        continue;
      if (!isCleanStr(a.text, 3, 110, bannedWords))
        continue;
      parsed = {
        kind: "add_recovery_item",
        field,
        text: a.text.trim(),
      }
    } else if (a.kind === "save_thought_record") {
      if (!isCleanStr(a.situation, 2, 220, bannedWords) || !isCleanStr(a.automaticThought, 2, 220, bannedWords) || !isCleanStr(a.balancedThought, 2, 240, bannedWords)) {
        continue;
      }
      const emotions = isCleanStr(a.emotions, 2, 120, bannedWords) ? a.emotions.trim() : "";
      const distortions = Array.isArray(a.distortions) ? a.distortions.filter((d): d is string => typeof d === "string" && isDistortionId(d)).slice(0, 4) : [];
      const grcsDomain = inSet(VALID_GRCS_DOMAINS, a.grcsDomain) ? a.grcsDomain : null;
      const evidenceFor = isCleanStr(a.evidenceFor, 2, 180, bannedWords) ? a.evidenceFor.trim() : "";
      const evidenceAgainst = isCleanStr(a.evidenceAgainst, 2, 180, bannedWords) ? a.evidenceAgainst.trim() : "";
      const actionText = isCleanStr(a.action, 2, 140, bannedWords) ? a.action.trim() : "";
      const convictionBefore = typeof a.convictionBefore === "number" && Number.isFinite(a.convictionBefore) ? Math.max(0, Math.min(100, Math.round(a.convictionBefore))) : undefined;
      const convictionAfter = typeof a.convictionAfter === "number" && Number.isFinite(a.convictionAfter) ? Math.max(0, Math.min(100, Math.round(a.convictionAfter))) : undefined;
      parsed = {
        kind: "save_thought_record",
        situation: a.situation.trim(),
        automaticThought: a.automaticThought.trim(),
        emotions,
        ...(distortions.length > 0 ? { distortions } : {}),
        ...grcsDomain ? { grcsDomain } : {},
        ...evidenceFor ? { evidenceFor } : {},
        ...evidenceAgainst ? { evidenceAgainst } : {},
        balancedThought: a.balancedThought.trim(),
        ...actionText ? { action: actionText } : {},
        ...convictionBefore !== undefined ? { convictionBefore } : {},
        ...convictionAfter !== undefined ? { convictionAfter } : {},
      }
    } else if (a.kind === "log_urge") {
      if (!isCleanStr(a.urge, 2, 160, bannedWords))
        continue;
      if (typeof a.intensity !== "number" || !Number.isFinite(a.intensity))
        continue;
      const intensity = Math.max(1, Math.min(10, Math.round(a.intensity)));
      const intensityAfter = typeof a.intensityAfter === "number" && Number.isFinite(a.intensityAfter) ? Math.max(1, Math.min(10, Math.round(a.intensityAfter))) : null;
      const emotion = isCleanStr(a.emotion, 2, 80, bannedWords) ? a.emotion.trim() : null;
      const triggerCategory = inSet(VALID_URGE_CATS, a.triggerCategory) ? a.triggerCategory : null;
      const haltFlags = Array.isArray(a.haltFlags) ? a.haltFlags.filter((h): h is HaltKey => inSet(VALID_HALT_KEYS, h)).slice(0, 4) : undefined;
      const copingUsed = isCleanStr(a.copingUsed, 2, 100, bannedWords) ? a.copingUsed.trim() : null;
      const outcome = inSet(VALID_URGE_OUTCOMES, a.outcome) ? a.outcome : null;
      parsed = {
        kind: "log_urge",
        urge: a.urge.trim(),
        intensity,
        intensityAfter,
        emotion,
        triggerCategory,
        ...(haltFlags && haltFlags.length > 0 ? { haltFlags } : {}),
        copingUsed,
        outcome,
      }
    } else if (a.kind === "save_lapse_review") {
      if (!isCleanStr(a.whatHappened, 2, 220, bannedWords) || !isCleanStr(a.nextTime, 2, 180, bannedWords)) continue
      const cleanArr = (arr: unknown, maxItems: number, maxLen: number): string[] =>
        Array.isArray(arr)
          ? arr.filter((x): x is string => isCleanStr(x, 2, maxLen, bannedWords)).map((x) => x.trim()).slice(0, maxItems)
          : [];
      const date = isValidDate(a.date) ? a.date : null;
      const triggers = cleanArr(a.triggers, 4, 80);
      const thoughts = cleanArr(a.thoughts, 4, 100);
      const feelings = cleanArr(a.feelings, 4, 80);
      const whatHelped = cleanArr(a.whatHelped, 4, 100);
      const chain = cleanArr(a.chain, 5, 110);
      const breakPoint = isCleanStr(a.breakPoint, 2, 150, bannedWords) ? a.breakPoint.trim() : undefined;
      const episodeType = a.episodeType === "slip" || a.episodeType === "binge" ? a.episodeType : undefined;
      parsed = {
        kind: "save_lapse_review",
        date,
        whatHappened: a.whatHappened.trim(),
        triggers,
        thoughts,
        feelings,
        ...(whatHelped.length > 0 ? { whatHelped } : {}),
        nextTime: a.nextTime.trim(),
        ...chain.length > 0 ? { chain } : {},
        ...breakPoint ? { breakPoint } : {},
        ...episodeType ? { episodeType } : {},
      }
    } else if (a.kind === "upsert_belief") {
      const beliefKind = a.beliefKind === "core" || a.beliefKind === "rule" ? a.beliefKind : null;
      if (!beliefKind || !isCleanStr(a.statement, 4, 180, bannedWords))
        continue;
      const reframe = isCleanStr(a.reframe, 4, 220, bannedWords) ? a.reframe.trim() : null;
      const convictionPct = typeof a.convictionPct === "number" && Number.isFinite(a.convictionPct) ? Math.max(0, Math.min(100, Math.round(a.convictionPct))) : undefined;
      parsed = {
        kind: "upsert_belief",
        beliefKind,
        statement: a.statement.trim(),
        reframe,
        ...convictionPct !== undefined ? { convictionPct } : {},
      }
    } else if (a.kind === "create_experiment") {
      if (!isCleanStr(a.hypothesis, 4, 160, bannedWords) || !isCleanStr(a.action, 4, 160, bannedWords) || !isCleanStr(a.predictedOutcome, 2, 160, bannedWords)) {
        continue;
      }
      const predictedAnxiety = typeof a.predictedAnxiety === "number" && Number.isFinite(a.predictedAnxiety) ? Math.max(0, Math.min(10, Math.round(a.predictedAnxiety))) : 5;
      const taskDate = isValidDate(a.taskDate) ? a.taskDate : null;
      parsed = { kind: "create_experiment", hypothesis: a.hypothesis.trim(), action: a.action.trim(), predictedOutcome: a.predictedOutcome.trim(), predictedAnxiety, taskDate }
    } else if (a.kind === "update_coping_card") {
      if (typeof a.cardId !== "string" || !copingCardIds.has(a.cardId) || !a.patch || typeof a.patch !== "object")
        continue;
      const p = a.patch as Record<string, unknown>;
      const patch: Extract<BridgeAction, { kind: 'update_coping_card' }>['patch'] = {};
      if (p.title !== undefined && isCleanStr(p.title, 2, 60, bannedWords))
        patch.title = p.title.trim();
      if (p.trigger !== undefined && isCleanStr(p.trigger, 2, 120, bannedWords))
        patch.trigger = p.trigger.trim();
      if (p.thought !== undefined && isCleanStr(p.thought, 2, 180, bannedWords))
        patch.thought = p.thought.trim();
      if (p.action !== undefined && isCleanStr(p.action, 2, 140, bannedWords))
        patch.action = p.action.trim();
      if (Object.keys(patch).length === 0)
        continue;
      parsed = {
        kind: "update_coping_card",
        cardId: a.cardId,
        patch,
      }
    } else if (a.kind === "create_goal_plan") {
      if (!isCleanStr(a.title, 2, 70, bannedWords))
        continue;
      const dupGoal = snapshot?.goals.some((g) => g.title.trim().toLowerCase() === String(a.title).trim().toLowerCase());
      if (dupGoal || !Array.isArray(a.tasks))
        continue;
      const why = isCleanStr(a.why, 2, 160, bannedWords) ? a.why.trim() : null;
      const targetDate = isValidDate(a.targetDate) ? a.targetDate : null;
      const milestones: string[] = [];
      if (Array.isArray(a.milestones)) {
        for (const m of a.milestones.slice(0, 5)) {
          if (isCleanStr(m, 2, 70, bannedWords))
            milestones.push(m.trim());
        }
      }
      const tasks: Extract<BridgeAction, { kind: 'create_goal_plan' }>['tasks'] = [];
      for (const t of a.tasks.slice(0, 5)) {
        if (!t || typeof t !== "object")
          continue;
        const tr = t as Record<string, unknown>;
        if (!isCleanStr(tr.title, 2, 70, bannedWords))
          continue;
        const date = tr.date === null || tr.date === undefined ? null : isValidDate(tr.date) ? tr.date : undefined;
        if (date === undefined)
          continue;
        const time = tr.time === null || tr.time === undefined ? null : typeof tr.time === "string" && TIME_RE.test(tr.time) ? tr.time : undefined;
        if (time === undefined)
          continue;
        const durationMin = typeof tr.durationMin === "number" && tr.durationMin >= 1 && tr.durationMin <= 180 ? Math.round(tr.durationMin) : null;
        const priority: 1 | 2 | 3 = tr.priority === 1 || tr.priority === 2 || tr.priority === 3 ? tr.priority : 2;
        tasks.push({ title: tr.title.trim(), date, time, durationMin, priority });
      }
      if (tasks.length === 0)
        continue;
      parsed = {
        kind: "create_goal_plan",
        title: a.title.trim(),
        why,
        targetDate,
        ...milestones.length > 0 ? { milestones } : {},
        tasks,
      }
    } else if (a.kind === "create_coping_card") {
      if (!isCleanStr(a.title, 2, 60, bannedWords) || !isCleanStr(a.trigger, 2, 120, bannedWords) || !isCleanStr(a.thought, 2, 180, bannedWords) || !isCleanStr(a.action, 2, 140, bannedWords)) {
        continue;
      }
      const color = typeof a.color === "string" && VALID_COPING_COLORS.has(a.color) ? a.color : "blue";
      const rawIcon = a.icon === "shield" ? "shield-check" : a.icon;
      const icon = typeof rawIcon === "string" && VALID_COPING_ICONS.has(rawIcon) ? rawIcon : "shield-check";
      parsed = {
        kind: "create_coping_card",
        title: a.title.trim(),
        trigger: a.trigger.trim(),
        thought: a.thought.trim(),
        action: a.action.trim(),
        color,
        icon
      };
    } else if (a.kind === "navigate") {
      if (!inSet(VALID_NAV, a.to))
        continue;
      parsed = { kind: "navigate", to: a.to };
    }

    if (parsed) {
      valid.push({
        id: `ai:${parsed.kind}:${i}`,
        domain: domainOfAction(parsed),
        title: rec.title.trim(),
        ctaLabel: rec.ctaLabel.trim(),
        action: parsed,
      })
    }
  }

  return valid
}

/** Validate optional durable memory note returned by Coach Chat V2. */
export function validateMemoryNote(
  raw: unknown,
  existingTexts: readonly string[],
  bannedWords: readonly string[],
): { category: CoachMemoryCategory; text: string } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.category !== 'string' || !VALID_MEM_CATS.has(r.category as CoachMemoryCategory)) return null
  if (!isCleanStr(r.text, 8, 140, bannedWords)) return null

  const clean = r.text.trim().replace(/\s+/g, ' ')
  const norm = clean.toLowerCase().replace(/\u0451/g, '\u0435')
  for (const existing of existingTexts) {
    const exNorm = existing.trim().toLowerCase().replace(/\u0451/g, '\u0435')
    if (exNorm === norm || exNorm.includes(norm) || norm.includes(exNorm)) {
      return null
    }
  }

  return { category: r.category as CoachMemoryCategory, text: clean }
}

/** Validate up to 3 structured Coach memory updates (add, replace, contradict). */
export function validateMemoryUpdates(
  raw: unknown,
  existingIds: ReadonlySet<string>,
  existingTexts: readonly string[],
  bannedWords: readonly string[],
): CoachMemoryUpdate[] {
  if (!Array.isArray(raw)) return []
  const out: CoachMemoryUpdate[] = []
  const seenNorms = existingTexts.map((t) => t.trim().toLowerCase().replace(/\u0451/g, '\u0435'))

  for (const item of raw) {
    if (out.length >= 3) break
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.category !== 'string' || !VALID_MEM_CATS.has(r.category as CoachMemoryCategory)) continue
    if (!isCleanStr(r.text, 8, 140, bannedWords)) continue

    const clean = r.text.trim().replace(/\s+/g, ' ')
    const norm = clean.toLowerCase().replace(/\u0451/g, '\u0435')

    let op: 'add' | 'replace' | 'contradict' =
      r.op === 'replace' || r.op === 'contradict' ? r.op : 'add'
    const validTarget =
      typeof r.targetId === 'string' && existingIds.has(r.targetId) ? r.targetId : undefined

    if ((op === 'replace' || op === 'contradict') && !validTarget) {
      op = 'add'
    }

    if (op === 'add') {
      const isDup = seenNorms.some((ex) => ex === norm || ex.includes(norm) || norm.includes(ex))
      if (isDup) continue
    }
    seenNorms.push(norm)

    const reasoning = isCleanStr(r.reasoning, 4, 160, bannedWords)
      ? r.reasoning.trim().replace(/\s+/g, ' ')
      : undefined

    out.push({
      op,
      category: r.category as CoachMemoryCategory,
      text: clean,
      ...(reasoning ? { reasoning } : {}),
      ...(validTarget ? { targetId: validTarget } : {}),
    })
  }

  return out
}

/** Validate up to 1 declarative Generative UI widget returned inside a CBT chat turn. */
export function validateChatWidgets(raw: unknown, bannedWords: readonly string[]): ChatWidgetSpec[] {
  if (!Array.isArray(raw)) return []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const w = item as Record<string, unknown>

    if (w.kind === 'reframe_slider') {
      if (
        !isCleanStr(w.automaticThought, 3, 220, bannedWords) ||
        !isCleanStr(w.balancedThought, 3, 240, bannedWords)
      ) {
        continue
      }
      const situation = isCleanStr(w.situation, 2, 200, bannedWords) ? w.situation.trim() : ''
      const emotions = isCleanStr(w.emotions, 2, 120, bannedWords) ? w.emotions.trim() : ''
      const grcsDomain: GrcsDomainId =
        typeof w.grcsDomain === 'string' && VALID_GRCS_DOMAINS.has(w.grcsDomain as GrcsDomainId)
          ? (w.grcsDomain as GrcsDomainId)
          : 'positive_expectancies'
      const distortions = Array.isArray(w.distortions)
        ? w.distortions.filter((d): d is string => typeof d === 'string' && isDistortionId(d)).slice(0, 4)
        : []
      const action = isCleanStr(w.action, 2, 140, bannedWords) ? w.action.trim() : ''
      const initialConviction =
        typeof w.initialConviction === 'number' && Number.isFinite(w.initialConviction)
          ? Math.max(10, Math.min(100, Math.round(w.initialConviction)))
          : 75
      return [
        {
          kind: 'reframe_slider',
          situation,
          automaticThought: w.automaticThought.trim(),
          emotions,
          grcsDomain,
          distortions,
          balancedThought: w.balancedThought.trim(),
          action,
          initialConviction,
        },
      ]
    }

    if (w.kind === 'rng_simulator') {
      if (!isCleanStr(w.beliefTested, 3, 160, bannedWords)) continue
      const rtpPct =
        typeof w.rtpPct === 'number' && Number.isFinite(w.rtpPct)
          ? Math.max(70, Math.min(98, Math.round(w.rtpPct)))
          : 95
      return [{ kind: 'rng_simulator', beliefTested: w.beliefTested.trim(), rtpPct }]
    }

    if (w.kind === 'urge_wave') {
      const trigger = isCleanStr(w.trigger, 2, 140, bannedWords) ? w.trigger.trim() : ''
      const initialIntensity =
        typeof w.initialIntensity === 'number' && Number.isFinite(w.initialIntensity)
          ? Math.max(1, Math.min(10, Math.round(w.initialIntensity)))
          : 7
      return [{ kind: 'urge_wave', trigger, initialIntensity }]
    }

    if (w.kind === 'barrier_checklist') {
      const contextNote = isCleanStr(w.contextNote, 2, 160, bannedWords) ? w.contextNote.trim() : ''
      const recommended = Array.isArray(w.recommended)
        ? w.recommended.filter((k): k is BarrierLayerKey => typeof k === 'string' && VALID_BARRIER_KEYS.has(k as BarrierLayerKey))
        : []
      return [
        {
          kind: 'barrier_checklist',
          contextNote,
          recommended: recommended.length > 0 ? [...new Set(recommended)] : ['self_exclusion', 'blocker_app', 'bank_limit'],
        },
      ]
    }
    if (w.kind === "decision_matrix") {
      if (!isCleanStr(w.title, 3, 120, bannedWords))
        continue;
      const rawOptions = Array.isArray(w.options) ? w.options.slice(0, 3) : [];
      const options: Array<{ label: string; upside: string; risk: string }> = [];
      for (const opt of rawOptions) {
        if (!opt || typeof opt !== "object")
          continue;
        const rec = opt as Record<string, unknown>;
        if (!isCleanStr(rec.label, 2, 60, bannedWords) || !isCleanStr(rec.upside, 2, 140, bannedWords) || !isCleanStr(rec.risk, 2, 140, bannedWords)) {
          continue;
        }
        options.push({
          label: rec.label.trim(),
          upside: rec.upside.trim(),
          risk: rec.risk.trim()
        });
      }
      if (options.length < 2)
        continue;
      const premortem = isCleanStr(w.premortem, 3, 180, bannedWords) ? w.premortem.trim() : "";
      const expectedOutcome = isCleanStr(w.expectedOutcome, 3, 180, bannedWords) ? w.expectedOutcome.trim() : "";
      const reviewDays: 14 | 30 = w.reviewDays === 30 ? 30 : 14;
      return [
        {
          kind: "decision_matrix",
          title: w.title.trim(),
          options,
          premortem,
          expectedOutcome,
          reviewDays
        }
      ];
    }
  }
  return []
}
