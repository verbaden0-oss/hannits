import { Buffer } from "buffer";
import { scrub } from "./scrub.js";
import { isCompiledWikiPath, isCoachContextPath, WIKI_VAULT_ID } from "../shared/vault-guard.js";
import { terms, relevance } from "./chat-context.js";
import { createKnowledge, stripFrontmatter } from "./knowledge.js";

const FIELDS = {
  recoveryPlan: "values warningSigns triggers barriers copingCards.title copingCards.trigger copingCards.thought copingCards.action motivationSessions.focus motivationSessions.nextStepText startedAt relapses enabled",
  caseFormulation: "coreBeliefs.statement coreBeliefs.reframe intermediateRules.assumption intermediateRules.alternative stageOfChange pathway activeModes cdMemory.triggerQuote cdMemory.bestTechnique trainerWeakSpots",
  thoughtRecords: "situation automaticThought emotions evidenceFor evidenceAgainst balancedThought action distortions payoff date",
  urgesLog: "urge emotion antecedent automaticThought copingUsed triggerCategory haltFlags outcome intensity intensityAfter date",
  lapseReviews: "whatHappened triggers thoughts feelings whatHelped nextTime chain breakPoint episodeType haltFlags date",
  therapySessions: "title summary keyInsights turns.text turns.savedNotes.text distortionsAddressed experiments.hypothesis experiments.action experiments.learning mode"
};

const FIELD_PATHS = Object.fromEntries(Object.entries(FIELDS).map(([table, fields]) => [table, fields.split(" ").map((key) => [key, key.split(".")])]));
const LABELS = { recoveryPlan: "План восстановления", caseFormulation: "Формулировка случая", thoughtRecords: "Дневник мыслей", urgesLog: "Журнал тяги", lapseReviews: "Разбор", therapySessions: "Сессия" };
const EMPTY = { records: [], goals: [], diary: [] };
const MAX_TERMS = 5;
const SEARCH_CONCURRENCY = 4;
const MAX_FULL_NOTES = 2;
const MAX_FULL_NOTE_CHARS = 2600;
const MAX_WIKI_INDEX_CHARS = 1200;
const WIKI_BOOST = 6;
const WIKI_INDEX_SCORE = 0.5;
const wikiBoost = (source) => isCompiledWikiPath(source?.vault, source?.path) ? WIKI_BOOST : 0;
const clean = (value) => typeof value === "string" ? scrub(value).trim().toWellFormed() : "";
const longest = (text) => [...terms(text.replaceAll("[скрыто]", " "))].sort((a, b) => b.length - a.length).slice(0, MAX_TERMS);
const validId = (value) => typeof value === "string" && value.trim() !== "";
function valuesAt(value, path, i = 0) {
  if (Array.isArray(value))
    return value.flatMap((item) => valuesAt(item, path, i));
  if (i < path.length)
    return value && typeof value === "object" ? valuesAt(value[path[i]], path, i + 1) : [];
  const text = clean(typeof value === "number" || typeof value === "boolean" ? String(value) : value);
  return text ? [text] : [];
}

function project(rows) {
  const records = [], goals = [];
  let diaryDate = "", diaryText = "";
  for (const row of rows) {
    if (row?.deleted || !validId(row?.rid) || !row.data || typeof row.data !== "object")
      continue;
    const { tbl, rid, data } = row;
    if (tbl === "goals" && data.status === "active")
      goals.push(clean(data.title));
    if (tbl === "reflections" || tbl === "thoughtRecords") {
      const text = tbl === "reflections" ? clean(data.note) : [data.situation, data.automaticThought, data.balancedThought].map(clean).join(" ").trim();
      const date = typeof data.date === "string" ? `${data.date}/${data.createdAt || ""}` : "";
      if (text && date && date >= diaryDate) {
        diaryDate = date;
        diaryText = text;
      }
    }
    if (!Object.hasOwn(FIELD_PATHS, tbl))
      continue;
    const parts = [];
    for (const [key, path] of FIELD_PATHS[tbl]) {
      const text = valuesAt(data, path).join("; ");
      if (text)
        parts.push({ key, text });
    }
    if (parts.length)
      records.push({ source: { kind: "stride", table: tbl, id: rid }, parts });
  }
  return { records, goals: longest(goals.join(" ")), diary: longest(diaryText) };
}

