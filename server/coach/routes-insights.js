import { validateWeeklyInsights } from '../../src/engine/coach/weekly.ts'
import { ru } from '../../src/content/ru.ts'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'

const ALLOWED_CLIENT_EVENTS = new Set([
  'nudge_shown', 'nudge_action', 'nudge_dismissed', 'nudge_outcome',
  'line_shown', 'bridge_applied', 'bridge_undone', 'bridge_dismissed',
])
const ALLOWED_LEVERS = new Set([
  'lossAversion', 'patternExposure', 'futurePacing', 'identityStake',
  'momentumChallenge', 'compassion', 'aveReset',
])
const ALLOWED_PACING = new Set(['afterLapse', 'overload', 'momentum', 'steady'])
const ALLOWED_TONES = new Set(['soft', 'direct', 'hard'])
const ALLOWED_SLOTS = new Set(['morning', 'day', 'evening', 'night'])
const ALLOWED_SOURCES = new Set(['ai', 'local'])
const ALLOWED_OUTCOMES = new Set([
  'acted', 'completed_1h', 'dismissed', 'ignored', 'openSos', 'miniHabit',
  'levelUp', 'openThought', 'openLapseReview', 'create_task', 'split_task',
  'reschedule_tasks', 'mark_mini', 'create_habit', 'update_habit', 'update_task',
  'update_goal', 'update_skill', 'link_goal', 'add_skill_cards', 'add_recovery_item',
  'navigate',
])

export { ALLOWED_PACING }

export function createCoachInsightsHandlers({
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
      safeRecordEvent({
        ts: currentTime,
        userId: session.id,
        event: 'insights_cached',
        kind: 'insights',
        source: 'ai',
        model: models.deep,
        promptVersion: PROMPT_VERSION,
        latencyMs: 0,
      })
      return response(200, cached)
    }

    const system = SYSTEM_PROMPTS.insights
    const user = userFor('insights', brief)
    const bannedWords = ru.coachAi.lexicon.pushBanned
    let successResult = null
    let lastFailReason = 'invalid-insights'

    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptStart = now()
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
        const latencyMs = Math.max(0, now() - attemptStart)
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
          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: 'insights_served',
            kind: 'insights',
            source: 'ai',
            model: models.deep,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          successResult = { cards: validation.cards, usage: res.usage }
          break
        }
        lastFailReason = validation.reason || 'invalid-insights'
        safeRecordEvent({
          ts: now(),
          userId: session.id,
          event: 'insights_validation_fail',
          kind: 'insights',
          source: 'ai',
          model: models.deep,
          promptVersion: PROMPT_VERSION,
          latencyMs,
          reason: lastFailReason,
        })
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'insights', model: models.deep, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!successResult) {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'insights_fallback',
        kind: 'insights',
        source: 'local',
        model: models.deep,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
      return response(204)
    }

    // Кэш на 14 дней (до конца следующей недели)
    const expiresIso = new Date(currentTime + 14 * 86_400_000).toISOString()
    db.setCache(session.id, 'insights', cacheKey, { cards: successResult.cards }, expiresIso)
    return response(200, { cards: successResult.cards })
  }

  async function handleEvents(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || !ALLOWED_CLIENT_EVENTS.has(body.event)) {
      return response(400, { error: 'invalid-event' })
    }
    safeRecordEvent({
      ts: now(),
      userId: session.id,
      event: body.event,
      kind: 'client',
      lever: ALLOWED_LEVERS.has(body.lever) ? body.lever : null,
      pacing: ALLOWED_PACING.has(body.pacing) ? body.pacing : null,
      tone: ALLOWED_TONES.has(body.tone) ? body.tone : null,
      slot: ALLOWED_SLOTS.has(body.slot) ? body.slot : null,
      source: ALLOWED_SOURCES.has(body.source) ? body.source : null,
      promptVersion: PROMPT_VERSION,
      outcome: ALLOWED_OUTCOMES.has(body.outcome) ? body.outcome : null,
    })
    return response(204)
  }

  return { handleInsights, handleEvents }
}
