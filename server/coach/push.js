/**
 * server/coach/push.js — генерация персонализированных push-уведомлений через DeepSeek.
 * Строгая валидация pushBanned, лимиты, таймаут 3.5 с, безопасный fallback на шаблон.
 */

import { computeStreak } from '../../src/engine/streak.ts'
import { localClock } from '../telegram/schedule.js'
import { checkLimits } from './limits.js'
import { SYSTEM_PROMPTS, PROMPT_VERSION, userFor } from './prompts.js'
import { ru } from '../../src/content/ru.ts'
import { requestPersonal } from './request-personal.js';

const PUSH_TIMEOUT_MS = 3500
const SAFE_WORDS = /(?<![\u0430-\u044F])(?:(?:\u043D\u0435|\u043D\u0430|\u0437\u0430)?\u0434\u043E\u043B\u0433(?:\u043E|\u0438\u0439|\u0430\u044F|\u043E\u0435|\u0438\u0435|\u0438\u0445|\u0438\u043C|\u0438\u043C\u0438|\u043E\u0439|\u0443\u044E|\u043E\u0433\u043E|\u043E\u043C\u0443|\u043E\u0441\u0440\u043E\u0447\u043D[\u0430-\u044F]*|\u043E\u0432\u0435\u0447\u043D[\u0430-\u044F]*|\u043E\u0436\u0434\u0430\u043D\u043D[\u0430-\u044F]*)|(?:\u0434\u043E|\u043F\u0440\u0438|\u0437\u0430|\u043F\u043E\u0434|\u0440\u0430\u0441|\u0432\u044B|\u0432|\u043E\u0442|\u043F\u0435\u0440\u0435|\u0441\u043E)\u0441\u0442\u0430\u0432(?:\u043A[\u0430-\u044F]*|\u043E\u043A)|\u043D\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043C[\u0430-\u044F]*|(?:\u0440\u0430\u0441|\u043D\u0430|\u043F\u043E\u0434|\u043F\u0440\u0438|\u0432\u044B|\u0437\u0430|\u0434\u043E|\u0441|\u043F\u0440\u043E|\u043F\u0435\u0440\u0435)\u0442\u044F\u0433[\u0430-\u044F]*)(?![\u0430-\u044F])/g;
const normalizeWords = (text) => text.toLowerCase().replace(/\u0451/g, "е");

export function hasPushBannedWords(text, words) {
  if (!text || !Array.isArray(words)) return false
  return sensitiveWordsIn(text, words).length > 0
}

export function sensitiveWordsIn(text, words) {
  if (typeof text !== "string" || !Array.isArray(words))
    return [];
  const lower = normalizeWords(text).replace(SAFE_WORDS, " ");
  return words.filter((w) => {
    const norm = normalizeWords(w);
    const stem = norm.replace(/(?:\u0430\u044F|\u044F\u044F|\u043E\u0435|\u0435\u0435|\u0441\u044F|\u0441\u044C|[\u0430\u044F\u043E\u0435\u0438\u044B\u0443\u044E\u044C\u0439])$/g, "");
    return lower.includes(stem.length >= 3 ? stem : norm);
  });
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

function validatePushTextReason(title, body) {
  if (!title || typeof title !== 'string') return 'empty-title'
  if (title.length > 40) return 'title-too-long'
  if (!body || typeof body !== 'string') return 'empty-body'
  if (body.length > 110) return 'body-too-long'

  // Проверка на markdown (* # _ ` [)
  if (/[\*#_`\[\]]/.test(title) || /[\*#_`\[\]]/.test(body)) return 'markdown-detected'

  // Проверка стоп-слов экрана блокировки
  const banned = ru.coachAi.lexicon.pushBanned
  if (hasPushBannedWords(title, banned) || hasPushBannedWords(body, banned)) return 'push-banned-word'

  // Проверка на ссылки
  if (/https?:\/\//i.test(title) || /https?:\/\//i.test(body)) return 'link-detected'

  return null
}

export async function personalizePush({
  userId,
  reminder,
  records,
  userSettings,
  coachDb,
  deepseek,
  model = "deepseek-flash",
  limitsConfig = {},
  personalContext = null,
  now = () => Date.now()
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

  const attemptStart = now()
  const emit = (event, reason = null, latencyMs = null) => {
    if (typeof coachDb.recordEvent === 'function') {
      coachDb.recordEvent({
        ts: now(),
        userId,
        event,
        kind: 'push',
        pacing,
        tone,
        source: event === 'push_personalized' ? 'ai' : 'local',
        model,
        promptVersion: PROMPT_VERSION,
        latencyMs,
        reason,
      })
    }
  }

  try {
    const personal = requestPersonal(personalContext, coachDb, userId);
    const query = [entityContext.title, ...tables.habits.slice(0, 24).map((h) => h.title), reminder.title].filter(Boolean).join(" ");
    await personal.load(query, { background: true });
    const result = await deepseek.complete({
      kind: 'push',
      model,
      system: SYSTEM_PROMPTS.push,
      user: userFor('push', personal.payload(pushBrief)),
      maxTokens: 160,
      temperature: 0.9,
      timeoutMs: PUSH_TIMEOUT_MS,
      enableThinking: false,
      userId,
    })
    const latencyMs = Math.max(0, now() - attemptStart)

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
      emit('push_fallback', 'empty-json', latencyMs)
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

    const failReason = validatePushTextReason(titleText, bodyText)
    const valid = failReason === null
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
    if (!personal.current())
      return null;

    if (!valid) {
      emit('push_fallback', failReason, latencyMs)
      return null
    }

    emit('push_personalized', null, latencyMs)
    return {
      title: titleText,
      body: bodyText,
      text: `Stride · ${titleText}\n${bodyText}`,
      ...personal.sourceFields().sources ? { canDeliver: () => {
        const settings = coachDb.getSettings(userId);
        return Boolean(settings.enabled && settings.push && personal.current());
      } } : {},
    }
  } catch (err) {
    const latencyMs = Math.max(0, now() - attemptStart)
    coachDb.recordUsage({
      day,
      userId,
      kind: 'push',
      model,
      failure: true,
      ...err?.usage,
    })
    emit('push_fallback', err?.code || 'timeout-or-error', latencyMs)
    return null
  }
}
