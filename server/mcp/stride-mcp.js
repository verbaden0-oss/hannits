import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync, openSync, closeSync, rmSync, statSync } from "fs";
import { join, dirname } from "path";
import { randomUUID } from "crypto";
import { scrub } from "../coach/scrub.js";
import { isPrivateVaultPath, WIKI_VAULT_ID, resolveSafeVaultPath } from "../shared/vault-guard.js";
import { selectPersonaForChat } from "../coach/persona-chat.js";
import { validateFollowUp, computeNotBefore, LOOP_TTL_MS } from "../coach/open-loop.js";

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "stride-mcp", version: "1.0.0" };
const STALE_LOCK_MS = 10 * 60 * 1000;
const VALID_REVIEW_DAYS = new Set([7, 14, 30]);
const DEFAULT_TZ_OFFSET_MIN = 180;
const REQUIRED_FRONTMATTER = ["id", "type", "status", "created", "updated", "tags", "summary"];
export const STRIDE_MCP_TOOLS = [
  {
    name: "stride_get_context",
    description: "Read user Persona Profile (approach, values, strengths, direction), active goals, skills, open tasks, active open loop, latest weekly brief, and open decisions from Stride.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional topic/question to rank relevant persona claims." }
      }
    }
  },
  {
    name: "stride_open_loop",
    description: "Create an open follow-up loop on the Stride Today screen (max 115 chars, Russian, guilt-free).",
    inputSchema: {
      type: "object",
      required: ["question"],
      properties: {
        question: { type: "string", description: "Short Russian check-in question (<= 115 chars)." },
        when: { type: "string", enum: ["tonight", "tomorrow", "later"], description: "When to surface the question." }
      }
    }
  },
  {
    name: "stride_save_decision",
    description: "Save a strategic decision to Stride Decision Journal with automatic 7/14/30-day review loop and Obsidian sync.",
    inputSchema: {
      type: "object",
      required: ["title", "chosenOption"],
      properties: {
        title: { type: "string" },
        chosenOption: { type: "string" },
        alternatives: { type: "array", items: { type: "string" } },
        rationale: { type: "string" },
        premortemRisk: { type: "string" },
        expectedOutcome: { type: "string" },
        reviewDays: { type: "number", enum: [7, 14, 30] }
      }
    }
  },
  {
    name: "vault_search",
    description: "Hybrid SQLite FTS5 + [[wikilinks]] graph search across allowed ObsidianWeb vaults (excludes 30_Private).",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string" },
        vault: { type: "string", description: "Optional vault name filter." },
        limit: { type: "number", description: "Max results (1..15, default 6)." },
        hops: { type: "number", description: "Graph neighbor hops (0..2, default 1)." }
      }
    }
  },
  {
    name: "vault_read",
    description: "Safely read a markdown note from an ObsidianWeb vault (blocks 30_Private, hidden dirs, .env, traversal).",
    inputSchema: {
      type: "object",
      required: ["vault", "path"],
      properties: {
        vault: { type: "string" },
        path: { type: "string" },
        maxChars: { type: "number", description: "Max characters to return (default 8000, max 24000)." }
      }
    }
  },
  {
    name: "vault_graph_neighbors",
    description: "Inspect incoming and outgoing [[wikilinks]] graph neighbors (1-2 hops) around a specific note.",
    inputSchema: {
      type: "object",
      required: ["vault", "path"],
      properties: {
        vault: { type: "string" },
        path: { type: "string" },
        hops: { type: "number", description: "1 or 2 hops (default 1)." }
      }
    }
  },
  {
    name: "wiki_stage_write",
    description: "Write a .md/.base note into мозг-наставника (ONLY 10_Staging/, 20_Wiki/, 40_Bases/, index.md, log.md). Validates [[wikilinks]] before saving and auto-commits in Git.",
    inputSchema: {
      type: "object",
      required: ["path", "content"],
      properties: {
        path: { type: "string", description: "Relative path inside мозг-наставника (e.g. 10_Staging/synthesis.md)." },
        content: { type: "string", description: "Markdown content to write." },
        commitMessage: { type: "string", description: "Optional short Git commit message." },
        allowUnresolvedLinks: { type: "boolean", description: "Allowed ONLY for 10_Staging/ drafts when referencing planned pages." }
      }
    }
  },
  {
    name: "wiki_validate_links",
    description: "Validate [[wikilinks]] and #Headings in a markdown string, or audit all of мозг-наставника/20_Wiki/ (also reports orphan pages and invalid YAML frontmatter).",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Optional markdown text to validate. If omitted, audits all files in 20_Wiki/." }
      }
    }
  }
];

