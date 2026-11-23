/**
 * server/coach/routes.js — обработчики эндпоинтов Наставника /api/telegram/coach/*.
 */

import { PROMPT_VERSION } from './prompts.js'
import { personalizePush } from './push.js'
import { createCoachP4Handlers } from './routesP4.js'
import { createCoachConversationHandlers } from './routes-conversation.js'
import { ALLOWED_PACING, createCoachInsightsHandlers } from './routes-insights.js'
import { ServiceError } from '../telegram/transport.js'

function getSlotExpiryIso(currentTimeMs, userHour) {
  const h = typeof userHour === 'number' && Number.isFinite(userHour) ? userHour : new Date(currentTimeMs).getUTCHours()
  let hoursLeft = 1
  if (h >= 5 && h < 12) {
    hoursLeft = 12 - h
  } else if (h >= 12 && h < 18) {
    hoursLeft = 18 - h
  } else if (h >= 18) {
    hoursLeft = 24 - h
  } else {
    hoursLeft = 5 - h
  }
  return new Date(currentTimeMs + Math.max(1, hoursLeft) * 3_600_000).toISOString()
}

function hasGamblingWords(text, words) {
  if (!text || !Array.isArray(words)) return false
  const lower = text.toLowerCase().replace(/ё/g, 'е')
  return words.some((w) => {
    const norm = w.toLowerCase().replace(/ё/g, 'е')
    const stem = norm.replace(/(?:ая|яя|ое|ее|ся|сь|[аяоеиыуюьй])$/g, '')
    return lower.includes(stem.length >= 3 ? stem : norm)
  })
}

export function createCoachRoutes({
  db,
  deepseek,
  enabled = true,
  models = { fast: 'deepseek-flash', deep: 'deepseek-v4-pro' },
  limitsConfig = {},
  alerts = null,
  now = () => Date.now(),
}) {
  const safeRecordEvent = (payload) => {
    if (typeof db.recordEvent === 'function') {
      db.recordEvent(payload)
    }
  }

  const checkAlertsAfterUsage = (currentTime, day) => {
    if (!alerts) return
    const budgetUsd = Number(limitsConfig.budgetUsd ?? 30)
    const monthKey = day.slice(0, 7)
    const monthlyUsd = db.getMonthlyUsd(`${monthKey}%`)
    void alerts.checkBudget(monthlyUsd, budgetUsd, monthKey)
    if (typeof db.getRecentFailureStats === 'function') {
      void alerts.checkFailureSpike(db.getRecentFailureStats(currentTime - 3_600_000))
    }
  }
  const response = (code, body, extraHeaders = {}) => {
    if (code === 204) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
    }
    return Response.json(body, { status: code, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
  }

  const p4 = createCoachP4Handlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
    hasGamblingWords,
  })
  const conversation = createCoachConversationHandlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
    hasGamblingWords,
    getSlotExpiryIso,
  })
  const insights = createCoachInsightsHandlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
  })

  async function handleSettings(request, session) {
    if (request.method === 'GET') {
      const settings = db.getSettings(session.id)
      return response(200, { settings })
    }

    if (request.method === 'PUT') {
      const body = await request.json().catch(() => null)
      if (!body || typeof body !== 'object') {
        throw new ServiceError('invalid-settings', 400)
      }
      if (body.tone !== undefined && !['soft', 'direct', 'hard'].includes(body.tone)) {
        throw new ServiceError('invalid-settings', 400)
      }
      const settings = db.putSettings(session.id, {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
        push: body.push !== undefined ? Boolean(body.push) : undefined,
        tone: body.tone,
        pacing: typeof body.pacing === 'string' ? body.pacing : undefined,
      })
      return response(200, { settings })
    }

    if (request.method === 'DELETE') {
      db.deleteSettings(session.id)
      return response(200, { ok: true })
    }

    return response(405, { error: 'method-not-allowed' })
  }

  return {
    async dispatch(request, action, session) {
      if (action === 'coach/settings') {
        return handleSettings(request, session)
      }
      if (action === 'coach/line') {
        return conversation.handleLine(request, session)
      }
      if (action === 'coach/thought') {
        return conversation.handleThought(request, session)
      }
      if (action === 'coach/distortion-exercise') {
        return conversation.handleDistortionExercise(request, session)
      }
      if (action === 'coach/insights') {
        return insights.handleInsights(request, session)
      }
      if (action === 'coach/lapse') {
        return p4.handleLapse(request, session)
      }
      if (action === 'coach/suggest-habits') {
        return p4.handleSuggestHabits(request, session)
      }
      if (action === 'coach/chat') {
        return p4.handleChat(request, session)
      }
      if (action === 'coach/monthly') {
        return p4.handleMonthly(request, session)
      }
      if (action === 'coach/events') {
        return insights.handleEvents(request, session)
      }
      if (action === 'coach/state') {
        if (request.method !== 'PUT') return response(405, { error: 'method-not-allowed' })
        const body = await request.json().catch(() => null)
        const pacing = typeof body?.pacing === 'string' && ALLOWED_PACING.has(body.pacing) ? body.pacing : null
        let riskWindows
        if (Array.isArray(body?.riskWindows)) {
          riskWindows = body.riskWindows
            .filter(
              (w) =>
                w &&
                typeof w === 'object' &&
                Number.isInteger(w.weekday) &&
                w.weekday >= 1 &&
                w.weekday <= 7 &&
                Number.isInteger(w.hour) &&
                w.hour >= 0 &&
                w.hour <= 23,
            )
            .slice(0, 2)
            .map((w) => ({ weekday: w.weekday, hour: w.hour }))
        }
        db.updatePacing(session.id, pacing, new Date(now()).toISOString(), riskWindows)
        return response(204)
      }
      return response(404, { error: 'not-found' })
    },

    getRiskWindows(userId) {
      const settings = db.getSettings(userId)
      if (!settings?.enabled || !settings?.push) return []
      return Array.isArray(settings.risk_windows) ? settings.risk_windows : []
    },

    recordTgAction(userId, outcome) {
      if (!userId || !outcome) return
      safeRecordEvent({
        ts: now(),
        userId,
        event: 'tg_action',
        kind: 'telegram',
        source: 'telegram',
        outcome,
      })
    },

    async personalizePush(userId, reminder, records, userSettings) {
      if (!enabled || !deepseek) return null
      return personalizePush({
        userId,
        reminder,
        records,
        userSettings,
        coachDb: db,
        deepseek,
        model: models.fast,
        limitsConfig,
        now,
      })
    },
  }
}
