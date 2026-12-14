import { RETRY_EFFORT } from './effort.js'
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
import { PROMPT_VERSION, SYSTEM_PROMPTS, userFor, KNOWLEDGE_PROMPT } from './prompts.js';
import { compactChatSnapshot, MAX_CHAT_USER_BYTES, readBoundedJsonBody } from './chat-context.js'
import { parseChatSnapshot, parseClinicalContext } from './chat-snapshot-schema.js'
import { randomUUID } from 'crypto';
import { requestPersonal } from './request-personal.js';
import { readPersonaForChat } from './persona-chat.js';
import { parseOpenLoop, validateFollowUp, computeNotBefore, LOOP_TTL_MS } from './open-loop.js';
import { recordChatClaims } from './claims-chat.js';
import { parseSessionRecap } from './session-recap.js';
import { createTiming } from '../shared/timing.js';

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
const errorCode = (err) => typeof err?.code === "string" ? err.code : "upstream-error";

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
  personalContext = null,
  now,
  response,
  safeRecordEvent,
  checkAlertsAfterUsage,
  onPersonaChange = () => {},
  log = console.log
}) {
  return async function handleChat(request, session) {
    if (request.method !== 'POST') return response(405, { error: 'method-not-allowed' })
    if (!enabled || !deepseek) return response(503, { error: 'coach-disabled' })
    const timing = createTiming();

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
    const historyEntries = body?.historyScope === "standard" ? validHistoryEntries.slice(-historyLimit) : []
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
    const cleanClinical = isAppChannel ? parseClinicalContext(body?.clinicalContext) : null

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
    const persona = scrubValue(readPersonaForChat(db, session.id, rawMsg));
    const recapInput = parseSessionRecap(body?.previousSession);
    const previousSession = recapInput ? { daysAgo: recapInput.daysAgo, text: scrub(recapInput.text) } : null;
    const openLoopInput = isAppChannel ? parseOpenLoop(body?.openLoop) : null;
    const openLoop = openLoopInput ? { daysAgo: openLoopInput.daysAgo, question: scrub(openLoopInput.question) } : null;
    const agentSummaryRaw = isAppChannel && typeof db.getAgentState === "function" ? db.getAgentState(session.id)?.situationSummary : "";
    const agentSummary = typeof agentSummaryRaw === "string" && agentSummaryRaw.trim() ? scrub(agentSummaryRaw.trim()).slice(0, 260) : null;
    const cleanMsg = scrub(rawMsg)
    const cleanHistory = history.map((message) => ({ role: message.role, text: scrub(message.text) }))
    const cleanPayload = {
      message: cleanMsg,
      history: cleanHistory,
      channel,
      ...(cleanThoughtContext ? { thoughtContext: cleanThoughtContext } : {}),
      ...(brief ? { brief } : {}),
      ...(cleanSnapshot ? { snapshot: cleanSnapshot } : {}),
      ...persona ? { persona } : {},
      ...previousSession ? { previousSession } : {},
      ...openLoop ? { openLoop } : {},
      ...agentSummary ? { agentSummary } : {},
      ...(cleanClinical ? { clinicalContext: cleanClinical } : {}),
    }
    if (new TextEncoder().encode(JSON.stringify(cleanPayload)).byteLength > MAX_CHAT_USER_BYTES) {
      return response(413, { error: 'context-too-large' })
    }
    const personal = requestPersonal(personalContext, db, session.id);
    await timing.stage("personalMs", () => personal.load(cleanMsg));
    if (new TextEncoder().encode(JSON.stringify(personal.payload(cleanPayload))).byteLength > MAX_CHAT_USER_BYTES)
      personal.omit();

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

    const buildChatMessages = (systemPrompt, knowledgeMap = null) => {
      if (!isAppChannel) {
        return [
          { role: "system", content: systemPrompt },
          { role: "user", content: userFor("chat", personal.payload(cleanPayload)) }
        ];
      }
      const contextBlock = {
        channel,
        ...cleanThoughtContext ? { thoughtContext: cleanThoughtContext } : {},
        ...brief ? { brief } : {},
        ...cleanSnapshot ? { snapshot: cleanSnapshot } : {},
        ...persona ? { persona } : {},
        ...previousSession ? { previousSession } : {},
        ...openLoop ? { openLoop } : {},
        ...agentSummary ? { agentSummary } : {},
        ...cleanClinical ? { clinicalContext: cleanClinical } : {}
      };
      const extra = personal.payload({});
      return [
        { role: "system", content: systemPrompt },
        ...knowledgeMap !== null ? [{ role: "system", content: KNOWLEDGE_PROMPT }] : [],
        { role: "system", content: `Контекст пользователя Stride (JSON):
${JSON.stringify(contextBlock)}` },
        ...extra.personal ? [{ role: "user", content: JSON.stringify(extra) }] : [],
        ...knowledgeMap && personal.current() ? [{ role: "user", content: JSON.stringify({ knowledgeMap }) }] : [],
        ...cleanHistory.map((m) => ({ role: m.role, content: m.text })),
        { role: "user", content: cleanMsg }
      ];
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
        followUp: null,
      }
    }
    const isAfterLapse = brief?.pacing === "afterLapse" || parsedFullSnapshot?.now?.pacing === "afterLapse" || snapshot?.now?.pacing === "afterLapse" || settings.pacing === "afterLapse" || body?.clinicalContext?.afterLapse === true;

    const finalizeOutputs = (rawReply, rawProposals, rawWidgets, rawUpdates, rawNote, modelUsed, latencyMs, rawFollowUp = null) => {
      if (!personal.current())
        return { ok: false, reason: "consent-changed" };
      const text = isAppChannel ? sanitizeTherapistProse(rawReply) : rawReply.replace(/[*_`#]+/g, "").replace(/\s{2,}/g, " ").trim();
      const validation = isAppChannel ? validateTherapistReply(text, {
        maxChars: 2400,
        maxSentences: 28,
        bannedPhrases: therapistBanned
      }) : validateCoachText(text, {
        maxChars: 680,
        maxSentences: 6,
        allowedNumbers: allowedNums,
        bannedWords: allBanned
      });
      if (!validation.ok)
        return { ok: false, reason: validation.reason };
      const proposals = validateAiProposals(rawProposals, snapshot, allBanned);
      const widgets = isAppChannel ? validateChatWidgets(rawWidgets, therapistBanned) : [];
      const rawUpdatesList = Array.isArray(rawUpdates) ? rawUpdates.filter((update) => update && typeof update === "object" && typeof update.text === "string").map((update) => ({
        ...update,
        text: scrub(update.text),
        ...typeof update.reasoning === "string" ? { reasoning: scrub(update.reasoning) } : {}
      })).filter((update) => !update.text.includes("[скрыто]") && !(typeof update.reasoning === "string" && update.reasoning.includes("[скрыто]"))) : [];
      const memoryUpdates = validateMemoryUpdates(rawUpdatesList, existingMemoryIds, existingMemoryTexts, memoryBanned);
      const scrubbedNote = rawNote && typeof rawNote === "object" && typeof rawNote.text === "string" ? { category: rawNote.category, text: scrub(rawNote.text) } : null;
      let memoryNote = scrubbedNote && !scrubbedNote.text.includes("[скрыто]") ? validateMemoryNote(scrubbedNote, existingMemoryTexts, memoryBanned) : null;
      if (!memoryNote && memoryUpdates.length > 0 && memoryUpdates[0].op === "add") {
        memoryNote = { category: memoryUpdates[0].category, text: memoryUpdates[0].text };
      }
      if (memoryUpdates.length > 0) {
        try {
          const settings = db.getSettings(session.id);
          const changed = recordChatClaims({
            db,
            userId: session.id,
            updates: memoryUpdates,
            userMessage: rawMsg,
            nowIso: new Date(now()).toISOString(),
            isOwner: personalContext?.isAvailable?.(session.id) === true,
            consented: settings.enabled === true && Boolean(settings.notes_consent_at)
          });
          if (changed.created || changed.reinforced)
            onPersonaChange();
        } catch {}
      }
      const followUp = isAppChannel && !isAfterLapse ? validateFollowUp(rawFollowUp, { allowedNums, banned: memoryBanned }) : null;
      try {
        if (openLoop && typeof db.getOpenLoop === "function" && typeof db.closeAgentLoop === "function") {
          const activeLoop = db.getOpenLoop(session.id);
          if (activeLoop)
            db.closeAgentLoop(session.id, activeLoop.id, "answered", now());
        }
        if (followUp && typeof db.upsertAgentLoop === "function") {
          const loopNow = now();
          const sourceFields = personal.sourceFields();
          const isPrivateLoop = Boolean(Array.isArray(sourceFields.sources) && sourceFields.sources.length > 0 || cleanClinical || cleanThoughtContext);
          db.upsertAgentLoop(session.id, {
            id: `chat:${randomUUID().slice(0, 10)}`,
            question: followUp.question,
            source: "chat",
            experimentId: null,
            whenKind: followUp.when,
            notBefore: computeNotBefore(followUp.when, loopNow),
            firstShownAt: null,
            expiresAt: loopNow + LOOP_TTL_MS,
            status: "open",
            private: isPrivateLoop,
            createdAt: loopNow,
            closedAt: null
          });
          safeRecordEvent({
            ts: loopNow,
            userId: session.id,
            event: "loop_created",
            kind: "agent",
            source: "ai",
            outcome: followUp.when
          });
        }
      } catch {}
      safeRecordEvent({
        ts: now(),
        userId: session.id,
        event: "chat_served",
        kind: "chat",
        source: "ai",
        model: modelUsed,
        promptVersion: PROMPT_VERSION,
        latencyMs
      });
      return { ok: true, data: { reply: text, proposals, widgets, memoryNote, memoryUpdates, followUp, ...personal.sourceFields() } };
    }

    if (wantsStream && typeof deepseek.streamChat === 'function') {
      const encoder = new TextEncoder()
      const hangUp = new AbortController;
      const closed = () => hangUp.signal.aborted;
      const streamBody = new ReadableStream({
        cancel() {
          hangUp.abort();
        },
        async start(controller) {
          const send = (frame) => {
            if (closed())
              return;
            try {
              controller.enqueue(encoder.encode(frame));
            } catch {
              hangUp.abort();
            }
          };
          const emit = (event, payload) => send(sseFrame(event, payload))
          let sentText = false
          const emitText = (text) => {
            sentText = true
            timing.mark("firstTextMs");
            emit("delta", { delta: sanitizeStreamChunk(text) });
          };
          const startMs = performance.now()
          let modelUsed = primaryModel
          let outcome = "ok";
          let fallback = null;
          let pendingHold = ''
          let metaStarted = false
          let lastThinkingPing = 0;
          const markerLen = STREAM_META_MARKER.length
          const handleThinking = () => {
            const nowMs = Date.now();
            if (nowMs - lastThinkingPing < 5000)
              return;
            lastThinkingPing = nowMs;
            send(`: thinking

`);
          };

          const handleDelta = (delta) => {
            if (metaStarted || !personal.current())
              return;
            pendingHold += delta
            const idx = pendingHold.indexOf(STREAM_META_MARKER)
            if (idx !== -1) {
              const before = pendingHold.slice(0, idx)
              if (before) emitText(before)
              metaStarted = true
              pendingHold = ''
              return
            }
            if (pendingHold.length > markerLen) {
              const safeChunk = pendingHold.slice(0, pendingHold.length - markerLen)
              pendingHold = pendingHold.slice(pendingHold.length - markerLen)
              if (safeChunk) emitText(safeChunk)
            }
          }

          try {
            let streamed
            const knowledge = personal.knowledge();
            const knowledgeMap = knowledge ? await timing.stage("mapMs", () => knowledge.map()) : null;
            try {
              streamed = await deepseek.streamChat({
                kind: 'chat',
                model: primaryModel,
                messages: buildChatMessages(SYSTEM_PROMPTS.therapistStream, knowledgeMap),
                ...knowledge ? { tools: knowledge.tools, runTool: knowledge.run } : {},
                maxTokens: 1600,
                temperature: 0.52,
                timeoutMs: 120000,
                userId: session.id,
                onDelta: handleDelta,
                onThinking: handleThinking,
                onStep: timing.step,
                signal: hangUp.signal,
              })
            } catch (primaryErr) {
              if (closed() || primaryErr.status === 429 || primaryErr.code === 'coach-unavailable' || primaryErr.code === 'coach-blocked') {
                throw primaryErr
              }
              if ((primaryModel !== models.fast || knowledge) && !metaStarted) {
                db.recordUsage({ day, userId: session.id, kind: "chat", model: primaryModel, failure: true, ...primaryErr.usage });
                modelUsed = models.fast
                fallback = errorCode(primaryErr);
                pendingHold = ''
                if (sentText) emit('reset', {})
                streamed = await deepseek.streamChat({
                  kind: 'chat',
                  model: models.fast,
                  messages: buildChatMessages(SYSTEM_PROMPTS.therapistStream),
                  maxTokens: 1400,
                  temperature: 0.52,
                  timeoutMs: 90000,
                  reasoningEffort: RETRY_EFFORT,
                  userId: session.id,
                  onDelta: handleDelta,
                  onThinking: handleThinking,
                  onStep: timing.step,
                  signal: hangUp.signal,
                })
              } else {
                throw primaryErr
              }
            }

            if (closed())
              throw Object.assign(new Error("client-closed"), { usage: streamed.usage });
            if (personal.current() && !metaStarted && pendingHold) {
              const cleanLeftover = pendingHold.replace(STREAM_META_MARKER, "");
              if (cleanLeftover)
                emitText(cleanLeftover);
            }

            const markerIdx = streamed.text.indexOf(STREAM_META_MARKER)
            const rawProse = markerIdx === -1 ? streamed.text : streamed.text.slice(0, markerIdx)
            const rawMeta = markerIdx === -1 ? '' : streamed.text.slice(markerIdx + STREAM_META_MARKER.length)
            const meta = parseMetaTrailer(rawMeta)
            const latencyMs = Math.round(performance.now() - startMs)

            const finalized = finalizeOutputs(rawProse, meta.proposals, meta.widgets, meta.memoryUpdates, meta.memoryNote, modelUsed, latencyMs, meta.followUp)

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
              outcome = finalized.reason;
              emit('done', buildFallback(finalized.reason))
            }
          } catch (err) {
            outcome = closed() ? "client-closed" : errorCode(err)
            db.recordUsage({ day, userId: session.id, kind: "chat", model: modelUsed, failure: !closed(), ...err.usage });
            if (closed())
              return;
            checkAlertsAfterUsage(now(), day)
            if (err.status === 429 || err.code === 'coach-unavailable') {
              emit('error', { error: err.code || 'coach-unavailable', status: err.status || 503 })
            } else {
              emit('done', buildFallback(outcome))
            }
          } finally {
            log(timing.line({ kind: "chat", model: modelUsed, outcome: outcome.replace(/^(banned).*/s, "$1"), ...fallback ? { fallback } : {} }))
            try {
              controller.close();
            } catch {}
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
          timeoutMs: attemptModel === models.deep ? 120000 : 90000,
          ...attempt > 1 ? { reasoningEffort: RETRY_EFFORT } : {},
          userId: session.id,
        })
        const latencyMs = Math.round(performance.now() - startMs)
        const rawText = typeof res.json?.reply === 'string' ? res.json.reply.trim() : ''
        const finalized = finalizeOutputs(rawText, res.json?.proposals, res.json?.widgets, res.json?.memoryUpdates, res.json?.memoryNote, attemptModel, latencyMs, res.json?.followUp)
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
        if (!personal.current())
          break;
        if (finalized.ok) {
          chatOutput = finalized.data
          break
        }
      } catch (err) {
        lastFailReason = errorCode(err)
        db.recordUsage({ day, userId: session.id, kind: 'chat', model: attemptModel, failure: true, ...err.usage })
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
      ...chatOutput,
    })
  }
}
