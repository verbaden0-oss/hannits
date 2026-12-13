/**
 * server/coach/routes.js — обработчики эндпоинтов Наставника /api/telegram/coach/*.
 */

import { personalizePush } from './push.js'
import { createCoachP4Handlers } from './routesP4.js'
import { createCoachConversationHandlers } from './routes-conversation.js'
import { ALLOWED_PACING, createCoachInsightsHandlers } from './routes-insights.js'
import { ServiceError } from '../telegram/transport.js'
import { randomUUID } from 'crypto';
import { createClaimsHandler } from './claims-api.js';
import { createAgentRoutes } from './agent-routes.js';
import { sweepClaims } from './claims.js';

function getSlotExpiryIso(currentTimeMs, userHour) {
  const h = typeof userHour === 'number' && Number.isFinite(userHour) ? userHour : new Date(currentTimeMs).getUTCHours()
  let hoursLeft = 1
  if (h >= 5 && h < 12) {
    hoursLeft = 12 - h
  } else if (h >= 12 && h < 18) {
    hoursLeft = 18 - h
  } else if (h >= 18) {
    hoursLeft = 24 - h
  } else {
    hoursLeft = 5 - h
  }
  return new Date(currentTimeMs + Math.max(1, hoursLeft) * 3_600_000).toISOString()
}

function hasGamblingWords(text, words) {
  if (!text || !Array.isArray(words)) return false
  const lower = text.toLowerCase().replace(/\u0451/g, 'е')
  return words.some((w) => {
    const norm = w.toLowerCase().replace(/\u0451/g, 'е')
    const stem = norm.replace(/(?:\u0430\u044F|\u044F\u044F|\u043E\u0435|\u0435\u0435|\u0441\u044F|\u0441\u044C|[\u0430\u044F\u043E\u0435\u0438\u044B\u0443\u044E\u044C\u0439])$/g, '')
    return lower.includes(stem.length >= 3 ? stem : norm)
  })
}

