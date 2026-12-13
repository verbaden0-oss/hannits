import { ru } from "../../src/content/ru.ts";
import { SECTIONS, SECTION_LABEL_RU, sectionFor } from "./persona-sections.js";
import { applyEvaluation, dailyQuota, claimKey, newClaimId, shortTitle } from "./persona-store.js";
import { timeOfDayTheme, resolveTheme, STARTER_THEMES, overusedThemes } from "./persona-themes.js";
import { checkLimits } from "./limits.js";
import { hasPushBannedWords } from "./push.js";
import { scrub } from "./scrub.js";
import { hasMemoryRow, memoryNoteIds, migrateCoachMemory } from "./claims-chat.js";

const BATCH_SIZE = 20;
const MIN_STATEMENT = 8;
const MAX_STATEMENT = 160;
const MAX_EXCERPT = 240;
const MAX_THEMES = 3;
const MAX_KNOWN = 30;
const MAX_EVIDENCE_PER_CLAIM = 8;
const DEFAULT_TZ_OFFSET_MIN = 180;
const RECORD_KINDS = Object.freeze({
  thoughtRecords: "thought",
  urgesLog: "urge",
  lapseReviews: "lapse",
  therapySessions: "session",
  reflections: "reflection",
  checkins: "checkin",
  goals: "goal",
  skills: "skill"
});

const TEXT_FIELDS = Object.freeze({
  thoughtRecords: ["situation", "automaticThought", "emotions", "balancedThought", "action"],
  urgesLog: ["urge", "emotion", "antecedent", "automaticThought", "copingUsed"],
  lapseReviews: ["whatHappened", "triggers", "thoughts", "feelings", "whatHelped", "nextTime"],
  therapySessions: ["title", "summary", "keyInsights"],
  reflections: ["note"],
  checkins: ["note"],
  goals: ["title", "why"],
  skills: ["title", "goal"]
});

const SECTION_LIST = SECTIONS.map((id) => `${id} — ${SECTION_LABEL_RU[id]}`).join("; ");
const SYSTEM_PROMPT = `Ты ведёшь долговременную карту человека в приложении Stride.
На вход — новые записи пользователя (мысли, тяга, разборы, сессии, заметки, цели, навыки), уже известные утверждения (known) и словарь тем (themes).
Найди только устойчивые черты, которые подтверждаются этими записями. Разделы: ${SECTION_LIST}.
Особое внимание обращай не только на триггеры, но и на:
- approach (\xABКак со мной работать\xBB): какой стиль диалога, уровень прямоты, глубина разбора или формат шагов помогают человеку действовать, а что вызывает сопротивление;
- values, strengths, direction: ключевые ценности, сильные стороны и долгосрочное направление из целей, навыков и размышлений.
Если вывод совпадает по смыслу с известным утверждением, не переписывай его — верни sameAs с его id.
Не выдумывай, не оценивай, не ставь диагнозов, не давай советов, не пересказывай события.
Каждое утверждение: одно нейтральное короткое предложение о человеке на русском, до 160 символов, без markdown и эмодзи.
evidenceIds — id записей из records, на которых основан вывод (обязательно).
themes — 1–3 темы: из словаря, а если подходящей нет — одно-два строчных слова.
Если устойчивых выводов нет, верни пустой список. Максимум 3 утверждения.
Ответ строго JSON: {"claims":[{"dimension":"triggers","statement":"...","evidenceIds":["thought:abc"],"themes":["вечер"],"sameAs":null}]}`;

const normal = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
function textOf(value) {
  if (typeof value === "string")
    return value;
  if (Array.isArray(value))
    return value.filter((item) => typeof item === "string").join(", ");
  return "";
}

function buildDigest(records, { tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN } = {}) {
  const rows = [];
  for (const record of records) {
    const kind = RECORD_KINDS[record?.tbl];
    if (!kind || typeof record.rid !== "string")
      continue;
    const data = record.data && typeof record.data === "object" ? record.data : {};
    const joined = TEXT_FIELDS[record.tbl].map((field) => normal(textOf(data[field]))).filter(Boolean).join(" \xB7 ");
    const text = scrub(joined).slice(0, MAX_EXCERPT).trim();
    if (!text)
      continue;
    const timestamp = [data.at, data.createdAt, data.startedAt].find((value) => typeof value === "string" && value.includes("T")) ?? null;
    const theme = timestamp ? timeOfDayTheme(timestamp, tzOffsetMinutes) : null;
    rows.push({
      id: `${kind}:${record.rid}`,
      rid: record.rid,
      kind,
      at: timestamp ?? (typeof data.date === "string" ? data.date : null),
      text,
      autoThemes: theme ? [theme] : []
    });
  }
  return rows;
}

