import { isDistortionId } from '../../src/engine/coach/distortions.ts'
import { isMungerTendencyId } from '../../src/engine/coach/munger-tendencies.ts'
import { parseGeneratedMungerExample } from '../../src/engine/mungerTraining.ts'
import { ru } from '../../src/content/ru.ts'
import { checkLimits } from './limits.js'
import {
  DISTORTION_EXERCISE_PROMPT_VERSION,
  MUNGER_EXERCISE_PROMPT_VERSION,
  SYSTEM_PROMPTS,
  userFor,
} from './prompts.js'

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
    let user
    let system
    let promptVersion
    if (body?.tendencyId !== undefined) {
      const tendencyId = body.tendencyId
      if (!isMungerTendencyId(tendencyId)) return response(400, { error: 'invalid-tendency' })
      const tendency = ru.munger.tendencies[tendencyId]
      user = userFor('distortionExercise', {
        tendencyId,
        name: tendency.name,
        hint: tendency.hint,
      })
      system = SYSTEM_PROMPTS.mungerExercise
      promptVersion = MUNGER_EXERCISE_PROMPT_VERSION
    } else {
      // Keep clients with the just-deployed CBT exercise payload working during cache rollout.
      const distortionId = body?.distortionId
      if (!isDistortionId(distortionId)) return response(400, { error: 'invalid-distortion' })
      const distortion = ru.coachAi.distortions[distortionId]
      user = userFor('distortionExercise', {
        distortionId,
        name: distortion.name,
        hint: distortion.hint,
      })
      system = SYSTEM_PROMPTS.distortionExercise
      promptVersion = DISTORTION_EXERCISE_PROMPT_VERSION
    }

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'distortionExercise', day, ...limitsConfig })
    const attemptStart = now()
    try {
      const result = await deepseek.complete({
        kind: 'distortionExercise',
        model: models.fast,
        system,
        user,
        maxTokens: 220,
        temperature: 0.45,
        timeoutMs: 60000,
        userId: session.id,
      })
      const latencyMs = Math.max(0, now() - attemptStart)
      const exercise = parseGeneratedMungerExample(result.json)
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
        promptVersion,
        latencyMs,
      })
      return exercise ? response(200, { exercise }) : response(204)
    } catch (error) {
      db.recordUsage({ day, userId: session.id, kind: 'distortionExercise', model: models.fast, failure: true, ...error.usage })
      checkAlertsAfterUsage(now(), day)
      throw error
    }
  }
}
