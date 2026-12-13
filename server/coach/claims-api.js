import { ru } from "../../src/content/ru.ts";
import { SECTION_LABEL_RU } from "./persona-sections.js";
import { applyEvaluation } from "./persona-store.js";
import { normalizeTheme, resolveTheme } from "./persona-themes.js";
import { hasPushBannedWords } from "./push.js";
import { scrub } from "./scrub.js";

const STATUSES = ["hypothesis", "confirmed", "rejected", "stale"];
const DECISIONS = ["confirm", "reject", "undo"];
const LEGACY_STATUS_DECISION = { confirmed: "confirm", rejected: "reject", hypothesis: "undo" };
const MIN_STATEMENT = 8;
const MAX_STATEMENT = 160;
const MAX_THEMES = 3;
const MAX_HISTORY = 50;
const DELETE_CONFIRMATION = "delete-persona";
function publicClaim(db, userId, claim) {
  return {
    id: claim.id,
    section: claim.dimension,
    sectionLabel: SECTION_LABEL_RU[claim.dimension] ?? claim.dimension,
    statement: claim.statement,
    status: claim.status,
    confidence: claim.confidence,
    decidedBy: claim.decidedBy,
    themes: claim.themes,
    relations: claim.relations,
    firstSeen: claim.firstSeen,
    lastSeen: claim.lastSeen,
    evidence: db.evidenceFor(userId, claim.id).map(({ id, kind, at, excerpt, alive }) => ({ id, kind, at, excerpt, alive }))
  };
}

export function createClaimsHandler({ db, personalContext, now, response, onChange = () => {}, banned = ru.coachAi.lexicon.banned }) {
  const nowIso = () => new Date(now()).toISOString();
  const withHistory = (claim, entry) => [...claim.history, entry].slice(-MAX_HISTORY);
  function decide(userId, body) {
    const id = typeof body?.id === "string" ? body.id : "";
    const decision = DECISIONS.includes(body?.decision) ? body.decision : LEGACY_STATUS_DECISION[body?.status] ?? null;
    const hasStatement = body?.statement !== undefined;
    if (!id || !decision && !hasStatement || body?.decision !== undefined && !DECISIONS.includes(body.decision)) {
      return response(400, { error: "invalid-claim-update" });
    }
    let claim = db.getClaim(userId, id);
    if (!claim)
      return response(404, { error: "not-found" });
    const at = nowIso();
    if (hasStatement) {
      const statement = typeof body.statement === "string" ? body.statement.replace(/\s+/g, " ").trim() : "";
      if (statement.length < MIN_STATEMENT || statement.length > MAX_STATEMENT || hasPushBannedWords(statement, banned) || scrub(statement) !== statement) {
        return response(400, { error: "invalid-statement" });
      }
      if (statement !== claim.statement) {
        db.updateClaim(userId, id, { statement, history: withHistory(claim, { at, action: "refine", from: claim.statement, by: "user" }) });
        claim = db.getClaim(userId, id);
      }
    }
    if (decision) {
      const patch = decision === "undo" ? { status: "hypothesis", decidedBy: null } : { status: decision === "confirm" ? "confirmed" : "rejected", decidedBy: "user" };
      db.updateClaim(userId, id, { ...patch, history: withHistory(claim, { at, action: decision, by: "user" }) });
      applyEvaluation(db, userId, id, at);
    }
    return response(200, { claim: publicClaim(db, userId, db.getClaim(userId, id)) });
  }
  function setThemes(userId, body) {
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id || !Array.isArray(body?.themes) || body.themes.length > MAX_THEMES)
      return response(400, { error: "invalid-themes" });
    const claim = db.getClaim(userId, id);
    if (!claim)
      return response(404, { error: "not-found" });
    const vocabulary = db.listThemes(userId);
    const themes = [];
    for (const raw of body.themes) {
      if (!normalizeTheme(raw))
        return response(400, { error: "invalid-themes" });
      const theme = resolveTheme(raw, vocabulary);
      const themeId = "candidate" in theme ? theme.candidate : theme.id;
      if ("candidate" in theme)
        db.upsertTheme(userId, { id: themeId, label: themeId, synonyms: [], status: "proposed" });
      if (!themes.includes(themeId))
        themes.push(themeId);
    }
    db.updateClaim(userId, id, { themes, history: withHistory(claim, { at: nowIso(), action: "themes", by: "user" }) });
    return response(200, { claim: publicClaim(db, userId, db.getClaim(userId, id)) });
  }
  async function changed(result) {
    const res = await result;
    if (res.status === 200)
      onChange();
    return res;
  }
  return async function handleClaims(request, session, action) {
    if (personalContext?.isAvailable?.(session.id) !== true)
      return response(403, { error: "claims-unavailable" });
    if (typeof db.listClaims !== "function")
      return response(503, { error: "claims-unavailable" });
    const userId = session.id;
    if (action === "coach/claims/themes") {
      if (request.method !== "PUT")
        return response(405, { error: "method-not-allowed" });
      return changed(setThemes(userId, await request.json().catch(() => null)));
    }
    if (request.method === "GET") {
      const status = new URL(request.url).searchParams.get("status");
      const list = STATUSES.includes(status) ? db.listClaims(userId, status) : db.listClaims(userId).filter((claim) => claim.status !== "rejected");
      return response(200, { claims: list.map((claim) => publicClaim(db, userId, claim)) });
    }
    if (request.method === "PUT")
      return changed(decide(userId, await request.json().catch(() => null)));
    if (request.method === "DELETE") {
      if (request.headers.get("X-Confirm") !== DELETE_CONFIRMATION)
        return response(400, { error: "confirmation-required" });
      return changed(response(200, { deleted: db.deletePersona(userId) }));
    }
    return response(405, { error: "method-not-allowed" });
  };
}
