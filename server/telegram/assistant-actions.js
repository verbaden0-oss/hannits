import { createHash } from 'node:crypto'
import { localClock } from './schedule.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const TASK_PATCH_KEYS = new Set(['title', 'date', 'time', 'durationMin', 'priority', 'goalId'])
const HABIT_PATCH_KEYS = new Set(['title', 'anchor', 'time', 'level', 'fallback', 'obstacle', 'days'])
const VALID_PRACTICE_KEYS = new Set([
  'halt',
  'urge',
  'thought',
  'lapse',
  'safety',
  'cognitiveDistortions',
  'casinoDeconstructor',
  'logicTrainer',
])

function safeClone(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value))
}

function validText(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

function validDate(value) {
  return value === null || (
    typeof value === 'string' &&
    DATE_RE.test(value) &&
    !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) &&
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
  )
}

function validTime(value) {
  return value === null || (typeof value === 'string' && TIME_RE.test(value))
}

function normalizePatch(action, keys, validateEntry) {
  const patch = action?.patch
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return null
  if (Object.keys(patch).length === 0 || Object.keys(patch).some((key) => !keys.has(key))) return null
  return validateEntry(patch)
}

function normalizeAction(action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return null
  if (action.kind === 'create_task') {
    if (!validText(action.title, 2, 70) || !validDate(action.date) || !validTime(action.time ?? null)) return null
    if (action.durationMin !== null && action.durationMin !== undefined &&
      (!Number.isFinite(action.durationMin) || action.durationMin < 1 || action.durationMin > 180)) return null
    return {
      kind: 'create_task',
      title: action.title.trim(),
      date: action.date ?? null,
      time: action.time ?? null,
      durationMin: action.durationMin ?? null,
      priority: [1, 2, 3].includes(action.priority) ? action.priority : 2,
      goalId: typeof action.goalId === 'string' ? action.goalId : null,
      skillId: typeof action.skillId === 'string' ? action.skillId : null,
      practiceKey: typeof action.practiceKey === 'string' && VALID_PRACTICE_KEYS.has(action.practiceKey)
        ? action.practiceKey
        : null,
      remind: action.remind !== false && Boolean(action.time),
    }
  }

  if (action.kind === 'create_habit') {
    if (!validText(action.title, 2, 50) || !validText(action.mini, 2, 70) ||
      !validText(action.full, 2, 80) || !validTime(action.time ?? null) || action.goalId) return null
    return {
      kind: 'create_habit',
      title: action.title.trim(),
      mini: action.mini.trim(),
      full: action.full.trim(),
      anchor: validText(action.anchor, 2, 65) ? action.anchor.trim() : null,
      fallback: validText(action.fallback, 2, 70) ? action.fallback.trim() : null,
      time: action.time ?? null,
    }
  }

  if (action.kind === 'update_task' && typeof action.taskId === 'string') {
    const patch = normalizePatch(action, TASK_PATCH_KEYS, (raw) => {
      const next = {}
      if (raw.title !== undefined) {
        if (!validText(raw.title, 2, 70)) return null
        next.title = raw.title.trim()
      }
      if (raw.date !== undefined) {
        if (!validDate(raw.date)) return null
        next.date = raw.date
      }
      if (raw.time !== undefined) {
        if (!validTime(raw.time)) return null
        next.time = raw.time
      }
      if (raw.durationMin !== undefined) {
        if (raw.durationMin !== null && (!Number.isFinite(raw.durationMin) || raw.durationMin < 1 || raw.durationMin > 180)) return null
        next.durationMin = raw.durationMin
      }
      if (raw.priority !== undefined) {
        if (![1, 2, 3].includes(raw.priority)) return null
        next.priority = raw.priority
      }
      if (raw.goalId !== undefined) {
        if (raw.goalId !== null && typeof raw.goalId !== 'string') return null
        next.goalId = raw.goalId
      }
      return next
    })
    return patch ? { kind: 'update_task', taskId: action.taskId, patch } : null
  }

  if (action.kind === 'update_habit' && typeof action.habitId === 'string') {
    const patch = normalizePatch(action, HABIT_PATCH_KEYS, (raw) => {
      const next = {}
      if (raw.title !== undefined) {
        if (!validText(raw.title, 2, 50)) return null
        next.title = raw.title.trim()
      }
      for (const key of ['anchor', 'fallback', 'obstacle']) {
        if (raw[key] !== undefined) {
          if (raw[key] !== null && !validText(raw[key], 2, key === 'obstacle' ? 100 : 70)) return null
          next[key] = raw[key] === null ? null : raw[key].trim()
        }
      }
      if (raw.time !== undefined) {
        if (!validTime(raw.time)) return null
        next.time = raw.time
      }
      if (raw.level !== undefined) {
        if (!Number.isInteger(raw.level) || raw.level < 0 || raw.level > 20) return null
        next.level = raw.level
      }
      if (raw.days !== undefined) {
        if (!Array.isArray(raw.days) || raw.days.length > 7 ||
          raw.days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) return null
        next.days = [...new Set(raw.days)]
      }
      return next
    })
    return patch ? { kind: 'update_habit', habitId: action.habitId, patch } : null
  }

  return null
}

