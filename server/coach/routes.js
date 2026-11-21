/**
 * server/coach/routes.js — обработчики эндпоинтов Наставника /api/telegram/coach/*.
 */

import { parseBrief, briefKey, allowedNumbers } from '../../src/engine/coach/brief.ts'
import { validateCoachText } from '../../src/engine/coach/validate.ts'
import { detectCrisis } from '../../src/engine/coach/crisis.ts'
import { isDistortionId } from '../../src/engine/coach/distortions.ts'
import { validateWeeklyInsights } from '../../src/engine/coach/weekly.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub } from './scrub.js'
import { checkLimits } from './limits.js'
import { SYSTEM_PROMPTS, PROMPT_VERSION, userFor } from './prompts.js'
import { personalizePush } from './push.js'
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
  now = () => Date.now(),
}) {
  const response = (code, body, extraHeaders = {}) => {
    if (code === 204) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
    }
    return Response.json(body, { status: code, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
  }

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

  async function handleLine(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'line', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const brief = parseBrief(body?.brief ?? body)
    if (!brief) return response(400, { error: 'invalid-brief' })

    const key = `v${PROMPT_VERSION}:${models.fast}:${briefKey(brief)}`
    const nowIso = new Date(currentTime).toISOString()
    const cached = db.getCache(session.id, 'line', key, nowIso)
    if (cached) {
      return response(200, cached)
    }

    const system = SYSTEM_PROMPTS.line
    const user = userFor('line', brief)
    const allowedNums = allowedNumbers(brief)
    const validationRules = {
      maxChars: brief.limits.maxChars,
      maxSentences: brief.limits.maxSentences,
      allowedNumbers: allowedNums,
      bannedWords: ru.coachAi.lexicon.banned,
    }

    let successResult = null

    // До 2 попыток (1 исходная + 1 повтор)
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await deepseek.complete({
          kind: 'line',
          model: models.fast,
          system,
          user,
          maxTokens: 200,
          temperature: 0.7,
          timeoutMs: 12_000,
          userId: session.id,
        })

        const text = res.json?.text
        const lever = res.json?.lever

        let valid = false
        if (lever === brief.lever && text && typeof text === 'string') {
          const val = validateCoachText(text, validationRules)
          if (val.ok) {
            valid = true
            successResult = { text, lever, usage: res.usage }
          }
        }

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'line',
          model: models.fast,
          failure: !valid,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })

        if (valid) break
      } catch (err) {
        db.recordUsage({
          day,
          userId: session.id,
          kind: 'line',
          model: models.fast,
          failure: true,
        })
        if (err.status === 429 || err.code === 'coach-unavailable') {
          throw err
        }
        // coach-bad-output or validation error -> retry once
      }
    }

    if (!successResult) {
      return response(204)
    }

    const expiresIso = getSlotExpiryIso(currentTime, brief.hour)
    db.setCache(session.id, 'line', key, { text: successResult.text, lever: successResult.lever }, expiresIso)

    return response(200, { text: successResult.text, lever: successResult.lever })
  }

  async function handleThought(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'thought', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const rawThought = typeof body?.thought === 'string' ? body.thought.trim() : ''
    if (!rawThought || rawThought.length > 500) {
      return response(400, { error: 'invalid-thought' })
    }

    // Кризисный детектор до обращения к модели
    if (detectCrisis(rawThought, ru.coachAi.lexicon.crisis)) {
      return response(200, { crisis: true })
    }

    const scrubbedThought = scrub(rawThought)
    const system = SYSTEM_PROMPTS.thought
    const user = userFor('thought', { thought: scrubbedThought })

    let successResult = null

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await deepseek.complete({
          kind: 'thought',
          model: models.fast,
          system,
          user,
          maxTokens: 500,
          temperature: 0.3,
          timeoutMs: 20_000,
          userId: session.id,
        })

        const json = res.json
        const valid = Boolean(
          json &&
          Array.isArray(json.distortions) &&
          json.distortions.length >= 1 &&
          json.distortions.length <= 3 &&
          json.distortions.every((d) => isDistortionId(d)) &&
          typeof json.payoff === 'string' &&
          json.payoff.length <= 160 &&
          typeof json.counter === 'string' &&
          json.counter.length <= 220 &&
          json.action &&
          typeof json.action.text === 'string' &&
          json.action.text.length <= 90 &&
          typeof json.action.minutes === 'number' &&
          json.action.minutes >= 1 &&
          json.action.minutes <= 10 &&
          !hasGamblingWords(json.action.text, ru.coachAi.lexicon.gamblingActions)
        )

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'thought',
          model: models.fast,
          failure: !valid,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })

        if (valid) {
          successResult = {
            distortions: json.distortions,
            payoff: json.payoff,
            counter: json.counter,
            action: {
              text: json.action.text,
              minutes: Math.round(json.action.minutes),
            },
            usage: res.usage,
          }
          break
        }
      } catch (err) {
        db.recordUsage({
          day,
          userId: session.id,
          kind: 'thought',
          model: models.fast,
          failure: true,
        })
        if (err.status === 429 || err.code === 'coach-unavailable') {
          throw err
        }
      }
    }

    if (!successResult) {
      return response(204)
    }

    return response(200, {
      crisis: false,
      distortions: successResult.distortions,
      payoff: successResult.payoff,
      counter: successResult.counter,
      action: successResult.action,
    })
  }

  async function handleInsights(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'insights', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const week = typeof body?.week === 'string' ? body.week.trim() : ''
    const brief = body?.brief ?? body
    if (!week || !/^\d{4}-W\d{2}$/.test(week) || !brief || typeof brief !== 'object' || brief.v !== 1) {
      return response(400, { error: 'invalid-weekly-brief' })
    }

    const cacheKey = `v${PROMPT_VERSION}:${models.deep}:${week}`
    const nowIso = new Date(currentTime).toISOString()
    const cached = db.getCache(session.id, 'insights', cacheKey, nowIso)
    if (cached) {
      return response(200, cached)
    }

    const system = SYSTEM_PROMPTS.insights
    const user = userFor('insights', brief)
    const bannedWords = ru.coachAi.lexicon.pushBanned

    let successResult = null

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await deepseek.complete({
          kind: 'insights',
          model: models.deep,
          system,
          user,
          maxTokens: 500,
          temperature: 0.7,
          timeoutMs: 20_000,
          userId: session.id,
        })

        const validation = validateWeeklyInsights(res.json, brief, bannedWords)
        db.recordUsage({
          day,
          userId: session.id,
          kind: 'insights',
          model: models.deep,
          failure: !validation.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })

        if (validation.ok) {
          successResult = {
            cards: validation.cards,
            usage: res.usage,
          }
          break
        }
      } catch (err) {
        db.recordUsage({
          day,
          userId: session.id,
          kind: 'insights',
          model: models.deep,
          failure: true,
        })
        if (err.status === 429 || err.code === 'coach-unavailable') {
          throw err
        }
      }
    }

    if (!successResult) {
      return response(204)
    }

    // Кэш на 14 дней (до конца следующей недели)
    const expiresIso = new Date(currentTime + 14 * 86_400_000).toISOString()
    db.setCache(session.id, 'insights', cacheKey, { cards: successResult.cards }, expiresIso)

    return response(200, { cards: successResult.cards })
  }

  return {
    async dispatch(request, action, session) {
      if (action === 'coach/settings') {
        return handleSettings(request, session)
      }
      if (action === 'coach/line') {
        return handleLine(request, session)
      }
      if (action === 'coach/thought') {
        return handleThought(request, session)
      }
      if (action === 'coach/insights') {
        return handleInsights(request, session)
      }
      if (action === 'coach/state') {
        if (request.method !== 'PUT') return response(405, { error: 'method-not-allowed' })
        const body = await request.json().catch(() => null)
        const pacing = typeof body?.pacing === 'string' ? body.pacing : null
        db.updatePacing(session.id, pacing, new Date(now()).toISOString())
        return response(204)
      }
      return response(404, { error: 'not-found' })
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
