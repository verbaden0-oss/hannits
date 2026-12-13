import { sectionFor } from "./persona-sections.js";
import { relevance, terms } from "./chat-context.js";

const MAX_CONFIRMED = 8;
const MAX_HYPOTHESES = 3;
const MAX_PROFILE_APPROACH = 4;
const MAX_PROFILE_ANCHOR = 3;
const MAX_AGENT_CLAIMS = 10;
const AGENT_SECTION_PRIORITY = new Map([
  ["approach", 5],
  ["values", 4],
  ["direction", 3],
  ["strengths", 2],
  ["triggers", 1]
]);

const USED_STATUSES = new Set(["confirmed", "hypothesis"]);
function compareStrength(a, b) {
  return (b.confidence ?? 0) - (a.confidence ?? 0) || String(b.lastSeen ?? "").localeCompare(String(a.lastSeen ?? ""));
}

function rank(items, queryTerms, limit) {
  return items.map((claim) => ({ claim, score: relevance(claim.statement, queryTerms) })).sort((a, b) => b.score - a.score || (b.claim.confidence ?? 0) - (a.claim.confidence ?? 0) || String(b.claim.lastSeen ?? "").localeCompare(String(a.claim.lastSeen ?? ""))).slice(0, limit).map((entry) => entry.claim);
}

function selectProfile(confirmedClaims) {
  const buckets = {
    approach: [],
    values: [],
    strengths: [],
    direction: []
  };
  const sorted = [...confirmedClaims].sort(compareStrength);
  for (const claim of sorted) {
    const section = sectionFor(claim.dimension);
    if (!section || !(section in buckets))
      continue;
    const cap = section === "approach" ? MAX_PROFILE_APPROACH : MAX_PROFILE_ANCHOR;
    if (buckets[section].length >= cap)
      continue;
    if (!buckets[section].includes(claim.statement))
      buckets[section].push(claim.statement);
  }
  const profile = {};
  for (const [key, list] of Object.entries(buckets)) {
    if (list.length > 0)
      profile[key] = list;
  }
  return Object.keys(profile).length > 0 ? profile : null;
}

export function selectPersonaForAgent(claims, limit = MAX_AGENT_CLAIMS) {
  const live = (Array.isArray(claims) ? claims : []).filter((claim) => claim && typeof claim.statement === "string" && claim.statement.trim().length > 0 && (claim.status === undefined || USED_STATUSES.has(claim.status)));
  return live.sort((a, b) => {
    const aConfirmed = a.status === "hypothesis" ? 0 : 1;
    const bConfirmed = b.status === "hypothesis" ? 0 : 1;
    if (bConfirmed !== aConfirmed)
      return bConfirmed - aConfirmed;
    const aPrio = AGENT_SECTION_PRIORITY.get(sectionFor(a.dimension) ?? "") ?? 0;
    const bPrio = AGENT_SECTION_PRIORITY.get(sectionFor(b.dimension) ?? "") ?? 0;
    if (bPrio !== aPrio)
      return bPrio - aPrio;
    return compareStrength(a, b);
  }).slice(0, limit);
}

export function selectPersonaForChat(claims, queryText) {
  const live = (Array.isArray(claims) ? claims : []).filter((claim) => claim && typeof claim.statement === "string" && USED_STATUSES.has(claim.status));
  if (live.length === 0)
    return null;
  const queryTerms = terms(queryText);
  const confirmedClaims = live.filter((claim) => claim.status === "confirmed");
  const confirmed = rank(confirmedClaims, queryTerms, MAX_CONFIRMED);
  const hypotheses = rank(live.filter((claim) => claim.status === "hypothesis"), queryTerms, MAX_HYPOTHESES);
  const profile = selectProfile(confirmedClaims);
  return {
    ...profile ? { profile } : {},
    confirmed: confirmed.map((claim) => ({
      id: claim.id,
      dimension: claim.dimension,
      statement: claim.statement,
      confidence: Math.round((claim.confidence ?? 0) * 100) / 100
    })),
    hypotheses: hypotheses.map((claim) => ({
      id: claim.id,
      dimension: claim.dimension,
      statement: claim.statement,
      status: "hypothesis"
    }))
  };
}

export function readPersonaForChat(db, userId, queryText) {
  if (!db || typeof db.listClaims !== "function")
    return null;
  try {
    return selectPersonaForChat(db.listClaims(userId), queryText);
  } catch {
    return null;
  }
}