function findRecord(records, table, id) {
  return records.find((row) => row.tbl === table && !row.deleted && row.data &&
    (row.rid === id || row.data.id === id)) ?? null
}

function hasReference(records, table, id) {
  return id === null || records.some((row) =>
    row.tbl === table && !row.deleted && row.data && (row.rid === id || row.data.id === id) &&
    !(table === 'goals' && row.data.status !== 'active'),
  )
}

function taskSortOrder(records, date) {
  const tasks = records.filter((row) => row.tbl === 'tasks' && !row.deleted && row.data?.date === date)
  return tasks.reduce((max, row) => Math.max(max, Number(row.data.sortOrder ?? -1)), -1) + 1
}

function habitSortOrder(records) {
  return records.filter((row) => row.tbl === 'habits' && !row.deleted)
    .reduce((max, row) => Math.max(max, Number(row.data.sortOrder ?? 0)), 0) + 1
}

function stableUuid(seed) {
  const hex = createHash('sha256').update(seed).digest('hex').slice(0, 32)
  const normalized = `${hex.slice(0, 12)}4${hex.slice(13, 16)}a${hex.slice(17)}`
  return `${normalized.slice(0, 8)}-${normalized.slice(8, 12)}-${normalized.slice(12, 16)}-${normalized.slice(16, 20)}-${normalized.slice(20, 32)}`
}

function makeUndo(row, appliedAt, table, rid, fields = {}, missing = []) {
  return {
    tbl: table,
    rid,
    before: row ? { fields: safeClone(fields), missing } : null,
    appliedAt,
  }
}

