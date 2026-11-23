import { parseBrief, allowedNumbers } from '../../src/engine/coach/brief.ts'
import { validateAiProposals, validateMemoryNote, validateMemoryUpdates } from '../../src/engine/coach/bridges.ts'
import { detectCrisis } from '../../src/engine/coach/crisis.ts'
import { validateCoachText } from '../../src/engine/coach/validate.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub, scrubValue } from './scrub.js'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { compactChatSnapshot, MAX_CHAT_USER_BYTES, readBoundedJsonBody } from './chat-context.js'

function collectNumbersFromValue(value, out) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.add(Math.round(value))
    return
  }
  if (typeof value === 'string') {
    for (const match of value.match(/\b\d+\b/g) ?? []) {
      const number = parseInt(match, 10)
      if (Number.isInteger(number)) out.add(number)
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbersFromValue(item, out)
    return
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectNumbersFromValue(item, out)
  }
}

export function createCoachChatHandler({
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
  return async function handleChat(request, session) {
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
    if (rawMsg.length < 2 || rawMsg.length > 400) return response(400, { error: 'invalid-message' })

    const historyEntries = Array.isArray(body?.history)
      ? body.history
          .filter((message) =>
            message &&
            (message.role === 'user' || message.role === 'assistant') &&
            typeof message.text === 'string' &&
            message.text.trim().length > 0)
          .slice(-8)
      : []
    const crisisHistory = historyEntries.filter((message) => message.role === 'user').map((message) => message.text)
    const history = historyEntries.map((message) => ({
      role: message.role,
      text: message.text.trim().slice(0, 680),
    }))

    const rawTc = body?.thoughtContext
    const parsedTc = rawTc && typeof rawTc === 'object'
      ? {
          date: typeof rawTc.date === 'string' ? rawTc.date.trim().slice(0, 20) : '',
          situation: typeof rawTc.situation === 'string' ? rawTc.situation.trim().slice(0, 300) : '',
          automaticThought: typeof rawTc.automaticThought === 'string'
            ? rawTc.automaticThought.trim().slice(0, 300)
            : '',
          emotions: typeof rawTc.emotions === 'string' ? rawTc.emotions.trim().slice(0, 160) : '',
          distortions: Array.isArray(rawTc.distortions)
            ? rawTc.distortions
                .filter((distortion) => typeof distortion === 'string' && distortion.trim().length > 0)
                .map((distortion) => distortion.trim().slice(0, 40))
                .slice(0, 5)
            : [],
        }
      : null
    const validThoughtContext = parsedTc && (parsedTc.automaticThought.length > 0 || parsedTc.situation.length > 0)
      ? parsedTc
      : null

    const allUserTexts = [
      rawMsg,
      ...crisisHistory,
      ...(validThoughtContext
        ? [validThoughtContext.situation, validThoughtContext.automaticThought, validThoughtContext.emotions]
        : []),
    ].join(' ')
    if (detectCrisis(allUserTexts, ru.coachAi.lexicon.crisis)) return response(200, { crisis: true })

    const brief = body?.brief ? parseBrief(body.brief) : null
    let snapshot = null
    if (body?.snapshot !== undefined && body.snapshot !== null) {
      const compacted = compactChatSnapshot(
        body.snapshot,
        [
          rawMsg,
          ...history.filter((message) => message.role === 'user').map((message) => message.text),
          ...(validThoughtContext
            ? [validThoughtContext.situation, validThoughtContext.automaticThought, validThoughtContext.emotions]
            : []),
        ].filter(Boolean).join(' '),
      )
      if (!compacted.ok) return response(400, { error: compacted.error })
      snapshot = compacted.snapshot
    }

    const allowedNums = brief ? allowedNumbers(brief) : new Set([1, 2, 3, 4, 5, 7, 10, 15, 20, 30])
    for (const number of [1, 2, 3, 4, 5, 7, 10, 15, 20, 30]) allowedNums.add(number)
    collectNumbersFromValue(rawMsg, allowedNums)
    collectNumbersFromValue(historyEntries, allowedNums)
    if (validThoughtContext) collectNumbersFromValue(validThoughtContext, allowedNums)
    if (snapshot) collectNumbersFromValue(snapshot, allowedNums)

    const existingMemoryIds = new Set(
      Array.isArray(snapshot?.memory)
        ? snapshot.memory.map((memory) => (typeof memory?.id === 'string' ? memory.id : '')).filter(Boolean)
        : [],
    )
    const existingMemoryTexts = Array.isArray(snapshot?.memory)
      ? snapshot.memory.map((memory) => (typeof memory?.text === 'string' ? memory.text : '')).filter(Boolean)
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
      history: history.map((message) => ({ role: message.role, text: scrub(message.text.slice(0, 680)) })),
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
        const validation = validateCoachText(text, {
          maxChars: 680,
          maxSentences: 6,
          allowedNumbers: allowedNums,
          bannedWords: allBanned,
        })
        if (!validation.ok) lastFailReason = validation.reason

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'chat',
          model: models.fast,
          failure: !validation.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })
        if (validation.ok) {
          const proposals = validateAiProposals(res.json?.proposals, snapshot, allBanned)
          const rawUpdates = Array.isArray(res.json?.memoryUpdates)
            ? res.json.memoryUpdates
                .filter((update) => update && typeof update === 'object' && typeof update.text === 'string')
                .map((update) => ({
                  ...update,
                  text: scrub(update.text),
                  ...(typeof update.reasoning === 'string' ? { reasoning: scrub(update.reasoning) } : {}),
                }))
                .filter((update) =>
                  !update.text.includes('[скрыто]') &&
                  !(typeof update.reasoning === 'string' && update.reasoning.includes('[скрыто]')))
            : []
          const memoryUpdates = validateMemoryUpdates(
            rawUpdates,
            existingMemoryIds,
            existingMemoryTexts,
            memoryBanned,
          )
          const rawNote = res.json?.memoryNote
          const scrubbedNote = rawNote && typeof rawNote === 'object' && typeof rawNote.text === 'string'
            ? { category: rawNote.category, text: scrub(rawNote.text) }
            : null
          let memoryNote = scrubbedNote && !scrubbedNote.text.includes('[скрыто]')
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
      const fallbackReply = lastFailReason === 'coach-blocked' || lastFailReason.startsWith('banned-word')
        ? 'Слышу, как много сейчас злости и жёсткой самокритики. Промах или усталость не делают тебя плохим человеком — как ты поддержал бы близкого друга в такой же момент? Можем разобрать эту мысль по КПТ.'
        : 'Сейчас сложно удержать фокус, давай без лишнего давления. Выбери один самый маленький шаг на пару минут или разберём тревожную мысль в дневнике.'
      return response(200, {
        crisis: false,
        reply: fallbackReply,
        proposals: [{
          id: 'fallback-thought',
          domain: 'recovery',
          title: 'Разобрать автоматическую мысль по КПТ',
          ctaLabel: 'Открыть дневник',
          action: { kind: 'navigate', to: '/recovery?open=thought' },
        }],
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
}
