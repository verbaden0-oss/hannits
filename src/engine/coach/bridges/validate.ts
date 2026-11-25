import type { PracticeKey, Weekday } from '../../../db/types'
import type { ChatSnapshotV2, CoachMemoryCategory, CoachMemoryUpdate } from '../chatContext'
import type { AiBridgeProposal, BridgeAction, BridgeDomain, BridgeNavigateTarget } from './types'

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
    case 'create_task':
    case 'split_task':
    case 'reschedule_tasks':
    case 'update_task':
      return 'plan'
    case 'mark_mini':
    case 'create_habit':
    case 'update_habit':
      return 'today'
    case 'link_goal':
    case 'add_skill_cards':
    case 'create_goal_plan':
    case 'update_goal':
    case 'update_skill':
      return 'path'
    case 'add_recovery_item':
    case 'create_coping_card':
    case 'navigate':
      return action.kind === 'navigate' && action.to === '/plan'
        ? 'plan'
        : action.kind === 'navigate' && action.to === '/path'
          ? 'path'
          : 'recovery'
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
): AiBridgeProposal[] {
  if (!Array.isArray(raw)) return []

  const habitIds = new Set(snapshot?.habits.map((h) => h.id) ?? [])
  const habitsById = new Map(snapshot?.habits.map((h) => [h.id, h]) ?? [])
  const taskIds = new Set(snapshot?.tasks.map((t) => t.id) ?? [])
  const goalIds = new Set(snapshot?.goals.map((g) => g.id) ?? [])
  const skillIds = new Set(snapshot?.skills.map((s) => s.id) ?? [])
  const skillsById = new Map(snapshot?.skills.map((s) => [s.id, s]) ?? [])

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
    } else if (a.kind === 'update_skill') {
      if (typeof a.skillId !== 'string' || !skillIds.has(a.skillId) || !a.patch || typeof a.patch !== 'object') continue
      const p = a.patch as Record<string, unknown>
      const allowed = new Set(['title', 'goal', 'days', 'minutesPerSession', 'stageWeeks'])
      if (Object.keys(p).some((key) => !allowed.has(key))) continue
      const patch: Extract<BridgeAction, { kind: 'update_skill' }>['patch'] = {}
      if (p.title !== undefined) {
        if (!isCleanStr(p.title, 2, 70, bannedWords)) continue
        patch.title = p.title.trim()
      }
      if (p.goal !== undefined) {
        if (!isCleanStr(p.goal, 2, 160, bannedWords)) continue
        patch.goal = p.goal.trim()
      }
      if (p.days !== undefined) {
        const days = parseWeekdays(p.days)
        if (!days) continue
        patch.days = days
      }
      if (p.minutesPerSession !== undefined) {
        if (typeof p.minutesPerSession !== 'number' || !Number.isInteger(p.minutesPerSession) || p.minutesPerSession < 5 || p.minutesPerSession > 180) continue
        patch.minutesPerSession = p.minutesPerSession
      }
      if (p.stageWeeks !== undefined) {
        if (typeof p.stageWeeks !== 'number' || !Number.isInteger(p.stageWeeks) || p.stageWeeks < 2 || p.stageWeeks > 4) continue
        if (skillsById.get(a.skillId)?.kind === 'hobby' && p.stageWeeks !== 3) continue
        patch.stageWeeks = p.stageWeeks
      }
      if (Object.keys(patch).length === 0) continue
      parsed = { kind: 'update_skill', skillId: a.skillId, patch }
    } else if (a.kind === 'link_goal') {
      if (typeof a.goalId !== 'string' || !goalIds.has(a.goalId)) continue
      const habitId = typeof a.habitId === 'string' && habitIds.has(a.habitId) ? a.habitId : undefined
      const skillId = typeof a.skillId === 'string' && skillIds.has(a.skillId) ? a.skillId : undefined
      if (!habitId && !skillId) continue
      parsed = { kind: 'link_goal', goalId: a.goalId, ...(habitId ? { habitId } : {}), ...(skillId ? { skillId } : {}) }
    } else if (a.kind === 'add_skill_cards') {
      if (typeof a.skillId !== 'string' || !skillIds.has(a.skillId) || !Array.isArray(a.cards)) continue
      const cards: Array<{ front: string; back: string }> = []
      for (const c of a.cards.slice(0, 5)) {
        if (!c || typeof c !== 'object') continue
        const cr = c as Record<string, unknown>
        if (!isCleanStr(cr.front, 2, 95, bannedWords) || !isCleanStr(cr.back, 2, 140, bannedWords)) continue
        cards.push({ front: cr.front.trim(), back: cr.back.trim() })
      }
      if (cards.length === 0) continue
      parsed = { kind: 'add_skill_cards', skillId: a.skillId, cards }
    } else if (a.kind === 'add_recovery_item') {
      const field = a.field
      if (field !== 'barriers' && field !== 'triggers' && field !== 'warningSigns') continue
      if (!isCleanStr(a.text, 3, 95, bannedWords)) continue
      parsed = { kind: 'add_recovery_item', field, text: a.text.trim() }
    } else if (a.kind === 'create_goal_plan') {
      if (!isCleanStr(a.title, 2, 70, bannedWords)) continue
      const dupGoal = snapshot?.goals.some(
        (g) => g.title.trim().toLowerCase() === String(a.title).trim().toLowerCase(),
      )
      if (dupGoal || !Array.isArray(a.tasks)) continue
      const why = isCleanStr(a.why, 2, 160, bannedWords) ? a.why.trim() : null
      const targetDate = isValidDate(a.targetDate) ? a.targetDate : null
      const milestones: string[] = []
      if (Array.isArray(a.milestones)) {
        for (const m of a.milestones.slice(0, 5)) {
          if (isCleanStr(m, 2, 70, bannedWords)) milestones.push(m.trim())
        }
      }
      const tasks: Array<{
        title: string
        date: string | null
        time?: string | null
        durationMin?: number | null
        priority?: 1 | 2 | 3
      }> = []
      for (const t of a.tasks.slice(0, 5)) {
        if (!t || typeof t !== 'object') continue
        const tr = t as Record<string, unknown>
        if (!isCleanStr(tr.title, 2, 70, bannedWords)) continue
        const date =
          tr.date === null || tr.date === undefined
            ? null
              : isValidDate(tr.date)
              ? tr.date
              : undefined
        if (date === undefined) continue
        const time =
          tr.time === null || tr.time === undefined
            ? null
            : typeof tr.time === 'string' && TIME_RE.test(tr.time)
              ? tr.time
              : undefined
        if (time === undefined) continue
        const durationMin =
          typeof tr.durationMin === 'number' && tr.durationMin >= 1 && tr.durationMin <= 180
            ? Math.round(tr.durationMin)
            : null
        const priority: 1 | 2 | 3 = tr.priority === 1 || tr.priority === 2 || tr.priority === 3 ? tr.priority : 2
        tasks.push({ title: tr.title.trim(), date, time, durationMin, priority })
      }
      if (tasks.length === 0) continue
      parsed = {
        kind: 'create_goal_plan',
        title: a.title.trim(),
        why,
        targetDate,
        ...(milestones.length > 0 ? { milestones } : {}),
        tasks,
      }
    } else if (a.kind === 'create_coping_card') {
      if (
        !isCleanStr(a.title, 2, 60, bannedWords) ||
        !isCleanStr(a.trigger, 2, 120, bannedWords) ||
        !isCleanStr(a.thought, 2, 180, bannedWords) ||
        !isCleanStr(a.action, 2, 140, bannedWords)
      ) {
        continue
      }
      const color = typeof a.color === 'string' && VALID_COPING_COLORS.has(a.color) ? a.color : 'blue'
      const rawIcon = a.icon === 'shield' ? 'shield-check' : a.icon
      const icon = typeof rawIcon === 'string' && VALID_COPING_ICONS.has(rawIcon) ? rawIcon : 'shield-check'
      parsed = {
        kind: 'create_coping_card',
        title: a.title.trim(),
        trigger: a.trigger.trim(),
        thought: a.thought.trim(),
        action: a.action.trim(),
        color,
        icon,
      }
    } else if (a.kind === 'navigate') {
      if (typeof a.to !== 'string' || !VALID_NAV.has(a.to as BridgeNavigateTarget)) continue
      parsed = { kind: 'navigate', to: a.to as BridgeNavigateTarget }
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