export async function applyTelegramCoachAction({ rawAction, idempotencyId, records, session, pocketbase, clock, timezone }) {
  const action = normalizeAction(rawAction)
  if (!action || typeof idempotencyId !== 'string' || !/^[a-f0-9]{16}$/.test(idempotencyId)) {
    return { ok: false, reason: 'unsupported' }
  }

  const nowMs = clock()
  const today = localClock(nowMs, timezone).date
  let table
  let rid
  let before = null
  let data
  let undoFields = {}
  let undoMissing = []

  if (action.kind === 'create_task') {
    if (!hasReference(records, 'goals', action.goalId) || !hasReference(records, 'skills', action.skillId)) {
      return { ok: false, reason: 'stale' }
    }
    table = 'tasks'
    rid = stableUuid(`telegram:${idempotencyId}:task`)
    data = {
      id: rid,
      title: action.title,
      note: null,
      date: action.date,
      time: action.time,
      durationMin: action.durationMin,
      priority: action.priority,
      status: 'open',
      completedAt: null,
      goalId: action.goalId,
      habitId: null,
      skillId: action.skillId,
      practiceKey: action.practiceKey,
      repeat: 'none',
      seriesId: null,
      remind: action.remind,
      remindConfigured: true,
      sortOrder: taskSortOrder(records, action.date),
      createdAt: today,
      updatedAt: nowMs,
    }
  } else if (action.kind === 'create_habit') {
    table = 'habits'
    rid = stableUuid(`telegram:${idempotencyId}:habit`)
    data = {
      id: rid,
      catalogId: null,
      title: action.title,
      mini: action.mini,
      full: action.full,
      anchor: action.anchor,
      days: [1, 2, 3, 4, 5, 6, 7],
      time: action.time,
      color: 'blue',
      icon: 'sparkles',
      level: 0,
      progression: [action.mini, action.full],
      identity: null,
      place: null,
      fallback: action.fallback,
      allowance: null,
      targetCount: null,
      unit: null,
      weeklyTarget: null,
      contractSigned: null,
      createdAt: today,
      levelChangedAt: null,
      archived: false,
      sortOrder: habitSortOrder(records),
      updatedAt: nowMs,
    }
  } else {
    table = action.kind === 'update_task' ? 'tasks' : 'habits'
    const id = action.kind === 'update_task' ? action.taskId : action.habitId
    before = findRecord(records, table, id)
    if (!before || (action.kind === 'update_task' && before.data.status !== 'open') ||
      (action.kind === 'update_habit' && before.data.archived)) {
      return { ok: false, reason: 'stale' }
    }
    if (action.kind === 'update_habit' && action.patch.level !== undefined &&
      action.patch.level >= (Array.isArray(before.data.progression) ? before.data.progression.length : 1)) {
      return { ok: false, reason: 'stale' }
    }
    if (action.kind === 'update_task' && action.patch.goalId !== undefined &&
      !hasReference(records, 'goals', action.patch.goalId)) {
      return { ok: false, reason: 'stale' }
    }
    rid = before.rid
    const oldData = before.data
    data = { ...oldData, ...action.patch, updatedAt: Math.max(nowMs, Number(before.clientUpdatedAt ?? 0) + 1) }
    const captureForUndo = (key) => {
      if (Object.prototype.hasOwnProperty.call(oldData, key)) undoFields[key] = safeClone(oldData[key])
      else undoMissing.push(key)
    }
    for (const key of Object.keys(action.patch)) captureForUndo(key)
    if (action.kind === 'update_task') {
      const dateMovedLater = action.patch.date !== undefined && action.patch.date !== null &&
        oldData.date !== null && action.patch.date > oldData.date && oldData.status === 'open'
      if (dateMovedLater) {
        captureForUndo('postponedCount')
        data.postponedCount = (Number(oldData.postponedCount) || 0) + 1
      }
      if (action.patch.time && oldData.remindConfigured !== true && oldData.remind === undefined) {
        captureForUndo('remind')
        captureForUndo('remindConfigured')
        data.remind = true
        data.remindConfigured = true
      }
    }
  }

  const updatedAt = Math.max(nowMs, Number(before?.clientUpdatedAt ?? 0) + 1)
  data.updatedAt = updatedAt
  const result = await pocketbase.putRecord(session, {
    tbl: table,
    rid,
    data,
    deleted: false,
    clientUpdatedAt: updatedAt,
  })

  return {
    ok: true,
    undo: makeUndo(before, result.clientUpdatedAt, table, rid, undoFields, undoMissing),
    recordId: rid,
  }
}

export async function undoTelegramCoachAction({ undo, records, session, pocketbase, clock }) {
  if (!undo || !['tasks', 'habits'].includes(undo.tbl) || typeof undo.rid !== 'string' ||
    !Number.isFinite(undo.appliedAt)) return { ok: false, reason: 'stale' }

  const current = findRecord(records, undo.tbl, undo.rid)
  if (!current || current.clientUpdatedAt !== undo.appliedAt) return { ok: false, reason: 'stale' }
  if (undo.tbl === 'habits' && undo.before === null &&
    records.some((row) => row.tbl === 'checkins' && !row.deleted && row.data?.habitId === undo.rid)) {
    return { ok: false, reason: 'stale' }
  }

  const updatedAt = Math.max(clock(), Number(current.clientUpdatedAt ?? 0) + 1)
  const previousData = undo.before
    ? { ...safeClone(current.data), ...(undo.before.fields ?? {}) }
    : safeClone(current.data)
  if (undo.before && Array.isArray(undo.before.missing)) {
    for (const key of undo.before.missing) {
      if (typeof key === 'string' && key !== 'updatedAt') delete previousData[key]
    }
  }
  if (previousData && typeof previousData === 'object') previousData.updatedAt = updatedAt
  await pocketbase.putRecord(session, {
    tbl: undo.tbl,
    rid: undo.rid,
    data: previousData,
    deleted: undo.before ? false : true,
    clientUpdatedAt: updatedAt,
  })
  return { ok: true }
}
