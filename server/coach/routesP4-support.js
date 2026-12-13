import { detectCrisis } from '../../src/engine/coach/crisis.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub } from './scrub.js'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { requestPersonal } from './request-personal.js';

const CJK_OR_MD_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]|[*#_`]/
const str = (value, maxLen) =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLen && !CJK_OR_MD_RE.test(value)

export function createCoachRecoveryHandlers({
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
  async function handleLapse(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'lapse', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const what = typeof body?.whatHappened === 'string' ? body.whatHappened.trim() : ''
    if (what.length < 4 || what.length > 600) return response(400, { error: 'invalid-lapse' })
    const parts = [
      what,
      typeof body?.triggers === 'string' ? body.triggers.trim() : '',
      typeof body?.thoughts === 'string' ? body.thoughts.trim() : '',
      typeof body?.feelings === 'string' ? body.feelings.trim() : '',
      typeof body?.whatHelped === 'string' ? body.whatHelped.trim() : '',
    ].filter(Boolean)
    if (detectCrisis(parts.join(' '), ru.coachAi.lexicon.crisis)) return response(200, { crisis: true })

    const payload = {
      whatHappened: scrub(what.slice(0, 350)),
      triggers: typeof body?.triggers === 'string' ? scrub(body.triggers.trim().slice(0, 200)) : '',
      thoughts: typeof body?.thoughts === 'string' ? scrub(body.thoughts.trim().slice(0, 250)) : '',
      feelings: typeof body?.feelings === 'string' ? scrub(body.feelings.trim().slice(0, 150)) : '',
      whatHelped: typeof body?.whatHelped === 'string' ? scrub(body.whatHelped.trim().slice(0, 200)) : '',
    }
    const personal = requestPersonal(personalContext, db, session.id);
    await personal.load(parts.join(" "));
    let successResult = null
    let lastFailReason = 'unknown'

    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'lapse',
          model: models.fast,
          system: SYSTEM_PROMPTS.lapse,
          user: userFor('lapse', personal.payload(payload)),
          maxTokens: 280,
          temperature: 0.4,
          timeoutMs: 60000,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const json = res.json
        const chainOk = json && Array.isArray(json.chain) &&
          json.chain.length >= 2 && json.chain.length <= 5 &&
          json.chain.every((step) => str(step, 100) && !hasGamblingWords(step, ru.coachAi.lexicon.banned))
        const breakOk = json && str(json.breakPoint, 160) &&
          !hasGamblingWords(json.breakPoint, ru.coachAi.lexicon.banned)
        const barrierOk = json && str(json.barrier, 100) &&
          !hasGamblingWords(json.barrier, ru.coachAi.lexicon.gamblingActions) &&
          !hasGamblingWords(json.barrier, ru.coachAi.lexicon.banned)
        const valid = Boolean(chainOk && breakOk && barrierOk)
        if (!valid) lastFailReason = !chainOk ? 'invalid-chain' : !breakOk ? 'invalid-breakpoint' : 'invalid-barrier'

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'lapse',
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
            event: 'lapse_served',
            kind: 'lapse',
            source: 'ai',
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          successResult = {
            crisis: false,
            chain: json.chain.map((step) => step.trim()),
            breakPoint: json.breakPoint.trim(),
            barrier: json.barrier.trim(),
          }
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'lapse', model: models.fast, failure: true, ...err.usage })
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
        event: 'lapse_fallback',
        kind: 'lapse',
        source: 'local',
        model: models.fast,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
      return response(204)
    }
    return response(200, successResult)
  }

  async function handleSuggestHabits(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'suggest', day, ...limitsConfig })

    const body = await request.json().catch(() => null)
    const goalTitle = typeof body?.goalTitle === 'string' ? body.goalTitle.trim() : ''
    if (goalTitle.length < 3 || goalTitle.length > 160) return response(400, { error: 'invalid-goal' })
    if (detectCrisis(goalTitle, ru.coachAi.lexicon.crisis)) return response(200, { crisis: true, habits: [] })

    const cleanGoal = scrub(goalTitle)
    const personal = requestPersonal(personalContext, db, session.id);
    await personal.load(cleanGoal);
    let successHabits = null
    let lastFailReason = 'unknown'
    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'suggest',
          model: models.fast,
          system: SYSTEM_PROMPTS.suggestHabits,
          user: userFor('suggestHabits', personal.payload({ goal: cleanGoal })),
          maxTokens: 420,
          temperature: 0.6,
          timeoutMs: 60000,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const list = res.json?.habits
        const valid = Array.isArray(list) && list.length === 3 && list.every((habit) =>
          habit &&
          str(habit.title, 60) &&
          str(habit.mini, 80) &&
          str(habit.full, 90) &&
          str(habit.anchor, 75) &&
          str(habit.fallback, 80) &&
          (habit.time === null || habit.time === undefined || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(habit.time))) &&
          !hasGamblingWords(`${habit.title} ${habit.mini} ${habit.full}`, ru.coachAi.lexicon.gamblingActions))
        if (!valid) lastFailReason = 'invalid-habit-suggestions'

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'suggest',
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
            event: 'suggest_served',
            kind: 'suggest',
            source: 'ai',
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          successHabits = list.map((habit) => ({
            title: habit.title.trim(),
            mini: habit.mini.trim(),
            full: habit.full.trim(),
            anchor: habit.anchor.trim(),
            fallback: habit.fallback.trim(),
            time: typeof habit.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(habit.time) ? habit.time : '08:30',
          }))
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'suggest', model: models.fast, failure: true, ...err.usage })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!personal.current())
      return response(204);
    if (!successHabits) {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'suggest_fallback',
        kind: 'suggest',
        source: 'local',
        model: models.fast,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
      return response(204)
    }
    return response(200, { crisis: false, habits: successHabits })
  }

  return { handleLapse, handleSuggestHabits }
}
