import { createHash } from "crypto";
import { sectionFor } from "./persona-sections.js";
import { claimKey, dailyQuota, applyEvaluation, newClaimId, shortTitle } from "./persona-store.js";
import { scrub } from "./scrub.js";

const MAX_EXCERPT = 240;
const MAX_RELATIONS = 10;
function memoryItems(records) {
  const row = records.find((record) => record?.tbl === "coachMemory" && record.rid === "notes" && !record.deleted);
  const items = Array.isArray(row?.data?.data) ? row.data.data : [];
  return items.filter((item) => item && typeof item.id === "string" && typeof item.text === "string" && typeof item.category === "string");
}

export function hasMemoryRow(records) {
  return records.some((record) => record?.tbl === "coachMemory" && record.rid === "notes" && !record.deleted);
}

export function memoryNoteIds(records) {
  return memoryItems(records).map((item) => item.id);
}

function claimBehindMemory(db, userId, memoryId) {
  if (typeof memoryId !== "string" || !memoryId)
    return null;
  return db.claimsForEvidence(userId, [`memory:${memoryId}`])[0] ?? null;
}

function findByKey(db, userId, section, statement) {
  const key = claimKey(section, statement);
  return db.listClaims(userId).find((claim) => claimKey(claim.dimension, claim.statement) === key)?.id ?? null;
}

export function recordChatClaims({ db, userId, updates, userMessage, nowIso, isOwner, consented }) {
  const result = { created: 0, reinforced: 0 };
  if (!isOwner || !consented || !Array.isArray(updates) || updates.length === 0)
    return result;
  const excerpt = scrub(String(userMessage ?? "")).replace(/\s+/g, " ").trim().slice(0, MAX_EXCERPT);
  const evidenceId = `chat:${createHash("sha1").update(`${userId}|${nowIso}|${userMessage ?? ""}`).digest("hex").slice(0, 12)}`;
  let quota = dailyQuota(db, userId, nowIso.slice(0, 10));
  let evidenceSaved = false;
  const saveEvidence = (fallback) => {
    if (evidenceSaved)
      return;
    db.upsertEvidence(userId, { id: evidenceId, kind: "chat", at: nowIso, excerpt: excerpt || scrub(fallback).slice(0, MAX_EXCERPT), themes: [] });
    evidenceSaved = true;
  };
  for (const update of updates) {
    const section = sectionFor(update?.category);
    const statement = typeof update?.text === "string" ? update.text.replace(/\s+/g, " ").trim() : "";
    if (!section || !statement)
      continue;
    const behind = claimBehindMemory(db, userId, update.targetId);
    let targetId = update.op === "replace" ? behind : null;
    targetId ??= findByKey(db, userId, section, statement);
    if (targetId) {
      saveEvidence(statement);
      db.updateClaim(userId, targetId, { lastSeen: nowIso });
      db.linkEvidence(userId, targetId, [evidenceId], nowIso);
      applyEvaluation(db, userId, targetId, nowIso);
      result.reinforced += 1;
      continue;
    }
    if (quota <= 0)
      continue;
    saveEvidence(statement);
    const id = newClaimId(userId, section, statement, nowIso);
    const relations = update.op === "contradict" && behind ? [{ type: "contradicts", id: behind }].slice(0, MAX_RELATIONS) : [];
    db.insertClaim({ userId, id, dimension: section, statement, provenance: "chat", shortTitle: shortTitle(statement), relations, nowIso });
    db.linkEvidence(userId, id, [evidenceId], nowIso);
    applyEvaluation(db, userId, id, nowIso);
    result.created += 1;
    quota -= 1;
  }
  return result;
}

export async function migrateCoachMemory({ db, reader, userId, nowIso, isCurrent = () => true }) {
  const flag = `persona:memory-migrated:${userId}`;
  if (db.getMeta(flag))
    return { created: 0 };
  const items = memoryItems(await reader.all());
  if (!isCurrent())
    return { created: 0 };
  let created = 0;
  for (const item of items) {
    const section = sectionFor(item.category);
    const statement = item.text.replace(/\s+/g, " ").trim();
    if (!section || statement.length < 2 || scrub(statement) !== statement)
      continue;
    const evidenceId = `memory:${item.id}`;
    db.upsertEvidence(userId, {
      id: evidenceId,
      kind: "memory",
      at: typeof item.createdAt === "string" ? item.createdAt : null,
      excerpt: scrub(statement).slice(0, MAX_EXCERPT),
      themes: []
    });
    let claimId = findByKey(db, userId, section, statement);
    if (!claimId) {
      claimId = newClaimId(userId, section, statement, `${nowIso}|${item.id}`);
      db.insertClaim({
        userId,
        id: claimId,
        dimension: section,
        statement,
        provenance: item.source === "user" ? "user" : "memory",
        shortTitle: shortTitle(statement),
        nowIso
      });
      created += 1;
    }
    db.linkEvidence(userId, claimId, [evidenceId], nowIso);
    applyEvaluation(db, userId, claimId, nowIso);
  }
  db.setMeta(flag, nowIso);
  return { created };
}
