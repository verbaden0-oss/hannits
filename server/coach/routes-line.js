import { parseBrief, briefKey, allowedNumbers } from '../../src/engine/coach/brief.ts'
import { validateCoachText } from '../../src/engine/coach/validate.ts'
import { ru } from '../../src/content/ru.ts'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { requestPersonal } from './request-personal.js';
import { createSingleFlight } from './single-flight.js';

export function createCoachLineHandler({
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
  getSlotExpiryIso
}) {
  const once = createSingleFlight();
  return async function handleLine(request, session) {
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
    const personal = requestPersonal(personalContext, db, session.id);

    const key = personal.cacheKey(`v${PROMPT_VERSION}:${models.fast}:${briefKey(brief)}`)
    const nowIso = new Date(currentTime).toISOString()
    const cached = db.getCache(session.id, 'line', key, nowIso)
    if (cached) {
      safeRecordEvent({
        ts: currentTime,
        userId: session.id,
        event: 'line_cached',
        kind: 'line',
        lever: brief.lever ?? null,
        pacing: brief.pacing,
        tone: brief.tone,
        slot: brief.slot,
        source: 'ai',
        model: models.fast,
        promptVersion: PROMPT_VERSION,
        latencyMs: 0,
      })
      return response(200, cached)
    }
    return once(`${session.id}:line:${key}`, async () => {
      const system = SYSTEM_PROMPTS.line;
      await personal.load([brief.message?.title, brief.message?.taskTitle, brief.message?.identity].filter(Boolean).join(" "), { background: true });
      const allowedNums = allowedNumbers(brief);
      const validationRules = {
        maxChars: brief.limits.maxChars,
        maxSentences: brief.limits.maxSentences,
        allowedNumbers: allowedNums,
        bannedWords: ru.coachAi.lexicon.banned
      };
      let successResult = null;
      let lastFailReason = "unknown";
      for (let attempt = 0;attempt < 2; attempt++) {
        const attemptStart = now();
        try {
          const res = await deepseek.complete({
kind:"line",
model:models.fast,
system,
user:userFor("line",personal.payload(brief)),
maxTokens:200,
temperature:0.7,
timeoutMs:45000,
enableThinking:false, 
userId:session.id
})                                                                                           ;
          const latencyMs = Math.max(0, now() - attemptStart);
          const text = res.json?.text;
          const lever = brief.lever;    
          let valid = false;
          let failReason = null;
          if (!text || typeof text !== "string") {
            failReason = "missing-text";
          } else if (lever !== brief.lever) {
            failReason = "lever-mismatch";
          } else {
            const validation = validateCoachText(text, validationRules);
            if (validation.ok) {
              valid = true;
              successResult = { text, lever, usage: res.usage, latencyMs };
            } else {
              failReason = validation.reason;
            }
          }
          db.recordUsage({
            day,
            userId: session.id,
            kind: "line",
            model: models.fast,
            failure: !valid,
            hitTokens: res.usage?.hitTokens ?? 0,
            missTokens: res.usage?.missTokens ?? 0,
            outTokens: res.usage?.outTokens ?? 0,
            usd: res.usage?.usd ?? 0
          });
          if (valid) {
            safeRecordEvent({
              ts: now(),
              userId: session.id,
              event: "line_served",
              kind: "line",
              lever: brief.lever ?? null,
              pacing: brief.pacing,
              tone: brief.tone,
              slot: brief.slot,
              source: "ai",
              model: models.fast,
              promptVersion: PROMPT_VERSION,
              latencyMs
            });
            break;
          }
          lastFailReason = failReason || "validation-failed";
          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: "line_validation_fail",
            kind: "line",
            lever: brief.lever ?? null,
            pacing: brief.pacing,
            tone: brief.tone,
            slot: brief.slot,
            source: "ai",
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
            reason: lastFailReason
          });
        } catch (err) {
          const latencyMs = Math.max(0, now() - attemptStart);
          lastFailReason = err.code || "upstream-error";
          db.recordUsage({ day, userId: session.id, kind: "line", model: models.fast, failure: true, ...err.usage });
          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: "line_fallback",
            kind: "line",
            lever: brief.lever ?? null,
            pacing: brief.pacing,
            tone: brief.tone,
            slot: brief.slot,
            source: "local",
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
            reason: lastFailReason
          });
          checkAlertsAfterUsage(now(), day);
          if (err.status === 429 || err.code === "coach-unavailable")
            throw err;
        }
      }
      checkAlertsAfterUsage(now(), day);
      if (!successResult) {
        safeRecordEvent({
          ts: now(),
          userId: session.id,
          event: "line_fallback",
          kind: "line",
          lever: brief.lever ?? null,
          pacing: brief.pacing,
          tone: brief.tone,
          slot: brief.slot,
          source: "local",
          model: models.fast,
          promptVersion: PROMPT_VERSION,
          reason: lastFailReason
        });
        return response(204);
      }
      if (!personal.current())
        return response(204);
      const expiresIso = getSlotExpiryIso(currentTime, brief.hour);
      db.setCache(session.id, "line", key, { text: successResult.text, lever: successResult.lever }, expiresIso);
      return response(200, { text: successResult.text, lever: successResult.lever });
    })
  }
}
