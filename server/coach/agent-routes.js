import { randomUUID } from "crypto";
import { scrub } from "./scrub.js";
import { effectiveLoopExpiry, isLoopVisible, loopDaysAgo } from "./open-loop.js";
import { maybeRunWeeklyBrief } from "./weekly-brief.js";
import { runAgentTick, readRecentObsidianNotes } from "./agent-core.js";

const STALE_MS = 30 * 60000;
const REFRESH_COOLDOWN_MS = 60000;
const FIRST_LOAD_WAIT_MS = 5000;
const WEEKLY_BRIEF_FRESH_MS = 4 * 86400000;
const VALID_REVIEW_DAYS = new Set([7, 14, 30]);
function buildAgentStateResponse({ db, userId, nowMs, tzOffsetMinutes = 180 }) {
  const settings = db.getSettings(userId);
  if (!settings.enabled) {
    return {
      enabled: false,
      updatedAt: null,
      situationSummary: "",
      surface: null,
      loop: null,
      instruments: [],
      autoActions: []
    };
  }
  let openLoop = db.getOpenLoop(userId);
  if (openLoop && nowMs >= effectiveLoopExpiry(openLoop)) {
    db.closeAgentLoop(userId, openLoop.id, "expired", nowMs);
    openLoop = null;
  }
  const afterLapse = settings.pacing === "afterLapse";
  const hasNotesConsent = Boolean(settings.notes_consent_at);
  const visible = isLoopVisible(openLoop, nowMs, { afterLapse }) && (!openLoop.private || hasNotesConsent);
  const loop = visible ? {
    id: openLoop.id,
    question: openLoop.question,
    source: openLoop.source,
    private: openLoop.private,
    createdAt: openLoop.createdAt,
    notBefore: openLoop.notBefore,
    firstShownAt: openLoop.firstShownAt,
    expiresAt: openLoop.expiresAt,
    daysAgo: loopDaysAgo(openLoop.createdAt, nowMs, tzOffsetMinutes)
  } : null;
  const agentState = db.getAgentState(userId);
  const pending = afterLapse ? [] : db.listPendingAgentActions(userId, nowMs);
  const instruments = pending.filter((a) => a.mode !== "auto_apply").slice(0, 2);
  const autoActions = pending.filter((a) => a.mode === "auto_apply").slice(0, 1);
  const surface = agentState?.surface ? afterLapse && agentState.surface.kind !== "gentle_support" ? null : agentState.surface : null;
  const latestBrief = hasNotesConsent && !afterLapse && typeof db.getLatestWeeklyBrief === "function" ? db.getLatestWeeklyBrief(userId) : null;
  const dismissedAt = latestBrief && typeof db.getMeta === "function" ? db.getMeta(`weekly-brief:dismissed:${userId}:${latestBrief.weekKey}`) : null;
  const weeklyBrief = latestBrief && !dismissedAt && nowMs - latestBrief.createdAt <= WEEKLY_BRIEF_FRESH_MS ? {
    weekKey: latestBrief.weekKey,
    headline: latestBrief.headline,
    synthesis: latestBrief.synthesis,
    mainLever: latestBrief.mainLever,
    strategicQuestion: latestBrief.strategicQuestion,
    createdAt: latestBrief.createdAt
  } : null;
  const openDecisionsCount = hasNotesConsent && typeof db.listDecisions === "function" ? db.listDecisions(userId, 30).filter((d) => d.status === "open").length : 0;
  return {
    enabled: true,
    updatedAt: agentState?.updatedAt ?? null,
    situationSummary: hasNotesConsent ? agentState?.situationSummary ?? "" : "",
    surface,
    loop,
    instruments,
    autoActions,
    weeklyBrief,
    openDecisionsCount
  };
}

