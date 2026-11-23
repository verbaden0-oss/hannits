import { validateMonthlySummary } from '../../src/engine/coach/monthly.ts'
import { ru } from '../../src/content/ru.ts'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'

export function createCoachMonthlyHandler({
  db,
  deepseek,
  enabled,
  models,
  limitsConfig,
  now,
  response,
  safeRecordEvent,
  checkAlertsAfterUsage,
}) {
  return async function handleMonthly(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'monthly', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const month = typeof body?.month === 'string' ? body.month.trim() : ''
    const brief = body?.brief ?? null
    if (!/^\d{4}-\d{2}$/.test(month) || !brief || typeof brief !== 'object' || brief.v !== 1) {
      return response(400, { error: 'invalid-monthly-brief' })
    }

    const cacheKey = `v${PROMPT_VERSION}:${models.deep}:${month}`
    const nowIso = new Date(currentTime).toISOString()
    const cached = db.getCache(session.id, 'monthly', cacheKey, nowIso)
    if (cached) {
      safeRecordEvent({
        ts: currentTime,
        userId: session.id,
        event: 'monthly_cached',
        kind: 'monthly',
        source: 'ai',
        model: models.deep,
        promptVersion: PROMPT_VERSION,
        latencyMs: 0,
      })
      return response(200, cached)
    }

    let letter = null
    let lastFailReason = 'unknown'
    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'monthly',
          model: models.deep,
          system: SYSTEM_PROMPTS.monthly,
          user: userFor('monthly', brief),
          maxTokens: 320,
          temperature: 0.4,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const text = typeof res.json?.letter === 'string' ? res.json.letter.trim() : ''
        const validation = validateMonthlySummary(text, brief, [
          ...ru.coachAi.lexicon.banned,
          ...ru.coachAi.lexicon.pushBanned,
        ])
        if (!validation.ok) lastFailReason = validation.reason

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'monthly',
          model: models.deep,
          failure: !validation.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })
        if (validation.ok) {
          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: 'monthly_served',
            kind: 'monthly',
            source: 'ai',
            model: models.deep,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          letter = text
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'monthly', model: models.deep, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!letter) {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'monthly_fallback',
        kind: 'monthly',
        source: 'local',
        model: models.deep,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
      return response(204)
    }

    const result = { month, letter }
    const expiresIso = new Date(currentTime + 35 * 86_400_000).toISOString()
    db.setCache(session.id, 'monthly', cacheKey, result, expiresIso)
    return response(200, result)
  }
}
