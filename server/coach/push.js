/**
 * server/coach/push.js — генерация персонализированных push-уведомлений через DeepSeek.
 * Строгая валидация pushBanned, лимиты, таймаут 3.5 с, безопасный fallback на шаблон.
 */

import { computeStreak } from '../../src/engine/streak.ts'
import { localClock } from '../telegram/schedule.js'
import { checkLimits } from './limits.js'
import { SYSTEM_PROMPTS, userFor } from './prompts.js'
import { ru } from '../../src/content/ru.ts'

const PUSH_TIMEOUT_MS = 3500

export function hasPushBannedWords(text, words) {
  if (!text || !Array.isArray(words)) return false
  const lower = text.toLowerCase().replace(/ё/g, 'е')
  return words.some((w) => {
    const norm = w.toLowerCase().replace(/ё/g, 'е')
    const stem = norm.replace(/(?:ая|яя|ое|ее|ся|сь|[аяоеиыуюьй])$/g, '')
    return lower.includes(stem.length >= 3 ? stem : norm)
  })
}

export function resolvePacing(coachSettings, nowMs) {
  if (!coachSettings?.pacing || !coachSettings?.pacing_at) return 'steady'
  const pacingAtMs = Date.parse(coachSettings.pacing_at)
  if (Number.isNaN(pacingAtMs)) return 'steady'
  const ageHours = (nowMs - pacingAtMs) / (1000 * 60 * 60)
  if (ageHours >= 36) return 'steady'
  return coachSettings.pacing
}

export function resolveTone(userTone, pacing) {
  if (pacing === 'overload' || pacing === 'afterLapse') {
    return 'soft'
  }
  return userTone === 'hard' ? 'hard' : (userTone === 'soft' ? 'soft' : 'direct')
}

function validatePushText(title, body) {
  if (!title || typeof title !== 'string' || title.length > 40) return false
  if (!body || typeof body !== 'string' || body.length > 110) return false

  // Проверка на markdown (* # _ ` [)
  if (/[\*#_`\[\]]/.test(title) || /[\*#_`\[\]]/.test(body)) return false

  // Проверка стоп-слов экрана блокировки
  const banned = ru.coachAi.lexicon.pushBanned
  if (hasPushBannedWords(title, banned) || hasPushBannedWords(body, banned)) return false

  // Проверка на ссылки
  if (/https?:\/\//i.test(title) || /https?:\/\//i.test(body)) return false

  return true
}

export async function personalizePush({
  userId,
  reminder,
  records,
  userSettings,
  coachDb,
  deepseek,
  model = 'deepseek-flash',
  limitsConfig = {},
  now = () => Date.now(),
}) {
  if (!deepseek || !coachDb || !reminder) return null

  const coachSettings = coachDb.getSettings(userId)
  if (!coachSettings?.enabled || !coachSettings?.push) return null

  const currentTime = now()
  const clock = localClock(currentTime, userSettings?.timezone || 'UTC')
  const day = clock.date

  // Проверка дневного лимита пушей и бюджета с учётом limitsConfig
  try {
    checkLimits({ db: coachDb, userId, kind: 'push', day, ...limitsConfig })
  } catch {
    return null
  }

  const pacing = resolvePacing(coachSettings, currentTime)
  const tone = resolveTone(coachSettings.tone, pacing)

  // Извлекаем нужные таблицы из записей PocketBase
  const tables = { habits: [], tasks: [], checkins: [] }
  if (Array.isArray(records)) {
    for (const row of records) {
      if (!row.deleted && Array.isArray(tables[row.tbl]) && row.data && typeof row.data === 'object') {
        tables[row.tbl].push(row.data)
      }
    }
  }

  let entityContext = {}
  if (reminder.kind === 'habit' && reminder.refId) {
    const habit = tables.habits.find((h) => h.id === reminder.refId)
    if (habit) {
      const habitCheckins = tables.checkins.filter((c) => c.habitId === habit.id)
      const streakInfo = computeStreak(habit.days || [], habitCheckins, clock.date, habit.createdAt || clock.date)
      entityContext = {
        kind: 'habit',
        title: habit.title,
        mini: habit.mini,
        streak: streakInfo.current ?? 0,
        anchor: habit.anchor || null,
      }
    }
  } else if (reminder.kind === 'task' && reminder.refId) {
    const task = tables.tasks.find((t) => t.id === reminder.refId)
    if (task) {
      entityContext = {
        kind: 'task',
        title: task.title,
        time: task.time || null,
      }
    }
  } else if (reminder.kind === 'daily') {
    entityContext = {
      kind: 'daily',
      habitsCount: tables.habits.length,
      tasksCount: tables.tasks.filter((t) => t.status === 'open' && t.date === clock.date).length,
    }
  }

  const pushBrief = {
    kind: reminder.kind || 'reminder',
    time: clock.time,
    pacing,
    tone,
    defaultTitle: reminder.title,
    defaultBody: reminder.body,
    entity: entityContext,
  }

  try {
    const result = await deepseek.complete({
      kind: 'push',
      model,
      system: SYSTEM_PROMPTS.push,
      user: userFor('push', pushBrief),
      maxTokens: 160,
      temperature: 0.9,
      timeoutMs: PUSH_TIMEOUT_MS,
      userId,
    })

    if (!result?.json) {
      coachDb.recordUsage({
        day,
        userId,
        kind: 'push',
        model,
        failure: true,
        hitTokens: result?.usage?.hitTokens ?? 0,
        missTokens: result?.usage?.missTokens ?? 0,
        outTokens: result?.usage?.outTokens ?? 0,
        usd: result?.usage?.usd ?? 0,
      })
      return null
    }

    let titleText = ''
    let bodyText = ''
    if (typeof result.json.title === 'string' && typeof result.json.body === 'string') {
      titleText = result.json.title.trim()
      bodyText = result.json.body.trim()
    } else if (typeof result.json.text === 'string') {
      titleText = reminder.title || 'Stride'
      bodyText = result.json.text.trim()
    }

    const valid = validatePushText(titleText, bodyText)
    coachDb.recordUsage({
      day,
      userId,
      kind: 'push',
      model,
      failure: !valid,
      hitTokens: result.usage?.hitTokens ?? 0,
      missTokens: result.usage?.missTokens ?? 0,
      outTokens: result.usage?.outTokens ?? 0,
      usd: result.usage?.usd ?? 0,
    })

    if (!valid) {
      return null
    }

    return {
      title: titleText,
      body: bodyText,
      text: `Stride · ${titleText}\n${bodyText}`,
    }
  } catch {
    coachDb.recordUsage({
      day,
      userId,
      kind: 'push',
      model,
      failure: true,
    })
    return null
  }
}
