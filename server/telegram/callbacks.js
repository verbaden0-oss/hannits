/**
 * Interactive Telegram inline keyboards & callback_query action executor (#111).
 * Preserves all Stride sync invariants: deterministic remote ID, monotonic LWW clientUpdatedAt,
 * legacy checkin rid reuse, counter habit targetCount, and full 16-field task preservation.
 */

import { localClock } from './schedule.js'
import { supportsTelegramAction } from './assistant.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const CALLBACK_TTL_MS = 14 * 86400_000
const MAX_CALLBACK_BYTES = 64

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function encodeCallback(compact, payload, userId, store, now) {
  if (Buffer.byteLength(compact, 'utf8') <= MAX_CALLBACK_BYTES) return compact
  if (!store || typeof store.saveCallback !== 'function') return null
  const shortId = store.saveCallback(userId, payload, now + CALLBACK_TTL_MS)
  return `k:${shortId}`
}

/**
 * Build Telegram `reply_markup` for habit and task reminders.
 * Returns null for daily summary, riskWindow, or reminders missing refId.
 */
export function buildReminderReplyMarkup(reminder, userId, store, now) {
  if (!reminder || !reminder.refId || typeof reminder.refId !== 'string') return null

  if (reminder.kind === 'habit') {
    const date = typeof reminder.date === 'string' && DATE_RE.test(reminder.date)
      ? reminder.date
      : reminder.key?.split(':')[2]
    if (!date || !DATE_RE.test(date)) return null
    const dData = encodeCallback(`h:d:${reminder.refId}:${date}`, { kind: 'habit', op: 'done', id: reminder.refId, date }, userId, store, now)
    const mData = encodeCallback(`h:m:${reminder.refId}:${date}`, { kind: 'habit', op: 'mini', id: reminder.refId, date }, userId, store, now)
    const sData = encodeCallback(`h:s:${reminder.refId}:${date}`, { kind: 'habit', op: 'miss', id: reminder.refId, date }, userId, store, now)
    if (!dData || !mData || !sData) return null
    return {
      inline_keyboard: [[
        { text: '✅ Сделал', callback_data: dData },
        { text: '⚡ Мини', callback_data: mData },
        { text: '⏭ Не сегодня', callback_data: sData },
      ]],
    }
  }

  if (reminder.kind === 'task') {
    const dData = encodeCallback(`t:d:${reminder.refId}`, { kind: 'task', op: 'done', id: reminder.refId }, userId, store, now)
    const pData = encodeCallback(`t:p:${reminder.refId}`, { kind: 'task', op: 'postpone', id: reminder.refId }, userId, store, now)
    if (!dData || !pData) return null
    return {
      inline_keyboard: [[
        { text: '✅ Готово', callback_data: dData },
        { text: '📅 На завтра', callback_data: pData },
      ]],
    }
  }

  return null
}

/**
 * Parse and strictly validate Telegram callback_data string.
 * Supports compact inline payloads and SQLite fallback (`k:<hex>`).
 */
export function parseCallbackData(raw, userId, store, now) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 128) return null

  if (raw.startsWith('k:')) {
    const shortId = raw.slice(2)
    if (!/^[a-f0-9]{16}$/.test(shortId)) return null
    const saved = store?.readCallback?.(shortId, userId, now)
    if (!saved || typeof saved !== 'object') return null
    if (saved.kind === 'habit' && ['done', 'mini', 'miss'].includes(saved.op) && typeof saved.id === 'string' && DATE_RE.test(saved.date ?? '')) {
      return { kind: 'habit', op: saved.op, id: saved.id, date: saved.date }
    }
    if (saved.kind === 'task' && ['done', 'postpone'].includes(saved.op) && typeof saved.id === 'string') {
      return { kind: 'task', op: saved.op, id: saved.id }
    }
    if (saved.kind === 'coach' && saved.op === 'apply' && supportsTelegramAction(saved.action)) {
      return { kind: 'coach', op: 'apply', id: shortId, action: saved.action, label: String(saved.label ?? '').slice(0, 60) }
    }
    if (saved.kind === 'coach' && saved.op === 'cancel') {
      return { kind: 'coach', op: 'cancel', id: shortId }
    }
    if (saved.kind === 'coach' && saved.op === 'undo' && saved.undo && typeof saved.undo === 'object') {
      return { kind: 'coach', op: 'undo', id: shortId, undo: saved.undo }
    }
    return null
  }

  const parts = raw.split(':')
  if (parts[0] === 'h' && parts.length >= 4) {
    const opMap = { d: 'done', m: 'mini', s: 'miss' }
    const op = opMap[parts[1]]
    const date = parts[parts.length - 1]
    const id = parts.slice(2, -1).join(':')
    if (!op || !id || !DATE_RE.test(date)) return null
    return { kind: 'habit', op, id, date }
  }

  if (parts[0] === 't' && parts.length >= 3) {
    const opMap = { d: 'done', p: 'postpone' }
    const op = opMap[parts[1]]
    const id = parts.slice(2).join(':')
    if (!op || !id) return null
    return { kind: 'task', op, id }
  }

  return null
}