function cleanField(value, maxLen) {
  if (typeof value !== "string")
    return "";
  return scrub(value).replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function summarizeStrideRecords(records, nowMs, tzOffsetMinutes) {
  const today = new Date(nowMs + tzOffsetMinutes * 60000).toISOString().slice(0, 10);
  const goals = [];
  const skills = [];
  const openTasks = [];
  const overdueTasks = [];
  const habits = [];
  for (const row of Array.isArray(records) ? records : []) {
    if (!row || row.deleted || !row.data || typeof row.data !== "object")
      continue;
    const { tbl, rid, data } = row;
    if (tbl === "goals" && data.status === "active" && goals.length < 10) {
      goals.push({ id: rid, title: cleanField(data.title, 80), why: cleanField(data.why, 120), targetDate: data.targetDate ?? null });
    } else if (tbl === "skills" && skills.length < 10) {
      skills.push({ id: rid, title: cleanField(data.title, 70), goal: cleanField(data.goal, 100) });
    } else if (tbl === "tasks" && data.status === "open") {
      const item = { id: rid, title: cleanField(data.title, 80), date: data.date ?? null, postponedCount: Number(data.postponedCount) || 0 };
      if (typeof data.date === "string" && data.date < today) {
        if (overdueTasks.length < 10)
          overdueTasks.push(item);
      } else if (openTasks.length < 12) {
        openTasks.push(item);
      }
    } else if (tbl === "habits" && !data.archived && habits.length < 12) {
      habits.push({ id: rid, title: cleanField(data.title, 60), mini: cleanField(data.mini, 60) });
    }
  }
  return { today, goals, skills, openTasks, overdueTasks, habits };
}

function frontmatterIssue(markdown) {
  const text = markdown.replace(/^\uFEFF/, "").replace(/\r\n/g, `
`);
  if (!text.startsWith(`---
`))
    return { issue: "missing-frontmatter" };
  const end = text.indexOf(`
---`, 3);
  if (end === -1)
    return { issue: "unclosed-frontmatter" };
  const present = new Set([...text.slice(4, end).matchAll(/^([A-Za-z_][\w-]*):/gm)].map((m) => m[1]));
  const keys = REQUIRED_FRONTMATTER.filter((key) => !present.has(key));
  return keys.length ? { issue: "missing-keys", keys } : null;
}

function collectWikiFiles(dir, prefix = "", out = []) {
  if (!existsSync(dir))
    return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (isPrivateVaultPath(rel))
      continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory())
      collectWikiFiles(abs, rel, out);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
      out.push({ rel, abs });
  }
  return out;
}