export function createCoachRoutes({
  db,
  deepseek,
  enabled = true,
  models = { fast: "deepseek-flash", deep: "deepseek-v4-pro" },
  limitsConfig = {},
  alerts = null,
  personalContext = null,
  claimsContext = null,
  agentContext = null,
  journalObsidian: journalClient = null,
  journalOwnerId: allowedJournalOwner = null,
  onPersonaChange = null,
  now = () => Date.now()
}) {
  const notifyPersona = () => {
    try {
      Promise.resolve(onPersonaChange?.()).catch(() => console.error("Persona map: sync failed"));
    } catch {
      console.error("Persona map: sync failed");
    }
  };
  const safeRecordEvent = (payload) => {
    if (typeof db.recordEvent === 'function') {
      db.recordEvent(payload)
    }
  }

  const checkAlertsAfterUsage = (currentTime, day) => {
    if (!alerts) return
    const budgetUsd = Number(limitsConfig.budgetUsd ?? 30)
    const monthKey = day.slice(0, 7)
    const monthlyUsd = db.getMonthlyUsd(`${monthKey}%`)
    alerts.checkBudget(monthlyUsd, budgetUsd, monthKey)
    if (typeof db.getRecentFailureStats === 'function') {
      alerts.checkFailureSpike(db.getRecentFailureStats(currentTime - 3600000))
    }
  }
  const response = (code, body, extraHeaders = {}) => {
    if (code === 204) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
    }
    return Response.json(body, { status: code, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
  }

  const p4 = createCoachP4Handlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
    personalContext,
    hasGamblingWords,
    onPersonaChange: notifyPersona,
  })
  const conversation = createCoachConversationHandlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
    personalContext,
    hasGamblingWords,
    getSlotExpiryIso,
  })
  const insights = createCoachInsightsHandlers({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    now,
    response,
    safeRecordEvent,
    checkAlertsAfterUsage,
    personalContext,
  })
  const agent = createAgentRoutes({
    db,
    deepseek,
    enabled,
    models,
    limitsConfig,
    agentContext,
    now,
    response,
    safeRecordEvent,
    onPersonaChange: notifyPersona
  });
  function publicSettings(userId) {
    const { notes_consent_at, persona_map_at, ...settings } = db.getSettings(userId);
    const notesAvailable = personalContext?.isAvailable(userId) === true;
    const notesConsentAt = notesAvailable ? notes_consent_at || null : null;
    return { ...settings, notesAvailable, notesConsentAt, personaMap: Boolean(notesConsentAt && persona_map_at) };
  }
  const handleClaims = createClaimsHandler({ db, personalContext, now, response, onChange: notifyPersona });
  let journalTail = Promise.resolve();
  const withJournalLock = (task) => {
    const run = journalTail.then(task);
    journalTail = run.catch(() => {});
    return run;
  };
  const JOURNAL_RETRY_MS = 60000;
  const JOURNAL_RETRY_MAX_MS = 15 * 60000;

  async function handleSettings(request, session) {
    if (request.method === 'GET') {
      return response(200, { settings: publicSettings(session.id) })
    }

    if (request.method === 'PUT') {
      const body = await request.json().catch(() => null)
      if (!body || typeof body !== 'object') {
        throw new ServiceError('invalid-settings', 400)
      }
      if (body.tone !== undefined && !['soft', 'direct', 'hard'].includes(body.tone)) {
        throw new ServiceError('invalid-settings', 400)
      }
      if (body.notesConsent !== undefined) {
        if (typeof body.notesConsent !== "boolean")
          return response(400, { error: "invalid-notes-consent" });
        if (!personalContext?.isAvailable(session.id))
          return response(403, { error: "personal-context-unavailable" });
      }
      if (body.personaMap !== undefined) {
        if (typeof body.personaMap !== "boolean")
          return response(400, { error: "invalid-persona-map" });
        if (!personalContext?.isAvailable(session.id))
          return response(403, { error: "personal-context-unavailable" });
        const consented = body.notesConsent ?? Boolean(db.getSettings(session.id).notes_consent_at);
        if (body.personaMap && !consented)
          return response(409, { error: "notes-consent-required" });
      }
      db.putSettings(session.id, {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
        push: body.push !== undefined ? Boolean(body.push) : undefined,
        tone: body.tone,
        pacing: typeof body.pacing === "string" ? body.pacing : undefined
      });
      if (body.notesConsent !== undefined) {
        const existing = db.getSettings(session.id).notes_consent_at;
        db.setNotesConsent(session.id, body.notesConsent ? existing || new Date(now()).toISOString() : null);
      }
      if (body.personaMap !== undefined) {
        const existing = db.getSettings(session.id).persona_map_at;
        db.setPersonaMap(session.id, body.personaMap ? existing || new Date(now()).toISOString() : null);
        if (body.personaMap && !existing)
          notifyPersona();
      }
      return response(200, { settings: publicSettings(session.id) })
    }

    if (request.method === 'DELETE') {
      db.deleteSettings(session.id)
      return response(200, { ok: true })
    }

    return response(405, { error: 'method-not-allowed' })
  }

  return {
    async dispatch(request, action, session) {
      if (action === "coach/claims" || action === "coach/claims/themes") {
        return handleClaims(request, session, action);
      }
      if (action === 'coach/settings') {
        return handleSettings(request, session)
      }
      if (action === 'coach/line') {
        return conversation.handleLine(request, session)
      }
      if (action === 'coach/thought') {
        return conversation.handleThought(request, session)
      }
      if (action === 'coach/distortion-exercise') {
        return conversation.handleDistortionExercise(request, session)
      }
      if (action === 'coach/insights') {
        return insights.handleInsights(request, session)
      }
      if (action === 'coach/lapse') {
        return p4.handleLapse(request, session)
      }
      if (action === 'coach/suggest-habits') {
        return p4.handleSuggestHabits(request, session)
      }
      if (action === 'coach/chat') {
        return p4.handleChat(request, session)
      }
      if (action === 'coach/monthly') {
        return p4.handleMonthly(request, session)
      }
      if (action === 'coach/events') {
        return insights.handleEvents(request, session)
      }
      if (action === "coach/agent/state") {
        return agent.handleState(request, session);
      }
      if (action === "coach/agent/feedback") {
        return agent.handleFeedback(request, session);
      }
      if (action === "coach/agent/decisions") {
        return agent.handleDecisions(request, session);
      }
      if (action === "coach/journal") {
        const WIKI_VAULT = "мозг-наставника";
        const canSyncObsidian = Boolean(journalClient && (!allowedJournalOwner || session.id === allowedJournalOwner));
        if (request.method === "GET") {
          const url = new URL(request.url, "http://localhost");
          const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 120));
          return response(200, { entries: db.listJournalEntries(session.id, limit), vault: WIKI_VAULT });
        }
        if (request.method === "POST") {
          const payload = await request.json().catch(() => null);
          if (!payload || typeof payload !== "object")
            return response(400, { error: "invalid-payload" });
          const rawBody = typeof payload.body === "string" ? payload.body.trim() : "";
          if (!rawBody || rawBody.length > 20000)
            return response(400, { error: "invalid-body" });
          const nowMs = now();
          const date = typeof payload.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date) ? payload.date : new Date(nowMs + 10800000).toISOString().slice(0, 10);
          const time = typeof payload.time === "string" && /^\d{2}:\d{2}$/.test(payload.time) ? payload.time : new Date(nowMs + 10800000).toISOString().slice(11, 16);
          const title = typeof payload.title === "string" ? payload.title.replace(/\s+/g, " ").trim().slice(0, 120) : "";
          const normScale = (v) => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
          const mood = normScale(payload.mood);
          const energy = normScale(payload.energy);
          const stress = normScale(payload.stress);
          const tags = Array.isArray(payload.tags) ? [...new Set(payload.tags.filter((t) => typeof t === "string").map((t) => t.replace(/[\r\n#\[\]]/g, " ").trim().slice(0, 32)).filter(Boolean))].slice(0, 10) : [];
          const reqId = typeof payload.id === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(payload.id) ? payload.id : randomUUID();
          const existing = db.getJournalEntry(session.id, reqId);
          const mdPath = existing?.mdPath && existing.mdPath.startsWith("00_Raw/Дневник/") ? existing.mdPath : `00_Raw/Дневник/${date}_${time.replace(":", "-")}_${reqId.slice(0, 8)}.md`;
          const wdNames = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
          const weekday = wdNames[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "";
          const ctx = payload.context && typeof payload.context === "object" ? payload.context : {};
          const activeGoals = Array.isArray(ctx.activeGoals) ? ctx.activeGoals.filter((g) => typeof g === "string" && g.trim()).map((g) => g.trim().slice(0, 80)).slice(0, 6) : [];
          const openTasksToday = typeof ctx.openTasksToday === "number" && Number.isFinite(ctx.openTasksToday) ? Math.max(0, Math.round(ctx.openTasksToday)) : null;
          const doneToday = typeof ctx.doneToday === "number" && Number.isFinite(ctx.doneToday) ? Math.max(0, Math.round(ctx.doneToday)) : null;
          const fmLines = [
            "---",
            `id: ${JSON.stringify(reqId)}`,
            'type: "journal"',
            'source: "stride-journal"',
            `date: ${JSON.stringify(date)}`,
            `time: ${JSON.stringify(time)}`,
            `weekday: ${JSON.stringify(weekday)}`,
            `title: ${JSON.stringify(title || `Запись ${date} ${time}`)}`,
            ...mood !== null ? [`mood: ${mood}`] : [],
            ...energy !== null ? [`energy: ${energy}`] : [],
            ...stress !== null ? [`stress: ${stress}`] : [],
            `tags: [${tags.map((t) => JSON.stringify(t)).join(", ")}]`,
            `updated_at: ${JSON.stringify(new Date(nowMs).toISOString())}`,
            "---"
          ];
          const heading = title ? `# ${title}` : `# Запись от ${date} (${time})`;
          const ctxBullets = [
            `Дата: ${date}${weekday ? ` (${weekday})` : ""}, время: ${time}`,
            ...(mood !== null || energy !== null || stress !== null ? [`Состояние: ${[mood !== null ? `настроение ${mood}/5` : null, energy !== null ? `энергия ${energy}/5` : null, stress !== null ? `стресс ${stress}/5` : null].filter(Boolean).join(", ")}`] : []),
            ...tags.length > 0 ? [`Теги: ${tags.map((t) => `#${t.replace(/\s+/g, "_")}`).join(" ")}`] : [],
            ...activeGoals.length > 0 ? [`Активные цели: ${activeGoals.join("; ")}`] : [],
            ...openTasksToday !== null || doneToday !== null ? [`Задачи дня: выполнено ${doneToday ?? 0}, открыто ${openTasksToday ?? 0}`] : []
          ];
          const markdown = [...fmLines, "", heading, "", rawBody, "", "## Контекст дня", ...ctxBullets.map((b) => `- ${b}`), ""].join("\n");
          let synced = false;
          let syncedAt = existing?.syncedAt ?? null;
          let syncError = null;
          const saveEntry = () => db.upsertJournalEntry({
            id: reqId,
            userId: session.id,
            date,
            time,
            title,
            body: rawBody,
            mood,
            energy,
            stress,
            tags,
            vault: WIKI_VAULT,
            mdPath,
            syncedAt,
            createdAt: existing?.createdAt ?? nowMs,
            updatedAt: nowMs
          });
          const saved = await withJournalLock(async () => {
            const entry = saveEntry();
            if (!canSyncObsidian)
              return entry;
            db.queueJournalSync({ userId: session.id, mdPath, vault: WIKI_VAULT, op: "put", content: markdown, entryId: reqId, nextAt: nowMs + JOURNAL_RETRY_MS });
            try {
              await journalClient.putFile(WIKI_VAULT, mdPath, markdown);
            } catch (err) {
              syncError = err instanceof Error ? err.message : "obsidian-sync-failed";
              return entry;
            }
            db.finishJournalSync(session.id, mdPath);
            synced = true;
            syncedAt = nowMs;
            return saveEntry();
          });
          return response(200, { entry: saved, synced, syncError });
        }
        if (request.method === "DELETE") {
          const url = new URL(request.url, "http://localhost");
          let id = url.searchParams.get("id");
          if (!id) {
            const payload = await request.json().catch(() => null);
            if (typeof payload?.id === "string")
              id = payload.id;
          }
          if (!id)
            return response(400, { error: "missing-id" });
          await withJournalLock(async () => {
            const existing = db.getJournalEntry(session.id, id);
            const mdPath = existing?.mdPath;
            const removeFile = canSyncObsidian && mdPath?.startsWith("00_Raw/Дневник/");
            if (removeFile)
              db.queueJournalSync({ userId: session.id, mdPath, vault: WIKI_VAULT, op: "delete", entryId: id, nextAt: now() + JOURNAL_RETRY_MS });
            db.deleteJournalEntry(session.id, id);
            if (!removeFile)
              return;
            try {
              await journalClient.deleteFile(WIKI_VAULT, mdPath);
              db.finishJournalSync(session.id, mdPath);
            } catch {}
          });
          return response(200, { ok: true });
        }
        return response(405, { error: "method-not-allowed" });
      }
      if (action === 'coach/state') {
        if (request.method !== 'PUT') return response(405, { error: 'method-not-allowed' })
        const body = await request.json().catch(() => null)
        const pacing = typeof body?.pacing === 'string' && ALLOWED_PACING.has(body.pacing) ? body.pacing : null
        let riskWindows
        if (Array.isArray(body?.riskWindows)) {
          riskWindows = body.riskWindows
            .filter(
              (w) =>
                w &&
                typeof w === 'object' &&
                Number.isInteger(w.weekday) &&
                w.weekday >= 1 &&
                w.weekday <= 7 &&
                Number.isInteger(w.hour) &&
                w.hour >= 0 &&
                w.hour <= 23,
            )
            .slice(0, 2)
            .map((w) => ({ weekday: w.weekday, hour: w.hour }))
        }
        db.updatePacing(session.id, pacing, new Date(now()).toISOString(), riskWindows)
        return response(204)
      }
      return response(404, { error: 'not-found' })
    },
    async sweepClaims() {
      if (!enabled || !claimsContext?.ownerId || !claimsContext?.reader)
        return { skipped: "not-configured" };
      return sweepClaims({
        db,
        reader: claimsContext.reader,
        deepseek,
        ownerId: claimsContext.ownerId,
        tzOffsetMinutes: claimsContext.tzOffsetMinutes,
        model: models.fast,
        now,
        limitsConfig
      });
    },
    async retryJournalSync() {
      const result = { synced: 0, failed: 0 };
      if (!journalClient)
        return result;
      for (let i = 0; i < 50 && result.failed === 0; i++) {
        const more = await withJournalLock(async () => {
          const row = db.nextJournalSync(now());
          if (!row)
            return false;
          try {
            if (row.op === "put")
              await journalClient.putFile(row.vault, row.md_path, row.content);
            else
              await journalClient.deleteFile(row.vault, row.md_path);
          } catch {
            db.postponeJournalSync(row.user_id, row.md_path, now() + Math.min(JOURNAL_RETRY_MAX_MS, JOURNAL_RETRY_MS * 2 ** Math.min(row.attempts, 10)));
            result.failed++;
            return false;
          }
          db.finishJournalSync(row.user_id, row.md_path);
          if (row.op === "put")
            db.markJournalSynced(row.user_id, row.entry_id, now());
          result.synced++;
          return true;
        });
        if (!more)
          break;
      }
      return result;
    },
    async runAgentTick(force = false) {
      return agent.runAgentTick(force);
    },

    getRiskWindows(userId) {
      const settings = db.getSettings(userId)
      if (!settings?.enabled || !settings?.push) return []
      return Array.isArray(settings.risk_windows) ? settings.risk_windows : []
    },

    recordTgAction(userId, outcome) {
      if (!userId || !outcome) return
      safeRecordEvent({
        ts: now(),
        userId,
        event: 'tg_action',
        kind: 'telegram',
        source: 'telegram',
        outcome,
      })
    },

    async personalizePush(userId, reminder, records, userSettings) {
      if (!enabled || !deepseek) return null
      return personalizePush({
        userId,
        reminder,
        records,
        userSettings,
        coachDb: db,
        personalContext,
        deepseek,
        model: models.fast,
        limitsConfig,
        now,
      })
    },
  }
}
