import { detectCrisis } from '../../src/engine/coach/crisis.ts'
import { isDistortionId } from '../../src/engine/coach/distortions.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub } from './scrub.js'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { requestPersonal } from './request-personal.js';

export function createCoachThoughtHandler({
  db,
  deepseek,
  enabled,
  models,
  limitsConfig,
  personalContext = null,
  now,
  response,
  safeRecordEvent,
  checkAlertsAfterUsage,
  hasGamblingWords
}) {
  return async function handleThought(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })
    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'thought', day, ...limitsConfig })
    const body = await request.json().catch(() => null)
    const rawThought = typeof body?.thought === 'string' ? body.thought.trim() : ''
    if (!rawThought || rawThought.length > 500) return response(400, { error: 'invalid-thought' })
    if (detectCrisis(rawThought, ru.coachAi.lexicon.crisis)) return response(200, { crisis: true })

    const scrubbedThought = scrub(rawThought)
    const system = SYSTEM_PROMPTS.thought
    const personal = requestPersonal(personalContext, db, session.id);
    await personal.load(scrubbedThought);
    let successResult = null
    let lastFailReason = 'invalid-thought-shape'

    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptStart = now()
      try {
        const res = await deepseek.complete({
          kind: 'thought',
          model: models.fast,
          system,
          user: userFor("thought", personal.payload({ thought: scrubbedThought })),
          maxTokens: 500,
          temperature: 0.3,
          timeoutMs: 60000,
          userId: session.id,
        })
        const latencyMs = Math.max(0, now() - attemptStart)
        const json = res.json
        const valid = Boolean(
          json &&
          Array.isArray(json.distortions) &&
          json.distortions.length >= 1 &&
          json.distortions.length <= 3 &&
          json.distortions.every((distortion) => isDistortionId(distortion)) &&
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
          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: 'thought_served',
            kind: 'thought',
            source: 'ai',
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          successResult = {
            distortions: json.distortions,
            payoff: json.payoff,
            counter: json.counter,
            action: { text: json.action.text, minutes: Math.round(json.action.minutes) },
            usage: res.usage,
          }
          break
        }
        safeRecordEvent({
          ts: now(),
          userId: session.id,
          event: 'thought_validation_fail',
          kind: 'thought',
          source: 'ai',
          model: models.fast,
          promptVersion: PROMPT_VERSION,
          latencyMs,
          reason: lastFailReason,
        })
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'thought', model: models.fast, failure: true, ...err.usage })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!personal.current())
      return response(204);
    if (!successResult) {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'thought_fallback',
        kind: 'thought',
        source: 'local',
        model: models.fast,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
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
}