/**
 * Execute a parsed Telegram callback action against PocketBase `stride_records`.
 */
export async function executeCallbackAction({ action, user, session, records, pocketbase, clock }) {
  const nowMs = clock()
  const localToday = localClock(nowMs, user.settings?.timezone).date

  if (action.kind === 'habit') {
    const habitRow = records.find((r) => r.tbl === 'habits' && !r.deleted && r.data && (r.data.id === action.id || r.rid === action.id))
    if (!habitRow || habitRow.data.archived) {
      return { ok: false, alert: 'Привычка не найдена или в архиве', badge: null, outcome: null }
    }

    const habit = habitRow.data
    const existingCheckin = records.find(
      (r) => r.tbl === 'checkins' && !r.deleted && r.data && r.data.habitId === habit.id && r.data.date === action.date,
    )
    const rid = existingCheckin ? existingCheckin.rid : `${habit.id}:${action.date}`
    const prevTs = typeof existingCheckin?.clientUpdatedAt === 'number' ? existingCheckin.clientUpdatedAt : 0
    const ts = Math.max(nowMs, prevTs + 1)

    const nextData = {
      ...(existingCheckin?.data && typeof existingCheckin.data === 'object' ? existingCheckin.data : {}),
      id: rid,
      habitId: habit.id,
      date: action.date,
      status: action.op,
      updatedAt: ts,
    }
    if (action.op === 'done' && typeof habit.targetCount === 'number' && habit.targetCount >= 2) {
      nextData.count = habit.targetCount
    }

    await pocketbase.putRecord(session, {
      tbl: 'checkins',
      rid,
      data: nextData,
      deleted: false,
      clientUpdatedAt: ts,
    })

    if (action.op === 'done') {
      return { ok: true, outcome: 'habit_done', alert: 'Отмечено: выполнено ✅', badge: '✅ Отмечено в Stride' }
    }
    if (action.op === 'mini') {
      return { ok: true, outcome: 'habit_mini', alert: 'Засчитана мини-версия ⚡', badge: '⚡ Мини-версия засчитана' }
    }
    return { ok: true, outcome: 'habit_skip', alert: 'Отмечен пропуск на сегодня', badge: '⏭ Пропуск отмечен' }
  }

  if (action.kind === 'task') {
    const taskRow = records.find((r) => r.tbl === 'tasks' && !r.deleted && r.data && (r.rid === action.id || r.data.id === action.id))
    if (!taskRow) {
      return { ok: false, alert: 'Задача не найдена', badge: null, outcome: null }
    }

    const prevTs = typeof taskRow.clientUpdatedAt === 'number' ? taskRow.clientUpdatedAt : 0
    const ts = Math.max(nowMs, prevTs + 1)
    const existing = taskRow.data

    if (action.op === 'done') {
      const nextData = {
        ...existing,
        status: 'done',
        completedAt: new Date(ts).toISOString(),
        updatedAt: ts,
      }
      await pocketbase.putRecord(session, {
        tbl: 'tasks',
        rid: taskRow.rid,
        data: nextData,
        deleted: false,
        clientUpdatedAt: ts,
      })
      return { ok: true, outcome: 'task_done', alert: 'Задача отмечена выполненной ✅', badge: '✅ Задача выполнена' }
    }

    // postpone to tomorrow
    const baseDate = typeof existing.date === 'string' && DATE_RE.test(existing.date) && existing.date >= localToday
      ? existing.date
      : localToday
    const nextDate = addDaysIso(baseDate, 1)
    const isPostponed = existing.status === 'open' && existing.date !== null && nextDate > existing.date
    const nextData = {
      ...existing,
      date: nextDate,
      ...(isPostponed ? { postponedCount: (typeof existing.postponedCount === 'number' ? existing.postponedCount : 0) + 1 } : {}),
      updatedAt: ts,
    }
    await pocketbase.putRecord(session, {
      tbl: 'tasks',
      rid: taskRow.rid,
      data: nextData,
      deleted: false,
      clientUpdatedAt: ts,
    })
    return { ok: true, outcome: 'task_postpone', alert: `Перенесено на ${nextDate} 📅`, badge: `📅 Перенесено на ${nextDate}` }
  }

  return { ok: false, alert: 'Неизвестное действие', badge: null, outcome: null }
}