export function createAgentRoutes({
  db,
  deepseek,
  enabled,
  models,
  limitsConfig,
  agentContext = null,
  now,
  response,
  safeRecordEvent,
  onPersonaChange = null
}) {
  let inflightTick = null;
  function triggerTick(force = false) {
    if (!enabled || !agentContext?.ownerId || !agentContext?.reader)
      return Promise.resolve({ skipped: "not-configured" });
    if (inflightTick)
      return inflightTick;
    inflightTick = runAgentTick({
      db,
      reader: agentContext.reader,
      obsidian: agentContext.obsidian ?? null,
      notesVaults: agentContext.notesVaults ?? null,
      deepseek,
      ownerId: agentContext.ownerId,
      model: models.fast,
      tzOffsetMinutes: agentContext.tzOffsetMinutes ?? 180,
      now,
      limitsConfig,
      force,
      onPersonaChange
    }).finally(() => {
      inflightTick = null;
    });
    return inflightTick;
  }
  async function handleState(request, session) {
    if (request.method !== "GET")
      return response(405, { error: "method-not-allowed" });
    const settings = db.getSettings(session.id);
    if (!settings.enabled)
      return response(403, { error: "coach-consent-required" });
    const currentTime = now();
    const tzOffset = agentContext?.tzOffsetMinutes ?? 180;
    const isOwner = Boolean(agentContext?.ownerId && agentContext.ownerId === session.id && settings.notes_consent_at);
    if (isOwner) {
      const existing = db.getAgentState(session.id);
      const lastTickMs = existing?.lastTickAt ? Date.parse(existing.lastTickAt) : 0;
      if (!existing) {
        let timer = null;
        await Promise.race([
          triggerTick(false).catch(() => null),
          new Promise((resolve) => {
            timer = setTimeout(resolve, FIRST_LOAD_WAIT_MS);
          })
        ]);
        if (timer)
          clearTimeout(timer);
      } else if (!Number.isFinite(lastTickMs) || currentTime - lastTickMs >= STALE_MS) {
        triggerTick(false).catch(() => {});
      }
    }
    return response(200, buildAgentStateResponse({ db, userId: session.id, nowMs: currentTime, tzOffsetMinutes: tzOffset }));
  }
  async function handleFeedback(request, session) {
    if (request.method !== "POST")
      return response(405, { error: "method-not-allowed" });
    const settings = db.getSettings(session.id);
    if (!settings.enabled)
      return response(403, { error: "coach-consent-required" });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.type !== "string") {
      return response(400, { error: "invalid-feedback" });
    }
    const currentTime = now();
    const tzOffset = agentContext?.tzOffsetMinutes ?? 180;
    const type = body.type;
    const loopId = typeof body.loopId === "string" ? body.loopId.trim() : "";
    const actionId = typeof body.actionId === "string" ? body.actionId.trim() : "";
    if (type === "loop_shown" && loopId) {
      if (db.markLoopShown(session.id, loopId, currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "loop_shown", kind: "agent", source: "ai" });
      }
    } else if (type === "loop_answered" && loopId) {
      if (db.closeAgentLoop(session.id, loopId, "answered", currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "loop_answered", kind: "agent", source: "ai" });
      }
      if (loopId.startsWith("dec:") && typeof db.resolveDecision === "function") {
        const decisionId = loopId.slice(4);
        db.resolveDecision(session.id, decisionId, { status: "reviewed", updatedAt: currentTime });
      }
    } else if (type === "weekly_brief_dismiss") {
      const weekKey = typeof body.weekKey === "string" ? body.weekKey.trim().slice(0, 16) : "";
      if (!weekKey)
        return response(400, { error: "invalid-week-key" });
      if (typeof db.setMeta === "function") {
        db.setMeta(`weekly-brief:dismissed:${session.id}:${weekKey}`, String(currentTime));
      }
    } else if (type === "weekly_brief_refresh") {
      const isOwner = Boolean(agentContext?.ownerId && agentContext.ownerId === session.id && settings.notes_consent_at && agentContext?.reader);
      if (isOwner) {
        const records = await agentContext.reader.all().catch(() => []);
        const notes = await readRecentObsidianNotes({
          obsidian: agentContext.obsidian ?? null,
          notesVaults: agentContext.notesVaults ?? null
        });
        const persona = typeof db.listClaims === "function" ? db.listClaims(session.id).filter((c) => c.status !== "rejected") : [];
        await maybeRunWeeklyBrief({
          db,
          records,
          notes,
          persona,
          deepseek,
          ownerId: session.id,
          model: models.fast,
          tzOffsetMinutes: tzOffset,
          nowMs: currentTime,
          limitsConfig,
          force: true,
          onPersonaChange
        }).catch(() => null);
      }
    } else if (type === "loop_dismissed" && loopId) {
      if (db.closeAgentLoop(session.id, loopId, "dismissed", currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "loop_dismissed", kind: "agent", source: "ai" });
      }
    } else if (type === "loop_reopened" && loopId) {
      const loop = db.getAgentLoop(session.id, loopId);
      if (loop && loop.status === "dismissed" && currentTime < effectiveLoopExpiry(loop)) {
        db.reopenAgentLoop(session.id, loopId);
      }
    } else if (type === "action_applied" && actionId) {
      if (db.resolveAgentAction(session.id, actionId, "applied", currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "agent_action_applied", kind: "agent", source: "ai" });
      }
    } else if (type === "action_dismissed" && actionId) {
      if (db.resolveAgentAction(session.id, actionId, "dismissed", currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "agent_action_dismissed", kind: "agent", source: "ai" });
      }
    } else if (type === "action_undone" && actionId) {
      if (db.resolveAgentAction(session.id, actionId, "undone", currentTime)) {
        safeRecordEvent({ ts: currentTime, userId: session.id, event: "agent_action_undone", kind: "agent", source: "ai" });
      }
    } else if (type === "refresh") {
      const isOwner = Boolean(agentContext?.ownerId && agentContext.ownerId === session.id && settings.notes_consent_at);
      if (isOwner) {
        const existing = db.getAgentState(session.id);
        const lastTickMs = existing?.lastTickAt ? Date.parse(existing.lastTickAt) : 0;
        if (!Number.isFinite(lastTickMs) || currentTime - lastTickMs >= REFRESH_COOLDOWN_MS) {
          await triggerTick(true).catch(() => null);
        }
      }
    } else {
      return response(400, { error: "unknown-feedback-type" });
    }
    return response(200, {
      ok: true,
      state: buildAgentStateResponse({ db, userId: session.id, nowMs: currentTime, tzOffsetMinutes: tzOffset })
    });
  }
  async function handleDecisions(request, session) {
    const settings = db.getSettings(session.id);
    if (!settings.enabled)
      return response(403, { error: "coach-consent-required" });
    if (request.method === "GET") {
      const decisions = typeof db.listDecisions === "function" ? db.listDecisions(session.id, 30) : [];
      return response(200, { decisions });
    }
    if (request.method !== "POST")
      return response(405, { error: "method-not-allowed" });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object")
      return response(400, { error: "invalid-decision" });
    const cleanField = (v, maxLen) => typeof v === "string" ? scrub(v).replace(/\s+/g, " ").trim().slice(0, maxLen) : "";
    const title = cleanField(body.title, 140);
    const chosenOption = cleanField(body.chosenOption, 120);
    if (title.length < 3 || chosenOption.length < 2) {
      return response(400, { error: "invalid-decision" });
    }
    const alternatives = Array.isArray(body.alternatives) ? body.alternatives.map((a) => cleanField(a, 100)).filter(Boolean).slice(0, 4) : [];
    const rationale = cleanField(body.rationale, 240);
    const premortemRisk = cleanField(body.premortemRisk, 220);
    const expectedOutcome = cleanField(body.expectedOutcome, 220);
    const rawDays = Number(body.reviewDays);
    const reviewDays = VALID_REVIEW_DAYS.has(rawDays) ? rawDays : 14;
    const currentTime = now();
    const decision = db.insertDecision(session.id, {
      id: randomUUID().slice(0, 12),
      title,
      chosenOption,
      alternatives,
      rationale,
      premortemRisk,
      expectedOutcome,
      reviewDays,
      reviewAt: currentTime + reviewDays * 86400000,
      createdAt: currentTime
    });
    safeRecordEvent({ ts: currentTime, userId: session.id, event: "decision_saved", kind: "agent", source: "user" });
    onPersonaChange?.();
    return response(200, { ok: true, decision });
  }
  return {
    handleState,
    handleFeedback,
    handleDecisions,
    runAgentTick: triggerTick
  };
}
