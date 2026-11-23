/**
 * server/coach/routesP4.js — обработчики P4-эндпоинтов Наставника (#112b–#112e):
 *   - POST /coach/lapse           (ДБТ-цепочка срыва)
 *   - POST /coach/suggest-habits  (3 микро-привычки по цели)
 *   - POST /coach/chat            (короткий диалог с Наставником без хранения логов)
 *   - POST /coach/monthly         (итог месяца на deepseek-v4-pro)
 */

import { parseBrief, allowedNumbers } from '../../src/engine/coach/brief.ts'
import { validateAiProposals, validateMemoryNote, validateMemoryUpdates } from '../../src/engine/coach/bridges.ts'
import { detectCrisis } from '../../src/engine/coach/crisis.ts'
import { validateCoachText } from '../../src/engine/coach/validate.ts'
import { validateMonthlySummary } from '../../src/engine/coach/monthly.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub, scrubValue } from './scrub.js'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { compactChatSnapshot, MAX_CHAT_USER_BYTES, readBoundedJsonBody } from './chat-context.js'

const CJK_OR_MD_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]|[*#_`]/

function str(v, maxLen) {
  return typeof v === 'string' && v.trim().length > 0 && v.trim().length <= maxLen && !CJK_OR_MD_RE.test(v)
}

function collectNumbersFromValue(val, out) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    out.add(Math.round(val))
    return
  }
  if (typeof val === 'string') {
    for (const m of val.match(/\b\d+\b/g) ?? []) {
      const n = parseInt(m, 10)
      if (Number.isInteger(n)) out.add(n)
    }
    return
  }
  if (Array.isArray(val)) {
    for (const item of val) collectNumbersFromValue(item, out)
    return
  }
  if (val && typeof val === 'object') {
    for (const v of Object.values(val)) collectNumbersFromValue(v, out)
  }
}

