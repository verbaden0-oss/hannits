import { isDistortionId } from '../../src/engine/coach/distortions.ts'
import { parseGeneratedDistortionExercise } from '../../src/engine/cognitiveDistortions.ts'
import { ru } from '../../src/content/ru.ts'
import { checkLimits } from './limits.js'
import { DISTORTION_EXERCISE_PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'

export function createCoachDistortionExerciseHandler({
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
  return async function handleDistortionExercise(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })
    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const body = await request.json().catch(() => null)
    const distortionId = body?.distortionId
    if (!isDistortionId(distortionId)) return response(400, { error: 'invalid-distortion' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'distortionExercise', day, ...limitsConfig })
    const distortion = ru.coachAi.distortions[distortionId]
    const user = userFor('distortionExercise', {
      distortionId,
      name: distortion.name,
      hint: distortion.hint,
    })
    const attemptStart = now()
    try {
      const result = await deepseek.complete({
        kind: 'distortionExercise',
        model: models.fast,
        system: SYSTEM_PROMPTS.distortionExercise,
        user,
        maxTokens: 220,
        temperature: 0.45,
        timeoutMs: 15_000,
        userId: session.id,
      })
      const latencyMs = Math.max(0, now() - attemptStart)
      const exercise = parseGeneratedDistortionExercise(result.json)
      db.recordUsage({
        day,
        userId: session.id,
        kind: 'distortionExercise',
        model: models.fast,
        failure: !exercise,
        hitTokens: result.usage?.hitTokens ?? 0,
        missTokens: result.usage?.missTokens ?? 0,
        outTokens: result.usage?.outTokens ?? 0,
        usd: result.usage?.usd ?? 0,
      })
      checkAlertsAfterUsage(now(), day)
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: exercise ? 'distortion_exercise_served' : 'distortion_exercise_fallback',
        kind: 'distortionExercise',
        source: exercise ? 'ai' : 'local',
        model: models.fast,
        promptVersion: DISTORTION_EXERCISE_PROMPT_VERSION,
        latencyMs,
      })
      return exercise ? response(200, { exercise }) : response(204)
    } catch (error) {
      db.recordUsage({ day, userId: session.id, kind: 'distortionExercise', model: models.fast, failure: true })
      checkAlertsAfterUsage(now(), day)
      throw error
    }
  }
}