function candidates(snapshot, notes, queryTerms) {
  const rows = [...notes];
  for (const { source, parts } of snapshot.records) {
    const priority = source.table === "recoveryPlan" ? 2 : source.table === "caseFormulation" ? 1 : 0;
    const scored = parts.map((part) => ({ ...part, score: relevance(part.text, queryTerms) }));
    scored.sort((a, b) => b.score - a.score);
    const score = scored[0].score;
    if (!priority && !score)
      continue;
    const [first, ...rest] = scored;
    rows.push({ source, priority, score, label: `${LABELS[source.table]} \xB7 ${first.key}`, text: first.text + rest.map((p) => `
${p.key}: ${p.text}`).join("") });
  }
  for (const row of notes) {
    const score = relevance(row.text, queryTerms);
    row.score = row.wikiIndex ? WIKI_INDEX_SCORE : score && score + wikiBoost(row.source);
  }
  return rows.filter((r) => r.priority || r.score).sort((a, b) => b.priority - a.priority || b.score - a.score);
}

const jsonBytes = (value) => Buffer.byteLength(JSON.stringify(value), "utf8");
const stringBytes = (text) => jsonBytes(text) - 2;
function fit(text, bytes) {
  let end = 0;
  for (const char of text) {
    bytes -= stringBytes(char);
    if (bytes < 0)
      break;
    end += char.length;
  }
  return text.slice(0, end).trimEnd();
}

function fittingBody(row, bytes, queryTerms) {
  const prefix = fit(row.text, bytes);
  if (row.priority || prefix === row.text || relevance(prefix, queryTerms))
    return prefix;
  for (const match of row.text.matchAll(/[\p{L}\p{N}]{3,}/gu)) {
    const room = bytes - stringBytes(match[0]);
    if (room < 0 || !relevance(match[0], queryTerms))
      continue;
    const from = Math.max(0, match.index - Math.floor(room / 6));
    const before = row.text.slice(from, match.index).replace(/^\S+\s*/u, "");
    return fit(before + row.text.slice(match.index), bytes);
  }
  return "";
}

function pack(rows, maxBytes, queryTerms) {
  const sources = [], included = new Set, chunks = [];
  let left = maxBytes - jsonBytes({ text: "", sources: [] });
  for (const [i, row] of rows.entries()) {
    const key = JSON.stringify(row.source);
    const newSource = !included.has(key);
    const header = `${chunks.length ? `

` : ""}${row.label}: `;
    const overhead = stringBytes(header) + (newSource ? Buffer.byteLength(key) + Number(sources.length > 0) : 0);
    let available = left - overhead;
    const next = rows[i + 1];
    if (row.priority === 2 && next?.priority === 1) {
      const secondOverhead = stringBytes(`

${next.label}: `) + jsonBytes(next.source) + 1;
      const shared = available - secondOverhead;
      const firstCharBytes = (s) => stringBytes(String.fromCodePoint(s.codePointAt(0)));
      const firstMin = firstCharBytes(row.text), nextMin = firstCharBytes(next.text);
      if (shared >= firstMin + nextMin) {
        const reserve = Math.min(shared - firstMin, stringBytes(next.text), Math.max(nextMin, Math.floor(shared / 2)));
        available = shared - reserve;
      }
    }
    if (available <= 0)
      continue;
    const body = fittingBody(row, available, queryTerms);
    if (!body)
      continue;
    chunks.push(header, body);
    left -= overhead + stringBytes(body);
    if (newSource) {
      included.add(key);
      sources.push({ ...row.source });
    }
  }
  return sources.length ? { text: chunks.join(""), sources } : null;
}