function validateClaim(raw, { allowedEvidence, known = [], themes = [], banned = [], overused = [] }) {
  if (!raw || typeof raw !== "object")
    return null;
  const dimension = sectionFor(raw.dimension);
  const statement = normal(raw.statement);
  if (!dimension || statement.length < MIN_STATEMENT || statement.length > MAX_STATEMENT)
    return null;
  if (hasPushBannedWords(statement, banned))
    return null;
  const evidence = Array.isArray(raw.evidenceIds) ? [...new Set(raw.evidenceIds.filter((id) => typeof id === "string" && allowedEvidence.has(id)))].slice(0, MAX_EVIDENCE_PER_CLAIM) : [];
  if (!evidence.length)
    return null;
  const resolved = [];
  for (const label of Array.isArray(raw.themes) ? raw.themes : []) {
    const theme = resolveTheme(label, themes);
    if (!theme)
      continue;
    const entry = "candidate" in theme ? { id: theme.candidate, label: theme.candidate, candidate: true } : { id: theme.id, label: theme.label, candidate: false };
    if (overused.includes(entry.id) || resolved.some((item) => item.id === entry.id))
      continue;
    resolved.push(entry);
    if (resolved.length >= MAX_THEMES)
      break;
  }
  const sameAs = typeof raw.sameAs === "string" && known.some((claim) => claim.id === raw.sameAs) ? raw.sameAs : null;
  return { dimension, statement, evidence, themes: resolved, sameAs };
}

async function extractClaims({ deepseek, model, digest, known, themes, banned, overused, timeoutMs = 90000 }) {
  if (!digest.length)
    return { claims: [], usage: null };
  const allowedEvidence = new Set(digest.map((row) => row.id));
  const result = await deepseek.complete({
    kind: "claims",
    model,
    system: SYSTEM_PROMPT,
    user: JSON.stringify({
      records: digest.map(({ id, kind, at, text }) => ({ id, kind, at, text })),
      known: known.map(({ id, section, statement }) => ({ id, section, statement })),
      themes: themes.filter((theme) => !theme.mergedInto).map((theme) => theme.label)
    }),
    maxTokens: 480,
    temperature: 0.2,
    timeoutMs
  });
  const list = Array.isArray(result?.json?.claims) ? result.json.claims : [];
  const claims = [];
  for (const raw of list) {
    const claim = validateClaim(raw, { allowedEvidence, known, themes, banned, overused });
    if (claim)
      claims.push(claim);
  }
  return { claims, usage: result?.usage ?? null };
}

function ensureThemes(db, userId) {
  if (db.listThemes(userId).length === 0) {
    for (const theme of STARTER_THEMES)
      db.upsertTheme(userId, { id: theme, label: theme, synonyms: [], status: "proposed" });
  }
  return db.listThemes(userId);
}

function reconcileLiveness(db, userId, records, nowIso) {
  if (records.length === 0)
    return 0;
  const present = new Set;
  const anyRid = new Set;
  for (const record of records) {
    anyRid.add(record.rid);
    const kind = RECORD_KINDS[record.tbl];
    if (kind)
      present.add(`${kind}:${record.rid}`);
  }
  const memoryRowSeen = hasMemoryRow(records);
  for (const id of memoryNoteIds(records))
    present.add(`memory:${id}`);
  const isPresent = (id) => {
    if (id.startsWith("record:"))
      return anyRid.has(id.slice("record:".length));
    if (id.startsWith("memory:") && !memoryRowSeen)
      return true;
    return present.has(id);
  };
  const kinds = [...Object.values(RECORD_KINDS), "record", "memory"];
  const dead = db.listEvidenceIds(userId, kinds, true).filter((id) => !isPresent(id));
  const revived = db.listEvidenceIds(userId, kinds, false).filter(isPresent);
  if (!dead.length && !revived.length)
    return 0;
  db.markEvidenceDead(userId, dead);
  db.reviveEvidence(userId, revived);
  for (const claimId of db.claimsForEvidence(userId, [...dead, ...revived]))
    applyEvaluation(db, userId, claimId, nowIso);
  return dead.length + revived.length;
}

function takeBatch(pending) {
  if (pending.length <= BATCH_SIZE)
    return pending;
  const edge = pending[BATCH_SIZE - 1].updated;
  let end = BATCH_SIZE;
  while (end < pending.length && pending[end].updated === edge)
    end += 1;
  return pending.slice(0, end);
}

function recordUsage(db, userId, day, model, usage, failure) {
  db.recordUsage({
    day,
    userId,
    kind: "claims",
    model,
    failure,
    hitTokens: usage?.hitTokens ?? 0,
    missTokens: usage?.missTokens ?? 0,
    outTokens: usage?.outTokens ?? 0,
    usd: usage?.usd ?? 0
  });
}

