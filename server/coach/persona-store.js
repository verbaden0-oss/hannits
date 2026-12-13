import { createHash } from "crypto";
import { evaluateClaim } from "./persona-confidence.js";

const MAX_CLAIMS_PER_SWEEP = 3;
const MAX_CLAIMS_PER_DAY = 10;
const normal = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
export function claimKey(section, statement) {
  return `${section}|${normal(statement).toLocaleLowerCase("ru").replace(/\u0451/g, "е").replace(/[^\p{L}\p{N} ]+/gu, "").trim()}`;
}

export function shortTitle(statement) {
  return statement.split(" ").slice(0, 6).join(" ").replace(/[.,;:!?\u2026]+$/u, "");
}

export function applyEvaluation(db, userId, claimId, nowIso) {
  const claim = db.getClaim(userId, claimId);
  if (!claim)
    return null;
  const next = evaluateClaim({
    provenance: claim.provenance,
    status: claim.status,
    decidedBy: claim.decidedBy,
    evidence: db.evidenceFor(userId, claimId),
    nowIso
  });
  const patch = { confidence: next.confidence, status: next.status, decidedBy: next.decidedBy };
  if (next.status !== claim.status) {
    patch.history = [...claim.history, { at: nowIso, action: "status", from: claim.status, to: next.status, by: next.decidedBy ?? "system" }].slice(-50);
  }
  db.updateClaim(userId, claimId, patch);
  return { ...claim, ...patch };
}

export function newClaimId(userId, section, statement, nowIso) {
  return `c_${createHash("sha1").update(`${userId}|${section}|${statement}|${nowIso}`).digest("hex").slice(0, 12)}`;
}

export function dailyQuota(db, userId, day, perCall = MAX_CLAIMS_PER_SWEEP) {
  return Math.max(0, Math.min(perCall, MAX_CLAIMS_PER_DAY - db.countClaimsSince(userId, day)));
}