export function createStrideMcp({
  coachDb = null,
  vaultIndex,
  vaultsDir,
  ownerId = null,
  reader = null,
  onPersonaChange = null,
  gitCommit = null,
  now = () => Date.now(),
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MIN
}) {
  let wikiWrites = Promise.resolve();
  async function writeWiki(args) {
    // Brain and MCP can write the same repository from different processes.
    // The brain sandbox may only write inside the wiki, and the wiki root belongs to root: keep the lock in .git.
    const wikiRoot = join(vaultsDir, WIKI_VAULT_ID);
    const gitDir = join(wikiRoot, ".git");
    const lock = join(existsSync(gitDir) ? gitDir : wikiRoot, "stride-wiki-write.lock");
    mkdirSync(wikiRoot, { recursive: true });
    const held = statSync(lock, { throwIfNoEntry: false });
    // A crashed process leaves its lock behind; a live write never takes this long.
    if (held && Date.now() - held.mtimeMs > STALE_LOCK_MS) rmSync(lock, { force: true });
    let fd;
    try {
      fd = openSync(lock, "wx", 0o600);
    } catch (err) {
      if (err.code === "EEXIST") return { ok: false, error: "wiki-busy" };
      throw err;
    }
    try {
      return await writeLocked(args);
    } finally {
      closeSync(fd);
      rmSync(lock, { force: true });
    }
  }

  async function writeLocked(args) {
    const resolved = resolveSafeVaultPath(vaultsDir, WIKI_VAULT_ID, args.path, { forWrite: true });
    if (!resolved.ok)
      return { ok: false, error: resolved.reason };
    if (typeof args.content !== "string" || !args.content.trim()) {
      return { ok: false, error: "empty-content" };
    }
    vaultIndex.syncFromDisk(vaultsDir);
    const isStaging = resolved.relPath.toLowerCase().startsWith("10_staging/");
    const allowUnresolved = Boolean(args.allowUnresolvedLinks && isStaging);
    if (resolved.relPath.toLowerCase().endsWith(".md") && !allowUnresolved) {
      const validation = vaultIndex.validateLinks(args.content, WIKI_VAULT_ID, { selfPath: resolved.relPath });
      if (!validation.ok) {
        return {
          ok: false,
          error: "broken-wikilinks",
          validationErrors: validation.errors
        };
      }
    }
    const commit = async (message) => {
      if (!gitCommit) return false;
      try {
        return await gitCommit(resolved.relPath, message);
      } catch {
        return false;
      }
    };
    if (existsSync(resolved.absPath))
      await commit(`snapshot: before ${resolved.relPath}`);
    mkdirSync(dirname(resolved.absPath), { recursive: true });
    // Write in place: it keeps the owner and mode, and the brain cannot create files next to index.md and log.md.
    // The previous text is already in the snapshot commit.
    writeFileSync(resolved.absPath, args.content, "utf8");
    if (resolved.relPath.toLowerCase().endsWith(".md")) {
      vaultIndex.upsertDocument(WIKI_VAULT_ID, resolved.relPath, args.content, now());
    }
    const msg = typeof args.commitMessage === "string" && args.commitMessage.trim() ? args.commitMessage.trim().slice(0, 100) : `wiki: update ${resolved.relPath}`;
    const committed = await commit(msg);
    return {
      ok: true,
      vault: WIKI_VAULT_ID,
      path: resolved.relPath,
      bytes: Buffer.byteLength(args.content, "utf8"),
      committed,
      ...(gitCommit && !committed ? { warning: "wiki-commit-not-created" } : {})
    };
  }

  // Coalesce read-only requests in the same turn. Writes and validation always refresh.
  let refreshed = false;
  function refreshForRead() {
    if (refreshed) return;
    vaultIndex.syncFromDisk(vaultsDir);
    refreshed = true;
    queueMicrotask(() => { refreshed = false; });
  }
  const toolHandlers = {
    async stride_get_context(args = {}) {
      const nowMs = now();
      const query = typeof args.query === "string" ? args.query : "";
      const claims = coachDb && ownerId && typeof coachDb.listClaims === "function" ? coachDb.listClaims(ownerId) : [];
      const persona = selectPersonaForChat(claims, query);
      const openLoop = coachDb && ownerId && typeof coachDb.getOpenLoop === "function" ? coachDb.getOpenLoop(ownerId) : null;
      const weeklyBrief = coachDb && ownerId && typeof coachDb.getLatestWeeklyBrief === "function" ? coachDb.getLatestWeeklyBrief(ownerId) : null;
      const decisions = coachDb && ownerId && typeof coachDb.listDecisions === "function" ? coachDb.listDecisions(ownerId, 10) : [];
      let strideSummary = null;
      if (reader && typeof reader.all === "function") {
        try {
          const rows = await reader.all({ tables: ["goals", "skills", "tasks", "habits"] });
          strideSummary = summarizeStrideRecords(rows, nowMs, tzOffsetMinutes);
        } catch {
          strideSummary = { error: "pocketbase-unavailable" };
        }
      }
      return {
        persona,
        stride: strideSummary,
        openLoop: openLoop ? { id: openLoop.id, question: openLoop.question, source: openLoop.source, status: openLoop.status } : null,
        weeklyBrief: weeklyBrief ? { weekKey: weeklyBrief.weekKey, headline: weeklyBrief.headline, synthesis: weeklyBrief.synthesis, mainLever: weeklyBrief.mainLever, strategicQuestion: weeklyBrief.strategicQuestion } : null,
        decisions: decisions.map((d) => ({
          id: d.id,
          title: d.title,
          chosenOption: d.chosenOption,
          status: d.status,
          reviewDays: d.reviewDays,
          premortemRisk: d.premortemRisk
        }))
      };
    },
    async stride_open_loop(args = {}) {
      if (!coachDb || !ownerId)
        return { ok: false, error: "stride-db-not-configured" };
      const validated = validateFollowUp({ question: args.question, when: args.when ?? "tomorrow" }, []);
      if (!validated)
        return { ok: false, error: "invalid-loop-question" };
      const nowMs = now();
      const id = `mcp:${randomUUID().slice(0, 10)}`;
      coachDb.upsertAgentLoop(ownerId, {
        id,
        question: validated.question,
        source: "agent",
        experimentId: null,
        whenKind: validated.when,
        notBefore: computeNotBefore(validated.when, nowMs, tzOffsetMinutes),
        firstShownAt: null,
        expiresAt: nowMs + LOOP_TTL_MS,
        status: "open",
        private: true,
        createdAt: nowMs,
        closedAt: null
      });
      return { ok: true, id, question: validated.question, when: validated.when };
    },
    async stride_save_decision(args = {}) {
      if (!coachDb || !ownerId)
        return { ok: false, error: "stride-db-not-configured" };
      const title = cleanField(args.title, 140);
      const chosenOption = cleanField(args.chosenOption, 120);
      if (title.length < 3 || chosenOption.length < 2) {
        return { ok: false, error: "invalid-decision-fields" };
      }
      const alternatives = Array.isArray(args.alternatives) ? args.alternatives.map((a) => cleanField(a, 100)).filter(Boolean).slice(0, 4) : [];
      const rationale = cleanField(args.rationale, 240);
      const premortemRisk = cleanField(args.premortemRisk, 220);
      const expectedOutcome = cleanField(args.expectedOutcome, 220);
      const rawDays = Number(args.reviewDays);
      const reviewDays = VALID_REVIEW_DAYS.has(rawDays) ? rawDays : 14;
      const nowMs = now();
      const decision = coachDb.insertDecision(ownerId, {
        id: randomUUID().slice(0, 12),
        title,
        chosenOption,
        alternatives,
        rationale,
        premortemRisk,
        expectedOutcome,
        reviewDays,
        reviewAt: nowMs + reviewDays * 86400000,
        createdAt: nowMs
      });
      await Promise.resolve(onPersonaChange?.()).catch(() => {});
      return { ok: true, decision };
    },
    async vault_search(args = {}) {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      if (!query)
        return { results: [] };
      refreshForRead();
      const vault = typeof args.vault === "string" && args.vault.trim() ? args.vault.trim() : null;
      const limit = Math.max(1, Math.min(15, Number(args.limit) || 6));
      const hops = Math.max(0, Math.min(2, Number(args.hops ?? 1)));
      const results = vaultIndex.searchHybridGraph(query, { vault, limit, hops }).map((hit) => hit.vault === WIKI_VAULT_ID ? hit : { ...hit, snippet: scrub(hit.snippet) });
      return { results, indexStats: vaultIndex.stats() };
    },
    async vault_read(args = {}) {
      const resolved = resolveSafeVaultPath(vaultsDir, args.vault, args.path, { forWrite: false });
      if (!resolved.ok)
        return { ok: false, error: resolved.reason };
      if (!existsSync(resolved.absPath))
        return { ok: false, error: "not-found" };
      const source = readFileSync(resolved.absPath, "utf8");
      const raw = resolved.vault === WIKI_VAULT_ID ? source : scrub(source);
      const maxChars = Math.max(200, Math.min(24000, Number(args.maxChars) || 8000));
      const truncated = raw.length > maxChars;
      return {
        ok: true,
        vault: resolved.vault,
        path: resolved.relPath,
        content: truncated ? `${raw.slice(0, maxChars)}
…[truncated]` : raw,
        truncated
      };
    },
    async vault_graph_neighbors(args = {}) {
      const resolved = resolveSafeVaultPath(vaultsDir, args.vault, args.path, { forWrite: false });
      if (!resolved.ok)
        return { ok: false, error: resolved.reason };
      refreshForRead();
      const hops = Math.max(1, Math.min(2, Number(args.hops) || 1));
      return {
        ok: true,
        vault: resolved.vault,
        path: resolved.relPath,
        ...vaultIndex.getNeighbors(resolved.vault, resolved.relPath, hops)
      };
    },
    wiki_stage_write(args = {}) {
      // Snapshots and commits share the vault's Git index.
      const result = wikiWrites.then(() => writeWiki(args));
      wikiWrites = result.catch(() => {});
      return result;
    },
    async wiki_validate_links(args = {}) {
      vaultIndex.syncFromDisk(vaultsDir);
      if (typeof args.content === "string" && args.content.trim()) {
        return vaultIndex.validateLinks(args.content, WIKI_VAULT_ID);
      }
      const wikiDir = join(vaultsDir, WIKI_VAULT_ID, "20_Wiki");
      const files = collectWikiFiles(wikiDir, "20_Wiki");
      const report = [];
      const orphans = [];
      const frontmatterIssues = [];
      const linkCache = new Map();
      let checkedLinks = 0;
      for (const f of files) {
        const content = readFileSync(f.abs, "utf8");
        const res = vaultIndex.validateLinks(content, WIKI_VAULT_ID, { linkCache });
        checkedLinks += res.checkedCount;
        if (!res.ok)
          report.push({ path: f.rel, errors: res.errors });
        if (!vaultIndex.hasIncomingLinks(WIKI_VAULT_ID, f.rel))
          orphans.push(f.rel);
        const issue = frontmatterIssue(content);
        if (issue)
          frontmatterIssues.push({ path: f.rel, ...issue });
      }
      return {
        ok: report.length === 0,
        filesChecked: files.length,
        checkedLinks,
        filesWithErrors: report,
        orphans: orphans.sort(),
        frontmatterIssues: frontmatterIssues.sort((a, b) => a.path.localeCompare(b.path, "ru"))
      };
    }
  };
  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
    }
    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;
    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return null;
    }
    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO
        }
      };
    }
    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }
    if (method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: STRIDE_MCP_TOOLS } };
    }
    if (method === "tools/call") {
      const name = params?.name;
      const handler = typeof name === "string" ? toolHandlers[name] : null;
      if (!handler) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown tool: ${String(name)}` }
        };
      }
      try {
        const data = await handler(params?.arguments ?? {});
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(data) }]
          }
        };
      } catch (err) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: JSON.stringify({ error: err instanceof Error ? err.message : "tool-failed" }) }]
          }
        };
      }
    }
    if (isNotification)
      return null;
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${String(method)}` } };
  }
  return { handleMessage, tools: STRIDE_MCP_TOOLS };
}