export async function sweepClaims({
  db,
  reader,
  deepseek,
  ownerId,
  model = "deepseek-flash",
  now = () => Date.now(),
  limitsConfig = {},
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN,
  banned = ru.coachAi.lexicon.banned
}) {
  if (!db || !reader || !deepseek || !ownerId)
    return { skipped: "not-configured" };
  const settings = db.getSettings(ownerId);
  if (!settings.enabled)
    return { skipped: "coach-disabled" };
  if (!settings.notes_consent_at)
    return { skipped: "no-consent" };
  const nowIso = new Date(now()).toISOString();
  const day = nowIso.slice(0, 10);
  const grant = settings.notes_consent_at;
  const stillGranted = () => {
    const current = db.getSettings(ownerId);
    return current.enabled === true && current.notes_consent_at === grant;
  };
  await migrateCoachMemory({ db, reader, userId: ownerId, nowIso, isCurrent: stillGranted });
  if (!stillGranted())
    return { skipped: "consent-changed" };
  const cursorKey = `claims:cursor:${ownerId}`;
  const cursor = db.getMeta(cursorKey) || "";
  const change = await reader.changedSince(cursor);
  if (!change.changed)
    return { skipped: "no-change" };
  const all = await reader.all();
  if (!stillGranted())
    return { skipped: "consent-changed" };
  reconcileLiveness(db, ownerId, all, nowIso);
  const pending = all.filter((record) => RECORD_KINDS[record.tbl] && typeof record.updated === "string" && record.updated > cursor).sort((a, b) => a.updated < b.updated ? -1 : a.updated > b.updated ? 1 : String(a.rid).localeCompare(String(b.rid)));
  const batch = takeBatch(pending);
  const remaining = pending.length - batch.length;
  const batchEnd = batch.at(-1)?.updated ?? "";
  const nextCursor = remaining === 0 ? [batchEnd, change.cursor].sort().at(-1) : batchEnd;
  const digest = buildDigest(batch, { tzOffsetMinutes });
  if (!digest.length) {
    db.setMeta(cursorKey, nextCursor);
    return { skipped: "nothing-usable" };
  }
  const quota = dailyQuota(db, ownerId, day);
  if (quota <= 0)
    return { skipped: "daily-limit" };
  try {
    checkLimits({ db, userId: ownerId, kind: "claims", day, ...limitsConfig });
  } catch {
    return { skipped: "limit" };
  }
  const themes = ensureThemes(db, ownerId);
  const existing = db.listClaims(ownerId);
  const known = existing.slice(0, MAX_KNOWN).map((claim) => ({ id: claim.id, section: claim.dimension, statement: scrub(claim.statement) }));
  const overused = overusedThemes(existing);
  let extracted;
  try {
    extracted = await extractClaims({ deepseek, model, digest, known, themes, banned, overused });
  } catch (err) {
    recordUsage(db, ownerId, day, model, err?.usage ?? null, true);
    return { skipped: "model-error" };
  }
  recordUsage(db, ownerId, day, model, extracted.usage, false);
  if (!stillGranted())
    return { skipped: "consent-changed" };
  const byEvidence = new Map(digest.map((row) => [row.id, row]));
  const byKey = new Map(existing.map((claim) => [claimKey(claim.dimension, claim.statement), claim.id]));
  const touched = new Set;
  let created = 0;
  let reinforced = 0;
  for (const claim of extracted.claims) {
    const targetId = claim.sameAs ?? byKey.get(claimKey(claim.dimension, claim.statement)) ?? null;
    if (!targetId && created >= quota)
      continue;
    for (const theme of claim.themes.filter((item) => item.candidate)) {
      if (!themes.some((known) => known.id === theme.id))
        db.upsertTheme(ownerId, { id: theme.id, label: theme.label, synonyms: [], status: "candidate" });
    }
    const themeIds = claim.themes.map((theme) => theme.id);
    for (const evidenceId of claim.evidence) {
      const row = byEvidence.get(evidenceId);
      db.upsertEvidence(ownerId, {
        id: evidenceId,
        kind: row.kind,
        at: row.at,
        excerpt: row.text,
        themes: [...new Set([...row.autoThemes, ...themeIds])].slice(0, MAX_THEMES)
      });
    }
    let claimId = targetId;
    if (claimId) {
      const target = db.getClaim(ownerId, claimId);
      const mergedThemes = [...new Set([...target?.themes ?? [], ...themeIds])].slice(0, MAX_THEMES);
      db.updateClaim(ownerId, claimId, { lastSeen: nowIso, themes: mergedThemes });
      reinforced += 1;
    } else {
      claimId = newClaimId(ownerId, claim.dimension, claim.statement, nowIso);
      db.insertClaim({
        userId: ownerId,
        id: claimId,
        dimension: claim.dimension,
        statement: claim.statement,
        provenance: "sweep",
        themes: themeIds,
        shortTitle: shortTitle(claim.statement),
        nowIso
      });
      byKey.set(claimKey(claim.dimension, claim.statement), claimId);
      created += 1;
    }
    db.linkEvidence(ownerId, claimId, claim.evidence, nowIso);
    touched.add(claimId);
  }
  for (const claimId of touched)
    applyEvaluation(db, ownerId, claimId, nowIso);
  db.setMeta(cursorKey, nextCursor);
  return { created, reinforced, examined: batch.length, remaining };
}
