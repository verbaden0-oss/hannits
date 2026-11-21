/**
 * Coach Brief V1 data contract, serialization, and numeric bounds.
 * Pure functions: buildBrief, parseBrief, briefKey, allowedNumbers.
 */

import type { DateString, Weekday } from '../dates'
import type { CoachFacts } from './analyze'
import type { CoachAction, CoachPlan, CoachToneSetting, Lever } from './levers'
import type { PacingMode } from './pacing'

export interface CoachBriefV1 {
  v: 1
  date: DateString
  weekday: Weekday
  hour: number
  slot: 'morning' | 'day' | 'evening'
  tone: CoachToneSetting
  pacing: PacingMode
  message: { kind: string; [key: string]: unknown }
  lever: Lever | null
  action: CoachAction | null
  facts: {
    plannedToday: number
    doneToday: number
    weekDone: number
    lastWeekDone: number
    worstWeekday?: Weekday | null
    bestWeekday?: Weekday | null
  }
  limits: {
    maxChars: number
    maxSentences: number
  }
}

export function slotForHour(hour: number): 'morning' | 'day' | 'evening' {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'day'
  return 'evening'
}

export function buildBrief(
  plan: CoachPlan,
  facts: CoachFacts,
  ctx: { date: DateString; hour: number; tone: CoachToneSetting }
): CoachBriefV1 {
  const slot = slotForHour(ctx.hour)

  // Sanitize message fields: titles <= 40 chars, identity <= 60 chars (only for identityStake)
  const cleanMsg: Record<string, unknown> = { kind: plan.message.kind }
  for (const [k, v] of Object.entries(plan.message)) {
    if (k === 'kind') continue
    if (k === 'title' && typeof v === 'string') {
      cleanMsg[k] = v.slice(0, 40)
    } else if (k === 'identity' && typeof v === 'string') {
      if (plan.lever === 'identityStake') {
        cleanMsg[k] = v.slice(0, 60)
      }
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      cleanMsg[k] = v
    } else if (k === 'taskTitle' && typeof v === 'string') {
      cleanMsg[k] = v.slice(0, 40)
    }
  }

  return {
    v: 1,
    date: ctx.date,
    weekday: facts.todayWeekday,
    hour: ctx.hour,
    slot,
    tone: ctx.tone,
    pacing: plan.pacing,
    message: cleanMsg as { kind: string; [key: string]: unknown },
    lever: plan.lever,
    action: plan.action,
    facts: {
      plannedToday: facts.plannedToday,
      doneToday: facts.doneToday,
      weekDone: facts.weekDone,
      lastWeekDone: facts.lastWeekDone,
      worstWeekday: facts.worstWeekday,
      bestWeekday: facts.bestWeekday,
    },
    limits: {
      maxChars: 140,
      maxSentences: 2,
    },
  }
}

export function parseBrief(data: unknown): CoachBriefV1 | null {
  if (!data || typeof data !== 'object') return null
  const b = data as Partial<CoachBriefV1>
  if (b.v !== 1) return null
  if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return null
  if (typeof b.weekday !== 'number' || b.weekday < 1 || b.weekday > 7) return null
  if (typeof b.hour !== 'number' || b.hour < 0 || b.hour > 23) return null
  if (b.slot !== 'morning' && b.slot !== 'day' && b.slot !== 'evening') return null
  if (b.tone !== 'soft' && b.tone !== 'direct' && b.tone !== 'hard') return null
  if (b.pacing !== 'afterLapse' && b.pacing !== 'overload' && b.pacing !== 'momentum' && b.pacing !== 'steady') {
    return null
  }
  if (!b.message || typeof b.message !== 'object' || typeof b.message.kind !== 'string') return null
  if (!b.facts || typeof b.facts !== 'object') return null
  if (!b.limits || typeof b.limits !== 'object') return null

  return b as CoachBriefV1
}

/** 32-bit FNV-1a hash */
export function fnv1a(str: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function canonicalJson(val: unknown): string {
  if (val === null || typeof val !== 'object') {
    return JSON.stringify(val)
  }
  if (Array.isArray(val)) {
    return `[${val.map((item) => canonicalJson(item)).join(',')}]`
  }
  const obj = val as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  const parts: string[] = []
  for (const k of keys) {
    if (obj[k] === undefined) continue
    parts.push(`${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
  }
  return `{${parts.join(',')}}`
}

export function briefKey(brief: CoachBriefV1): string {
  // Исключаем hour, так как временное окно уже закодировано в slot (morning/day/evening).
  const { hour: _ignoredHour, ...slotScoped } = brief
  void _ignoredHour
  return fnv1a(canonicalJson(slotScoped))
}

/** Recursively extracts all integer numbers from an object/array */
export function allowedNumbers(brief: CoachBriefV1): Set<number> {
  const numbers = new Set<number>()

  function extract(val: unknown): void {
    if (typeof val === 'number' && Number.isFinite(val)) {
      numbers.add(Math.floor(val))
    } else if (Array.isArray(val)) {
      for (const item of val) extract(item)
    } else if (val && typeof val === 'object') {
      for (const item of Object.values(val)) extract(item)
    }
  }

  extract(brief)
  return numbers
}