export function createCoachP4Handlers({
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
    if (what.length < 4 || what.length > 600) {
      return response(400, { error: 'invalid-lapse' })
    }
    const parts = [
      what,
      typeof body?.triggers === 'string' ? body.triggers.trim() : '',
      typeof body?.thoughts === 'string' ? body.thoughts.trim() : '',
      typeof body?.feelings === 'string' ? body.feelings.trim() : '',
      typeof body?.whatHelped === 'string' ? body.whatHelped.trim() : '',
    ].filter(Boolean)

    if (detectCrisis(parts.join(' '), ru.coachAi.lexicon.crisis)) {
      return response(200, { crisis: true })
    }

    const payload = {
      whatHappened: scrub(what.slice(0, 350)),
      triggers: typeof body?.triggers === 'string' ? scrub(body.triggers.trim().slice(0, 200)) : '',
      thoughts: typeof body?.thoughts === 'string' ? scrub(body.thoughts.trim().slice(0, 250)) : '',
      feelings: typeof body?.feelings === 'string' ? scrub(body.feelings.trim().slice(0, 150)) : '',
      whatHelped: typeof body?.whatHelped === 'string' ? scrub(body.whatHelped.trim().slice(0, 200)) : '',
    }

    let successResult = null
    let lastFailReason = 'unknown'

    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'lapse',
          model: models.fast,
          system: SYSTEM_PROMPTS.lapse,
          user: userFor('lapse', payload),
          maxTokens: 280,
          temperature: 0.4,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const json = res.json
        const chainOk =
          json &&
          Array.isArray(json.chain) &&
          json.chain.length >= 2 &&
          json.chain.length <= 5 &&
          json.chain.every((step) => str(step, 100) && !hasGamblingWords(step, ru.coachAi.lexicon.banned))
        const breakOk = json && str(json.breakPoint, 160) && !hasGamblingWords(json.breakPoint, ru.coachAi.lexicon.banned)
        const barrierOk =
          json &&
          str(json.barrier, 100) &&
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
            chain: json.chain.map((s) => s.trim()),
            breakPoint: json.breakPoint.trim(),
            barrier: json.barrier.trim(),
          }
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'lapse', model: models.fast, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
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
    if (goalTitle.length < 3 || goalTitle.length > 160) {
      return response(400, { error: 'invalid-goal' })
    }
    if (detectCrisis(goalTitle, ru.coachAi.lexicon.crisis)) {
      return response(200, { crisis: true, habits: [] })
    }

    const cleanGoal = scrub(goalTitle)
    let successHabits = null
    let lastFailReason = 'unknown'

    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'suggest',
          model: models.fast,
          system: SYSTEM_PROMPTS.suggestHabits,
          user: userFor('suggestHabits', { goal: cleanGoal }),
          maxTokens: 420,
          temperature: 0.6,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const list = res.json?.habits
        const valid =
          Array.isArray(list) &&
          list.length === 3 &&
          list.every(
            (h) =>
              h &&
              str(h.title, 60) &&
              str(h.mini, 80) &&
              str(h.full, 90) &&
              str(h.anchor, 75) &&
              str(h.fallback, 80) &&
              (h.time === null || h.time === undefined || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(h.time))) &&
              !hasGamblingWords(`${h.title} ${h.mini} ${h.full}`, ru.coachAi.lexicon.gamblingActions),
          )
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
          successHabits = list.map((h) => ({
            title: h.title.trim(),
            mini: h.mini.trim(),
            full: h.full.trim(),
            anchor: h.anchor.trim(),
            fallback: h.fallback.trim(),
            time: typeof h.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h.time) ? h.time : '08:30',
          }))
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'suggest', model: models.fast, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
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

  async function handleChat(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })

    const settings = db.getSettings(session.id)
    if (!settings.enabled) return response(403, { error: 'coach-consent-required' })

    const currentTime = now()
    const day = new Date(currentTime).toISOString().slice(0, 10)
    checkLimits({ db, userId: session.id, kind: 'chat', day, ...limitsConfig })

    const parsedBody = await readBoundedJsonBody(request)
    if (!parsedBody.ok) {
      return response(parsedBody.error === 'body-too-large' ? 413 : 400, { error: parsedBody.error })
    }
    const body = parsedBody.value
    const rawMsg = typeof body?.message === 'string' ? body.message.trim() : ''
    if (rawMsg.length < 2 || rawMsg.length > 400) {
      return response(400, { error: 'invalid-message' })
    }

    const historyEntries = Array.isArray(body?.history)
      ? body.history
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0,
          )
          .slice(-8)
      : []
    const crisisHistory = historyEntries
      .filter((m) => m.role === 'user')
      .map((m) => m.text)
    const history = historyEntries.map((m) => ({ role: m.role, text: m.text.trim().slice(0, 680) }))

    const rawTc = body?.thoughtContext
    const parsedTc =
      rawTc && typeof rawTc === 'object'
        ? {
            date: typeof rawTc.date === 'string' ? rawTc.date.trim().slice(0, 20) : '',
            situation: typeof rawTc.situation === 'string' ? rawTc.situation.trim().slice(0, 300) : '',
            automaticThought:
              typeof rawTc.automaticThought === 'string' ? rawTc.automaticThought.trim().slice(0, 300) : '',
            emotions: typeof rawTc.emotions === 'string' ? rawTc.emotions.trim().slice(0, 160) : '',
            distortions: Array.isArray(rawTc.distortions)
              ? rawTc.distortions
                  .filter((d) => typeof d === 'string' && d.trim().length > 0)
                  .map((d) => d.trim().slice(0, 40))
                  .slice(0, 5)
              : [],
          }
        : null
    const validThoughtContext =
      parsedTc && (parsedTc.automaticThought.length > 0 || parsedTc.situation.length > 0)
        ? parsedTc
        : null

    const allUserTexts = [
      rawMsg,
      ...crisisHistory,
      ...(validThoughtContext
        ? [validThoughtContext.situation, validThoughtContext.automaticThought, validThoughtContext.emotions]
        : []),
    ].join(' ')
    if (detectCrisis(allUserTexts, ru.coachAi.lexicon.crisis)) {
      return response(200, { crisis: true })
    }

    const brief = body?.brief ? parseBrief(body.brief) : null
    let snapshot = null
    if (body?.snapshot !== undefined && body.snapshot !== null) {
      const compacted = compactChatSnapshot(
        body.snapshot,
        [
          rawMsg,
          ...history.filter((m) => m.role === 'user').map((m) => m.text),
          ...(validThoughtContext
            ? [validThoughtContext.situation, validThoughtContext.automaticThought, validThoughtContext.emotions]
            : []),
        ]
          .filter(Boolean)
          .join(' '),
      )
      if (!compacted.ok) return response(400, { error: compacted.error })
      snapshot = compacted.snapshot
    }

    const allowedNums = brief ? allowedNumbers(brief) : new Set([1, 2, 3, 4, 5, 7, 10, 15, 20, 30])
    for (const n of [1, 2, 3, 4, 5, 7, 10, 15, 20, 30]) allowedNums.add(n)
    collectNumbersFromValue(rawMsg, allowedNums)
    collectNumbersFromValue(historyEntries, allowedNums)
    if (validThoughtContext) collectNumbersFromValue(validThoughtContext, allowedNums)
    if (snapshot) collectNumbersFromValue(snapshot, allowedNums)

    const existingMemoryIds = new Set(
      Array.isArray(snapshot?.memory)
        ? snapshot.memory.map((m) => (typeof m?.id === 'string' ? m.id : '')).filter(Boolean)
        : [],
    )
    const existingMemoryTexts = Array.isArray(snapshot?.memory)
      ? snapshot.memory.map((m) => (typeof m?.text === 'string' ? m.text : '')).filter(Boolean)
      : []

    const cleanThoughtContext = validThoughtContext
      ? {
          date: validThoughtContext.date,
          situation: scrub(validThoughtContext.situation),
          automaticThought: scrub(validThoughtContext.automaticThought),
          emotions: scrub(validThoughtContext.emotions),
          distortions: validThoughtContext.distortions,
        }
      : null

    const cleanPayload = {
      message: scrub(rawMsg),
      history: history.map((m) => ({ role: m.role, text: scrub(m.text.slice(0, 680)) })),
      channel: body?.channel === 'telegram' ? 'telegram' : 'app',
      ...(cleanThoughtContext ? { thoughtContext: cleanThoughtContext } : {}),
      ...(brief ? { brief } : {}),
      ...(snapshot ? { snapshot: scrubValue(snapshot) } : {}),
    }
    if (new TextEncoder().encode(JSON.stringify(cleanPayload)).byteLength > MAX_CHAT_USER_BYTES) {
      return response(413, { error: 'context-too-large' })
    }

    const allBanned = [...ru.coachAi.lexicon.banned, ...ru.coachAi.lexicon.gamblingActions]
    const memoryBanned = [...allBanned, ...ru.coachAi.lexicon.crisis]

    let chatOutput = null
    let lastFailReason = 'unknown'

    for (let attempt = 1; attempt <= 2; attempt++) {
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'chat',
          model: models.fast,
          system: SYSTEM_PROMPTS.chat,
          user: userFor('chat', cleanPayload),
          maxTokens: 950,
          temperature: 0.45,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const rawText = typeof res.json?.reply === 'string' ? res.json.reply.trim() : ''
        const text = rawText.replace(/[*_`#]+/g, '').replace(/\s{2,}/g, ' ').trim()
        const val = validateCoachText(text, {
          maxChars: 680,
          maxSentences: 6,
          allowedNumbers: allowedNums,
          bannedWords: allBanned,
        })
        if (!val.ok) lastFailReason = val.reason

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'chat',
          model: models.fast,
          failure: !val.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })

        if (val.ok) {
          const proposals = validateAiProposals(res.json?.proposals, snapshot, allBanned)
          const rawUpdates = Array.isArray(res.json?.memoryUpdates)
            ? res.json.memoryUpdates
                .filter((u) => u && typeof u === 'object' && typeof u.text === 'string')
                .map((u) => ({
                  ...u,
                  text: scrub(u.text),
                  ...(typeof u.reasoning === 'string' ? { reasoning: scrub(u.reasoning) } : {}),
                }))
                .filter(
                  (u) =>
                    !u.text.includes('[скрыто]') &&
                    !(typeof u.reasoning === 'string' && u.reasoning.includes('[скрыто]')),
                )
            : []
          const memoryUpdates = validateMemoryUpdates(
            rawUpdates,
            existingMemoryIds,
            existingMemoryTexts,
            memoryBanned,
          )
          const rawNote = res.json?.memoryNote
          const scrubbedNote =
            rawNote && typeof rawNote === 'object' && typeof rawNote.text === 'string'
              ? { category: rawNote.category, text: scrub(rawNote.text) }
              : null
          let memoryNote =
            scrubbedNote && !scrubbedNote.text.includes('[скрыто]')
              ? validateMemoryNote(scrubbedNote, existingMemoryTexts, memoryBanned)
              : null
          if (!memoryNote && memoryUpdates.length > 0 && memoryUpdates[0].op === 'add') {
            memoryNote = { category: memoryUpdates[0].category, text: memoryUpdates[0].text }
          }

          safeRecordEvent({
            ts: now(),
            userId: session.id,
            event: 'chat_served',
            kind: 'chat',
            source: 'ai',
            model: models.fast,
            promptVersion: PROMPT_VERSION,
            latencyMs,
          })
          chatOutput = { reply: text, proposals, memoryNote, memoryUpdates }
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'chat', model: models.fast, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!chatOutput) {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'chat_fallback',
        kind: 'chat',
        source: 'local',
        model: models.fast,
        promptVersion: PROMPT_VERSION,
        reason: lastFailReason,
      })
      const fallbackReply =
        lastFailReason === 'coach-blocked' || lastFailReason.startsWith('banned-word')
          ? 'Слышу, как много сейчас злости и жёсткой самокритики. Промах или усталость не делают тебя плохим человеком — как ты поддержал бы близкого друга в такой же момент? Можем разобрать эту мысль по КПТ.'
          : 'Сейчас сложно удержать фокус, давай без лишнего давления. Выбери один самый маленький шаг на пару минут или разберём тревожную мысль в дневнике.'
      return response(200, {
        crisis: false,
        reply: fallbackReply,
        proposals: [
          {
            id: 'fallback-thought',
            domain: 'recovery',
            title: 'Разобрать автоматическую мысль по КПТ',
            ctaLabel: 'Открыть дневник',
            action: { kind: 'navigate', to: '/recovery?open=thought' },
          },
        ],
        memoryNote: null,
        memoryUpdates: [],
      })
    }
    return response(200, {
      crisis: false,
      reply: chatOutput.reply,
      proposals: chatOutput.proposals,
      memoryNote: chatOutput.memoryNote,
      memoryUpdates: chatOutput.memoryUpdates,
    })
  }

  async function handleMonthly(request, session) {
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
        const val = validateMonthlySummary(text, brief, [
          ...ru.coachAi.lexicon.banned,
          ...ru.coachAi.lexicon.pushBanned,
        ])
        if (!val.ok) lastFailReason = val.reason

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'monthly',
          model: models.deep,
          failure: !val.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })

        if (val.ok) {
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

  return {
    handleLapse,
    handleSuggestHabits,
    handleChat,
    handleMonthly,
  }
}