export function createPersonalContext({ ownerId, reader, obsidian, db, notesVaults = null, maxBytes = 12 * 1024, cacheTtlMs = 60000, timeoutMs = 2000, now = Date.now }) {
  const isAvailable = (userId) => validId(ownerId) && userId === ownerId;
  let grant = null;
  function currentGrant() {
    let at = null;
    try {
      at = db.getSettings(ownerId).notes_consent_at;
    } catch {
      console.warn("[coach/personal-context] settings unavailable");
    }
    if (!validId(at)) {
      grant = null;
      return null;
    }
    if (grant?.at !== at)
      grant = { at, cache: null, expires: 0, pending: null };
    return grant;
  }
  function recordsFor(g, deadline) {
    if (!reader)
      return EMPTY;
    if (g.cache && now() < g.expires)
      return g.cache;
    if (!g.pending) {
      g.cache = null;
      const read = Promise.resolve().then(() => currentGrant() === g ? reader.all() : []);
      g.pending = Promise.race([read, deadline]).then((rows) => {
        if (rows === null || currentGrant() !== g)
          return EMPTY;
        const snapshot = project(rows);
        g.cache = snapshot;
        g.expires = now() + cacheTtlMs;
        return snapshot;
      }).catch(() => {
        console.warn("[coach/personal-context] PocketBase unavailable");
        return EMPTY;
      }).finally(() => {
        g.pending = null;
      });
    }
    return g.pending;
  }
  async function noteVaults() {
    if (notesVaults !== null)
      return Array.isArray(notesVaults) ? notesVaults.filter(validId) : [];
    const list = await obsidian.listVaults();
    return Array.isArray(list) ? list.filter((v) => v && !v.mirror && ![v.id, v.name].some((s) => typeof s === "string" && s.toLowerCase() === "stride")).map((v) => v.id).filter(validId) : [];
  }
  function knowledge(userId) {
    if (!isAvailable(userId) || !obsidian)
      return null;
    const g = currentGrant();
    return g && createKnowledge({ obsidian, listVaults: noteVaults, active: () => currentGrant() === g });
  }
  async function forUser(userId, queryText, { background = false } = {}) {
    if (!isAvailable(userId) || !(maxBytes > 0 && Number.isFinite(maxBytes)))
      return null;
    const g = currentGrant();
    if (!g)
      return null;
    let timer, expired = false;
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => {
        expired = true;
        console.warn("[coach/personal-context] source deadline exceeded");
        resolve(null);
      }, timeoutMs);
    });
    const wait = (promise) => Promise.race([promise, deadline]);
    const active = () => !expired && currentGrant() === g;
    const notes = new Map, queryTerms = new Set;
    let vaultIds, warned = false;
    const warnNotes = () => {
      if (!warned) {
        warned = true;
        console.warn("[coach/personal-context] ObsidianWeb unavailable");
      }
    };
    async function search(batch) {
      if (!obsidian || !batch.length || !active())
        return;
      try {
        vaultIds ??= [...new Set(await wait(noteVaults()) ?? [])];
      } catch {
        warnNotes();
        vaultIds = [];
        return;
      }
      let index = 0;
      const total = batch.length * vaultIds.length;
      async function worker() {
        while (index < total && active()) {
          const slot = index++, vault = vaultIds[slot % vaultIds.length], term = batch[Math.floor(slot / vaultIds.length)];
          try {
            const files = await wait(obsidian.search(vault, term));
            if (!Array.isArray(files) || !active())
              continue;
            for (const file of files) {
              if (!validId(file?.path) || !isCoachContextPath(vault, file.path) || !Array.isArray(file.matches))
                continue;
              for (const match of file.matches) {
                const text = clean(match?.text);
                if (!text)
                  continue;
                const key = JSON.stringify([vault, file.path, text]);
                if (!notes.has(key))
                  notes.set(key, { label: "Заметка", text, priority: 0, source: { kind: "note", vault, path: file.path } });
              }
            }
          } catch {
            warnNotes();
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(SEARCH_CONCURRENCY, total) }, worker));
    }
    function addTerms(words) {
      const added = [];
      for (const word of words) {
        if (word && !queryTerms.has(word) && queryTerms.size < MAX_TERMS) {
          added.push(word);
          queryTerms.add(word);
        }
      }
      return added;
    }
    async function enrichFullNotes() {
      if (!obsidian || typeof obsidian.readFile !== "function" || notes.size === 0 || !active())
        return;
      const byFile = new Map;
      for (const entry of notes.values()) {
        const { vault, path } = entry.source ?? {};
        if (!validId(vault) || !validId(path) || !isCoachContextPath(vault, path) || !path.toLowerCase().endsWith(".md"))
          continue;
        const fileKey = JSON.stringify([vault, path]);
        const prev = byFile.get(fileKey) ?? { vault, path, score: wikiBoost(entry.source) };
        prev.score += relevance(entry.text, queryTerms) + 1;
        byFile.set(fileKey, prev);
      }
      const picked = [...byFile.values()].sort((a, b) => b.score - a.score).slice(0, MAX_FULL_NOTES);
      if (!picked.length)
        return;
      await Promise.all(picked.map(async ({ vault, path }) => {
        if (!active())
          return;
        try {
          const file = await wait(obsidian.readFile(vault, path));
          if (!file || typeof file.content !== "string" || !active())
            return;
          const full = clean(stripFrontmatter(file.content)).replace(/\s+/g, " ").slice(0, MAX_FULL_NOTE_CHARS).trim();
          if (!relevance(full, queryTerms))
            return;
          for (const [k, v] of notes.entries()) {
            if (v.source?.vault === vault && v.source?.path === path)
              notes.delete(k);
          }
          notes.set(JSON.stringify([vault, path, "__full__"]), {
            label: `Заметка \xB7 ${path}`,
            text: full,
            priority: 0,
            source: { kind: "note", vault, path }
          });
        } catch {}
      }));
    }
    async function addWikiIndex() {
      const matched = [...notes.values()].some((n) => isCompiledWikiPath(n.source?.vault, n.source?.path));
      if (!matched || typeof obsidian.readFile !== "function" || !active())
        return;
      try {
        const file = await wait(obsidian.readFile(WIKI_VAULT_ID, "index.md"));
        if (!file || typeof file.content !== "string" || !active())
          return;
        const text = clean(stripFrontmatter(file.content)).replace(/\s+/g, " ").slice(0, MAX_WIKI_INDEX_CHARS).trim();
        if (!text)
          return;
        const isIndex = (source) => source?.vault === WIKI_VAULT_ID && source?.path === "index.md";
        for (const [k, v] of notes.entries())
          if (isIndex(v.source))
            notes.delete(k);
        notes.set("__wiki-index__", { label: "Карта знаний", text, priority: 0, wikiIndex: true, source: { kind: "note", vault: WIKI_VAULT_ID, path: "index.md" } });
      } catch {}
    }
    try {
      const base = longest(clean(queryText));
      const [snapshot] = await Promise.all([wait(recordsFor(g, deadline)), search(addTerms(background ? base.slice(0, 3) : base))]);
      if (background && active()) {
        const { goals, diary } = snapshot ?? EMPTY;
        await search(addTerms([goals[0], diary[0], ...base, ...goals, ...diary]));
      }
      await enrichFullNotes();
      await addWikiIndex();
      if (currentGrant() !== g)
        return null;
      return pack(candidates(snapshot ?? EMPTY, [...notes.values()], queryTerms), maxBytes, queryTerms);
    } finally {
      clearTimeout(timer);
    }
  }
  return { isAvailable, forUser, knowledge };
}
