import { parseBrief, allowedNumbers } from '../../src/engine/coach/brief.ts'
import {
  validateAiProposals,
  validateChatWidgets,
  validateMemoryNote,
  validateMemoryUpdates,
} from '../../src/engine/coach/bridges.ts'
import { assessCrisisTrajectory } from '../../src/engine/coach/crisis.ts'
import { validateCoachText, validateTherapistReply } from '../../src/engine/coach/validate.ts'
import { ru } from '../../src/content/ru.ts'
import { scrub, scrubValue } from './scrub.js'
import { checkLimits } from './limits.js'
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor } from './prompts.js'
import { compactChatSnapshot, MAX_CHAT_USER_BYTES, readBoundedJsonBody } from './chat-context.js'
import { parseChatSnapshot, parseClinicalContext } from './chat-snapshot-schema.js'

const STREAM_META_MARKER = '---STRIDE_META---'

function sanitizeStreamChunk(text) {
  return text.replace(/[*_`#]+/g, '')
}

function sanitizeTherapistProse(text) {
  return text
    .replace(/[*_`#]+/g, '')
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseMetaTrailer(rawTail) {
  if (!rawTail) return {}
  const trimmed = rawTail.trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return {}
  try {
    return JSON.parse(trimmed.slice(start, end + 1))
  } catch {
    return {}
  }
}

function sseFrame(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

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
    const channel = body?.channel === 'telegram' ? 'telegram' : 'app'
    const isAppChannel = channel === 'app'
    const wantsStream = isAppChannel && body?.stream === true
    const maxInputLen = isAppChannel ? 3000 : 400
    const rawMsg = typeof body?.message === 'string' ? body.message.trim() : ''
    if (rawMsg.length < 2 || rawMsg.length > maxInputLen) return response(400, { error: 'invalid-message' })

    const historyLimit = isAppChannel ? 20 : 8
    const historyItemCap = isAppChannel ? 1800 : 680
    const validHistoryEntries = Array.isArray(body?.history)
      ? body.history.filter(
          (message) =>
            message &&
            (message.role === 'user' || message.role === 'assistant') &&
            typeof message.text === 'string' &&
            message.text.trim().length > 0,
        )
      : []
    const crisisHistory = validHistoryEntries.filter((message) => message.role === 'user').map((message) => message.text)
    const historyEntries = validHistoryEntries.slice(-historyLimit)
    const history = historyEntries.map((message) => ({
      role: message.role,
      text: message.text.trim().slice(0, historyItemCap),
    }))

    const rawTc = body?.thoughtContext
    const parsedTc = rawTc && typeof rawTc === 'object'
      ? {
          date: typeof rawTc.date === 'string' ? rawTc.date.trim().slice(0, 20) : '',
          situation: typeof rawTc.situation === 'string' ? rawTc.situation.trim().slice(0, 360) : '',
          automaticThought: typeof rawTc.automaticThought === 'string'
            ? rawTc.automaticThought.trim().slice(0, 360)
            : '',
          emotions: typeof rawTc.emotions === 'string' ? rawTc.emotions.trim().slice(0, 200) : '',
          evidenceFor: typeof rawTc.evidenceFor === 'string' ? rawTc.evidenceFor.trim().slice(0, 300) : '',
          evidenceAgainst: typeof rawTc.evidenceAgainst === 'string' ? rawTc.evidenceAgainst.trim().slice(0, 300) : '',
          balancedThought: typeof rawTc.balancedThought === 'string' ? rawTc.balancedThought.trim().slice(0, 300) : '',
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

    const tcText = validThoughtContext
      ? `${validThoughtContext.situation} ${validThoughtContext.automaticThought} ${validThoughtContext.emotions}`
      : ''
    const crisisCheck = assessCrisisTrajectory({
      currentText: `${rawMsg} ${tcText}`.trim(),
      recentUserTexts: crisisHistory,
      directPhrases: ru.coachAi.lexicon.crisis,
      urgentPhrases: ru.coachAi.lexicon.cssrsUrgent,
      hopelessnessPhrases: ru.coachAi.lexicon.cssrsHopelessness,
      acuteLossPhrases: ru.coachAi.lexicon.cssrsAcuteLoss,
    })
    if (crisisCheck.crisis) return response(200, { crisis: true, crisisLevel: crisisCheck.level })

    const parsedFullSnapshot = body?.snapshot !== undefined && body?.snapshot !== null
      ? parseChatSnapshot(body.snapshot)
      : null
    if (body?.snapshot !== undefined && body?.snapshot !== null && !parsedFullSnapshot) {
      return response(400, { error: 'invalid-snapshot' })
    }

    const existingMemoryIds = new Set(
      Array.isArray(parsedFullSnapshot?.memory)
        ? parsedFullSnapshot.memory.map((memory) => (typeof memory?.id === 'string' ? memory.id : '')).filter(Boolean)
        : [],
    )
    const existingMemoryTexts = Array.isArray(parsedFullSnapshot?.memory)
      ? parsedFullSnapshot.memory.map((memory) => (typeof memory?.text === 'string' ? memory.text : '')).filter(Boolean)
      : []

    const brief = body?.brief ? parseBrief(body.brief) : null
    let snapshot = null
    if (parsedFullSnapshot) {
      const compacted = compactChatSnapshot(
        parsedFullSnapshot,
        [
          rawMsg,
          ...history.filter((message) => message.role === 'user').map((message) => message.text),
          tcText,
        ].filter(Boolean).join(' '),
      )
      if (!compacted.ok) return response(400, { error: compacted.error })
      snapshot = compacted.snapshot
    }

    const parsedClinical = isAppChannel && body?.clinicalContext ? parseClinicalContext(body.clinicalContext) : null
    const cleanClinical = parsedClinical ? scrubValue(parsedClinical) : null
    const copingCardIds = new Set(
      Array.isArray(cleanClinical?.recoveryPillars?.copingCards)
        ? cleanClinical.recoveryPillars.copingCards.map((c) => c.id).filter(Boolean)
        : [],
    )

    const allowedNums = brief ? allowedNumbers(brief) : new Set([1, 2, 3, 4, 5, 7, 10, 15, 20, 30])
    for (const number of [1, 2, 3, 4, 5, 7, 10, 15, 20, 30]) allowedNums.add(number)
    collectNumbersFromValue(rawMsg, allowedNums)
    collectNumbersFromValue(historyEntries, allowedNums)
    if (validThoughtContext) collectNumbersFromValue(validThoughtContext, allowedNums)
    if (snapshot) collectNumbersFromValue(snapshot, allowedNums)

    const cleanThoughtContext = validThoughtContext
      ? {
          date: validThoughtContext.date,
          situation: scrub(validThoughtContext.situation),
          automaticThought: scrub(validThoughtContext.automaticThought),
          emotions: scrub(validThoughtContext.emotions),
          ...(validThoughtContext.evidenceFor ? { evidenceFor: scrub(validThoughtContext.evidenceFor) } : {}),
          ...(validThoughtContext.evidenceAgainst ? { evidenceAgainst: scrub(validThoughtContext.evidenceAgainst) } : {}),
          ...(validThoughtContext.balancedThought ? { balancedThought: scrub(validThoughtContext.balancedThought) } : {}),
          distortions: validThoughtContext.distortions,
        }
      : null
    const cleanSnapshot = snapshot ? scrubValue(snapshot) : null
    const cleanMsg = scrub(rawMsg)
    const cleanHistory = history.map((message) => ({ role: message.role, text: scrub(message.text) }))
    const cleanPayload = {
      message: cleanMsg,
      history: cleanHistory,
      channel,
      ...(cleanThoughtContext ? { thoughtContext: cleanThoughtContext } : {}),
      ...(brief ? { brief } : {}),
      ...(cleanSnapshot ? { snapshot: cleanSnapshot } : {}),
      ...(cleanClinical ? { clinicalContext: cleanClinical } : {}),
    }
    if (new TextEncoder().encode(JSON.stringify(cleanPayload)).byteLength > MAX_CHAT_USER_BYTES) {
      return response(413, { error: 'context-too-large' })
    }

    const allBanned = [
      ...ru.coachAi.lexicon.banned,
      ...ru.coachAi.lexicon.gamblingActions,
      ...ru.coachAi.lexicon.antiSycophancy,
      ...ru.coachAi.lexicon.antiDependency,
    ]
    const therapistBanned = [
      ...ru.coachAi.lexicon.gamblingActions,
      ...ru.coachAi.lexicon.antiSycophancy,
      ...ru.coachAi.lexicon.antiDependency,
    ]
    const memoryBanned = [...allBanned, ...ru.coachAi.lexicon.crisis]

    const useDeepModel = Boolean(isAppChannel && (cleanClinical || cleanThoughtContext || history.length >= 2) && models.deep)
    const primaryModel = useDeepModel ? models.deep : models.fast

    const buildChatMessages = (systemPrompt) => {
      if (!isAppChannel) {
        return [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userFor('chat', cleanPayload) },
        ]
      }
      const contextBlock = {
        channel,
        ...(cleanThoughtContext ? { thoughtContext: cleanThoughtContext } : {}),
        ...(brief ? { brief } : {}),
        ...(cleanSnapshot ? { snapshot: cleanSnapshot } : {}),
        ...(cleanClinical ? { clinicalContext: cleanClinical } : {}),
      }
      return [
        { role: 'system', content: systemPrompt },
        { role: 'system', content: `Контекст пользователя Stride (JSON):\n${JSON.stringify(contextBlock)}` },
        ...cleanHistory.map((m) => ({ role: m.role, content: m.text })),
        { role: 'user', content: cleanMsg },
      ]
    }

    const buildFallback = (reason) => {
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: 'chat_fallback',
        kind: 'chat',
        source: 'local',
        model: primaryModel,
        promptVersion: PROMPT_VERSION,
        reason,
      })
      const fallbackReply = reason === 'coach-blocked' || reason.startsWith('banned-')
        ? 'Слышу, как много сейчас напряжения и боли. Прошлый промах или сильная тяга не определяют тебя как человека — давай сделаем паузу на пару вдохов и спокойно посмотрим на мысль, которая сейчас звучит громче всего.'
        : 'Сейчас не удалось удержать соединение с моделью, но ты не один. Давай снизим давление на минуту: выбери один спокойный шаг или зафиксируй мысль в дневнике.'
      return {
        crisis: false,
        reply: fallbackReply,
        proposals: [{
          id: 'fallback-thought',
          domain: 'recovery',
          title: 'Разобрать автоматическую мысль по КПТ',
          ctaLabel: 'Открыть дневник',
          action: { kind: 'navigate', to: '/recovery?open=thought' },
        }],
        widgets: [],
        memoryNote: null,
        memoryUpdates: [],
      }
    }

    const finalizeOutputs = (rawReply, rawProposals, rawWidgets, rawUpdates, rawNote, modelUsed, latencyMs) => {
      const text = isAppChannel
        ? sanitizeTherapistProse(rawReply)
        : rawReply.replace(/[*_`#]+/g, '').replace(/\s{2,}/g, ' ').trim()
      const validation = isAppChannel
        ? validateTherapistReply(text, {
            maxChars: 2400,
            maxSentences: 28,
            bannedPhrases: therapistBanned,
          })
        : validateCoachText(text, {
            maxChars: 680,
            maxSentences: 6,
            allowedNumbers: allowedNums,
            bannedWords: allBanned,
          })
      if (!validation.ok) return { ok: false, reason: validation.reason }

      const proposals = validateAiProposals(rawProposals, snapshot, allBanned, { copingCardIds })
      const widgets = isAppChannel ? validateChatWidgets(rawWidgets, therapistBanned) : []
      const rawUpdatesList = Array.isArray(rawUpdates)
        ? rawUpdates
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
        rawUpdatesList,
        existingMemoryIds,
        existingMemoryTexts,
        memoryBanned,
      )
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
        model: modelUsed,
        promptVersion: PROMPT_VERSION,
        latencyMs,
      })
      return { ok: true, data: { reply: text, proposals, widgets, memoryNote, memoryUpdates } }
    }

    if (wantsStream && typeof deepseek.streamChat === 'function') {
      const encoder = new TextEncoder()
      const streamBody = new ReadableStream({
        async start(controller) {
          const emit = (event, payload) => {
            controller.enqueue(encoder.encode(sseFrame(event, payload)))
          }
          const startMs = performance.now()
          let modelUsed = primaryModel
          let pendingHold = ''
          let metaStarted = false
          const markerLen = STREAM_META_MARKER.length

          const handleDelta = (delta) => {
            if (metaStarted) return
            pendingHold += delta
            const idx = pendingHold.indexOf(STREAM_META_MARKER)
            if (idx !== -1) {
              const before = pendingHold.slice(0, idx)
              if (before) emit('delta', { delta: sanitizeStreamChunk(before) })
              metaStarted = true
              pendingHold = ''
              return
            }
            if (pendingHold.length > markerLen) {
              const safeChunk = pendingHold.slice(0, pendingHold.length - markerLen)
              pendingHold = pendingHold.slice(pendingHold.length - markerLen)
              if (safeChunk) emit('delta', { delta: sanitizeStreamChunk(safeChunk) })
            }
          }

          try {
            let streamed
            try {
              streamed = await deepseek.streamChat({
                kind: 'chat',
                model: primaryModel,
                messages: buildChatMessages(SYSTEM_PROMPTS.therapistStream),
                maxTokens: 1600,
                temperature: 0.52,
                timeoutMs: 32_000,
                userId: session.id,
                onDelta: handleDelta,
              })
            } catch (primaryErr) {
              if (primaryErr.status === 429 || primaryErr.code === 'coach-unavailable' || primaryErr.code === 'coach-blocked') {
                throw primaryErr
              }
              if (primaryModel !== models.fast && !metaStarted) {
                modelUsed = models.fast
                pendingHold = ''
                streamed = await deepseek.streamChat({
                  kind: 'chat',
                  model: models.fast,
                  messages: buildChatMessages(SYSTEM_PROMPTS.therapistStream),
                  maxTokens: 1400,
                  temperature: 0.52,
                  timeoutMs: 22_000,
                  userId: session.id,
                  onDelta: handleDelta,
                })
              } else {
                throw primaryErr
              }
            }

            if (!metaStarted && pendingHold) {
              const cleanLeftover = pendingHold.replace(STREAM_META_MARKER, '')
              if (cleanLeftover) emit('delta', { delta: sanitizeStreamChunk(cleanLeftover) })
            }

            const markerIdx = streamed.text.indexOf(STREAM_META_MARKER)
            const rawProse = markerIdx === -1 ? streamed.text : streamed.text.slice(0, markerIdx)
            const rawMeta = markerIdx === -1 ? '' : streamed.text.slice(markerIdx + STREAM_META_MARKER.length)
            const meta = parseMetaTrailer(rawMeta)
            const latencyMs = Math.round(performance.now() - startMs)

            const finalized = finalizeOutputs(
              rawProse,
              meta.proposals,
              meta.widgets,
              meta.memoryUpdates,
              meta.memoryNote,
              modelUsed,
              latencyMs,
            )

            db.recordUsage({
              day,
              userId: session.id,
              kind: 'chat',
              model: modelUsed,
              failure: !finalized.ok,
              hitTokens: streamed.usage?.hitTokens ?? 0,
              missTokens: streamed.usage?.missTokens ?? 0,
              outTokens: streamed.usage?.outTokens ?? 0,
              usd: streamed.usage?.usd ?? 0,
            })
            checkAlertsAfterUsage(now(), day)

            if (finalized.ok) {
              emit('done', { crisis: false, ...finalized.data })
            } else {
              emit('done', buildFallback(finalized.reason))
            }
          } catch (err) {
            db.recordUsage({ day, userId: session.id, kind: 'chat', model: modelUsed, failure: true })
            checkAlertsAfterUsage(now(), day)
            if (err.status === 429 || err.code === 'coach-unavailable') {
              emit('error', { error: err.code || 'coach-unavailable', status: err.status || 503 })
            } else {
              emit('done', buildFallback(err.code || 'upstream-error'))
            }
          } finally {
            controller.close()
          }
        },
      })

      return new Response(streamBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Accel-Buffering': 'no',
        },
      })
    }

    let chatOutput = null
    let lastFailReason = 'unknown'

    for (let attempt = 1; attempt <= 2; attempt++) {
      const attemptModel = attempt === 1 ? primaryModel : models.fast
      const startMs = performance.now()
      try {
        const res = await deepseek.complete({
          kind: 'chat',
          model: attemptModel,
          messages: buildChatMessages(isAppChannel ? SYSTEM_PROMPTS.therapistChat : SYSTEM_PROMPTS.chat),
          maxTokens: isAppChannel ? 1600 : 950,
          temperature: isAppChannel ? 0.5 : 0.45,
          timeoutMs: attemptModel === models.deep ? 32_000 : 18_000,
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const rawText = typeof res.json?.reply === 'string' ? res.json.reply.trim() : ''
        const finalized = finalizeOutputs(
          rawText,
          res.json?.proposals,
          res.json?.widgets,
          res.json?.memoryUpdates,
          res.json?.memoryNote,
          attemptModel,
          latencyMs,
        )
        if (!finalized.ok) lastFailReason = finalized.reason

        db.recordUsage({
          day,
          userId: session.id,
          kind: 'chat',
          model: attemptModel,
          failure: !finalized.ok,
          hitTokens: res.usage?.hitTokens ?? 0,
          missTokens: res.usage?.missTokens ?? 0,
          outTokens: res.usage?.outTokens ?? 0,
          usd: res.usage?.usd ?? 0,
        })
        if (finalized.ok) {
          chatOutput = finalized.data
          break
        }
      } catch (err) {
        lastFailReason = err.code || 'upstream-error'
        db.recordUsage({ day, userId: session.id, kind: 'chat', model: attemptModel, failure: true })
        checkAlertsAfterUsage(now(), day)
        if (err.status === 429 || err.code === 'coach-unavailable') throw err
      }
    }

    checkAlertsAfterUsage(now(), day)
    if (!chatOutput) {
      return response(200, buildFallback(lastFailReason))
    }
    return response(200, {
      crisis: false,
      reply: chatOutput.reply,
      proposals: chatOutput.proposals,
      widgets: chatOutput.widgets,
      memoryNote: chatOutput.memoryNote,
      memoryUpdates: chatOutput.memoryUpdates,
    })
  }
}
