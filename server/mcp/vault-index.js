import { createHash } from "crypto";
import { basename, join } from "path";
import { readdirSync, statSync, existsSync, readFileSync, openSync, readSync, closeSync } from "fs";
import { isPrivateVaultPath, WIKI_VAULT_ID } from "../shared/vault-guard.js";

const SCHEMA_VERSION = 2;
const MAX_CHUNK_CHARS = 1800;
const OVERLAP_CHARS = 220;
const MAX_FILE_BYTES = 512 * 1024;
function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function normKey(value) {
  return String(value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

const foldYo = (text) => text.replace(/\u0451/g, "е").replace(/\u0401/g, "Е");
function stemOf(relPath) {
  const base = basename(relPath);
  return base.toLowerCase().endsWith(".md") ? base.slice(0, -3) : base;
}

function stripCodeBlocks(markdown) {
  return String(markdown ?? "").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]+`/g, "");
}

function parseFrontmatter(markdown) {
  const text = String(markdown ?? "");
  if (!text.startsWith(`---
`) && !text.startsWith(`---\r
`)) {
    return { body: text, summary: "", aliases: [] };
  }
  const end = text.indexOf(`
---`, 3);
  if (end === -1)
    return { body: text, summary: "", aliases: [] };
  const rawYaml = text.slice(4, end);
  const body = text.slice(end + 4).replace(/^\r?\n/, "");
  let summary = "";
  const aliases = [];
  let inAliases = false;
  for (const rawLine of rawYaml.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#"))
      continue;
    if (inAliases && line.startsWith("- ")) {
      const item = line.slice(2).trim().replace(/^["']|["']$/g, "");
      if (item)
        aliases.push(item);
      continue;
    }
    inAliases = false;
    const colon = line.indexOf(":");
    if (colon === -1)
      continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === "summary") {
      summary = val.replace(/^["']|["']$/g, "").slice(0, 240);
    } else if (key === "aliases" || key === "alias") {
      if (!val) {
        inAliases = true;
      } else if (val.startsWith("[") && val.endsWith("]")) {
        for (const part of val.slice(1, -1).split(",")) {
          const item = part.trim().replace(/^["']|["']$/g, "");
          if (item)
            aliases.push(item);
        }
      } else {
        const item = val.replace(/^["']|["']$/g, "");
        if (item)
          aliases.push(item);
      }
    }
  }
  return { body, summary, aliases };
}

function extractWikilinks(markdown) {
  const cleaned = stripCodeBlocks(markdown);
  const out = [];
  const re = /(!)?\[\[([^\]]+)\]\]/g;
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    if (match[1] === "!")
      continue;
    const inner = match[2].trim();
    if (!inner)
      continue;
    const pipe = inner.indexOf("|");
    const targetPart = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
    if (!targetPart)
      continue;
    const hash = targetPart.indexOf("#");
    const target = (hash === -1 ? targetPart : targetPart.slice(0, hash)).trim();
    const heading = hash === -1 ? "" : targetPart.slice(hash + 1).trim();
    out.push({
      target,
      heading,
      raw: match[0],
      isSelfHeading: target === "" && heading !== ""
    });
  }
  return out;
}

function chunkMarkdownCyrillic(body, { maxChars = MAX_CHUNK_CHARS, overlap = OVERLAP_CHARS } = {}) {
  const lines = String(body ?? "").split(/\r?\n/);
  const sections = [];
  const headings = [];
  let currentHeading = "";
  let currentLines = [];
  const flush = () => {
    const text = currentLines.join(`
`).trim();
    if (text || currentHeading) {
      sections.push({ heading: currentHeading, text });
    }
    currentLines = [];
  };
  for (const line of lines) {
    const hMatch = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (hMatch) {
      flush();
      currentHeading = hMatch[2].trim();
      if (currentHeading)
        headings.push(currentHeading);
    } else {
      currentLines.push(line);
    }
  }
  flush();
  const chunks = [];
  for (const sec of sections) {
    const clean = sec.text.replace(/\s+/g, " ").trim();
    if (!clean && !sec.heading)
      continue;
    if (clean.length <= maxChars) {
      chunks.push({ heading: sec.heading, body: clean || sec.heading });
      continue;
    }
    let start = 0;
    while (start < clean.length) {
      let end = Math.min(clean.length, start + maxChars);
      if (end < clean.length) {
        const lastSpace = clean.lastIndexOf(" ", end);
        if (lastSpace > start + Math.floor(maxChars * 0.6))
          end = lastSpace;
      }
      const slice = clean.slice(start, end).trim();
      if (slice)
        chunks.push({ heading: sec.heading, body: slice });
      if (end >= clean.length)
        break;
      start = Math.max(start + 1, end - overlap);
    }
  }
  return { headings, chunks };
}

function walkVaultMarkdownFiles(vaultRoot, prefix = "", out = []) {
  let entries = [];
  try {
    entries = readdirSync(vaultRoot, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (isPrivateVaultPath(rel))
      continue;
    const abs = join(vaultRoot, entry.name);
    if (entry.isDirectory()) {
      walkVaultMarkdownFiles(abs, rel, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      try {
        const st = statSync(abs);
        out.push({ relPath: rel, absPath: abs, mtime: Math.trunc(st.mtimeMs), size: st.size });
      } catch {}
    }
  }
  return out;
}

function readIndexText(file) {
  if (file.size <= MAX_FILE_BYTES) return readFileSync(file.absPath, "utf8");
  const fd = openSync(file.absPath, "r");
  try {
    const bytes = Buffer.alloc(MAX_FILE_BYTES);
    const length = readSync(fd, bytes, 0, bytes.length, 0);
    return new TextDecoder().decode(bytes.subarray(0, length), { stream: true });
  } finally {
    closeSync(fd);
  }
}

function stemToken(token) {
  if (token.length >= 6 && /[\u0430-\u044F\u0451]/i.test(token)) {
    const trimmed = token.replace(/(?:\u0438\u044F\u043C\u0438|\u044F\u043C\u0438|\u0430\u043C\u0438|\u043E\u0433\u043E|\u0435\u0433\u043E|\u043E\u043C\u0443|\u0435\u043C\u0443|\u044B\u043C\u0438|\u0438\u043C\u0438|\u043E\u0441\u0442\u044C|\u0435\u043D\u0438\u0435|\u0430\u043D\u0438\u0435|\u0438\u044F\u0445|\u044F\u0445|\u0430\u0445|\u043E\u0432|\u0435\u0432|\u043E\u0439|\u0435\u0439|\u0438\u0439|\u044B\u0439|\u0430\u044F|\u044F\u044F|\u043E\u0435|\u0435\u0435|\u044B\u0435|\u0438\u0435|\u043E\u043C|\u0435\u043C|\u0430\u043C|\u044F\u043C|\u0443\u044E|\u044E\u044E|\u0438\u044E|\u044C\u044F|\u044C\u0435|\u0438\u044F|\u0438\u0438|\u043E\u0432|\u0435\u0439|\u044B|\u0438|\u0430|\u044F|\u0443|\u044E|\u0435|\u043E)$/u, "");
    if (trimmed.length >= 4)
      return trimmed;
  }
  if (token.length >= 5 && /[\u0430-\u044F\u0451]/i.test(token)) {
    const trimmed = token.replace(/(?:\u043E\u0432|\u0435\u0432|\u043E\u0439|\u0435\u0439|\u0438\u0439|\u044B\u0439|\u0430\u044F|\u043E\u0435|\u0435\u0435|\u044B\u0435|\u0438\u0435|\u044B|\u0438|\u0430|\u044F|\u0443|\u044E|\u0435|\u043E)$/u, "");
    if (trimmed.length >= 3)
      return trimmed;
  }
  return token;
}

function buildFtsQuery(rawQuery) {
  const tokens = foldYo(String(rawQuery ?? "").toLowerCase()).match(/[\p{L}\p{N}_-]{2,}/gu) ?? [];
  const unique = [...new Set(tokens.map(stemToken))].slice(0, 8);
  if (unique.length === 0)
    return "";
  return unique.map((t) => `"${t.replace(/"/g, "")}"*`).join(" OR ");
}

export function openVaultIndex(db) {
  if (Number(db.query("PRAGMA user_version").get()?.user_version ?? 0) !== SCHEMA_VERSION) {
    db.exec("DROP TABLE IF EXISTS docs; DROP TABLE IF EXISTS chunks_fts; DROP TABLE IF EXISTS edges;");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS docs (
      vault TEXT NOT NULL,
      path TEXT NOT NULL,
      stem TEXT NOT NULL,
      stem_norm TEXT NOT NULL,
      path_norm TEXT NOT NULL,
      title TEXT NOT NULL,
      mtime INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      headings_json TEXT NOT NULL DEFAULT '[]',
      aliases_json TEXT NOT NULL DEFAULT '[]',
      summary TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (vault, path)
    );
    CREATE INDEX IF NOT EXISTS idx_docs_stem_norm ON docs(stem_norm);
    CREATE INDEX IF NOT EXISTS idx_docs_path_norm ON docs(path_norm);
    CREATE INDEX IF NOT EXISTS idx_docs_vault ON docs(vault);

    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      vault UNINDEXED,
      path UNINDEXED,
      heading,
      body,
      raw_heading UNINDEXED,
      tokenize='unicode61'
    );

    CREATE TABLE IF NOT EXISTS edges (
      from_vault TEXT NOT NULL,
      from_path TEXT NOT NULL,
      to_target TEXT NOT NULL,
      to_target_norm TEXT NOT NULL,
      to_heading TEXT NOT NULL DEFAULT '',
      raw_link TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_edges_from ON edges(from_vault, from_path);
    CREATE INDEX IF NOT EXISTS idx_edges_to ON edges(to_target_norm);
    PRAGMA user_version = ${SCHEMA_VERSION};
  `);
  const indexSingleFile = (vault, relPath, content, mtime) => {
    const digest = sha256(content);
    const { body, summary, aliases } = parseFrontmatter(content);
    const { headings, chunks } = chunkMarkdownCyrillic(body);
    const links = extractWikilinks(content);
    const stem = stemOf(relPath);
    const pathNoExt = relPath.toLowerCase().endsWith(".md") ? relPath.slice(0, -3) : relPath;
    const title = headings[0] || stem;
    db.query("DELETE FROM chunks_fts WHERE vault = ? AND path = ?").run(vault, relPath);
    db.query("DELETE FROM edges WHERE from_vault = ? AND from_path = ?").run(vault, relPath);
    db.query(`
      INSERT INTO docs(vault, path, stem, stem_norm, path_norm, title, mtime, sha256, headings_json, aliases_json, summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(vault, path) DO UPDATE SET
        stem = excluded.stem,
        stem_norm = excluded.stem_norm,
        path_norm = excluded.path_norm,
        title = excluded.title,
        mtime = excluded.mtime,
        sha256 = excluded.sha256,
        headings_json = excluded.headings_json,
        aliases_json = excluded.aliases_json,
        summary = excluded.summary
    `).run(vault, relPath, stem, normKey(stem), normKey(pathNoExt), title, mtime, digest, JSON.stringify(headings), JSON.stringify(aliases), summary);
    const insChunk = db.query("INSERT INTO chunks_fts(vault, path, heading, body, raw_heading) VALUES (?, ?, ?, ?, ?)");
    const addChunk = (heading, text) => insChunk.run(vault, relPath, foldYo(heading), foldYo(text), heading);
    if (summary) {
      addChunk(title, summary);
    }
    for (const ch of chunks) {
      addChunk(ch.heading, ch.body);
    }
    const insEdge = db.query("INSERT INTO edges(from_vault, from_path, to_target, to_target_norm, to_heading, raw_link) VALUES (?, ?, ?, ?, ?, ?)");
    for (const link of links) {
      if (link.isSelfHeading)
        continue;
      const targetClean = link.target.replace(/\.md$/i, "");
      insEdge.run(vault, relPath, targetClean, normKey(targetClean), link.heading, link.raw);
    }
  };
  return {
    syncFromDisk(vaultsDir, allowedVaults = null) {
      if (!vaultsDir || !existsSync(vaultsDir))
        return { indexed: 0, deleted: 0, skipped: 0 };
      let vaults;
      if (Array.isArray(allowedVaults) && allowedVaults.length > 0) {
        vaults = allowedVaults;
      } else {
        vaults = readdirSync(vaultsDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name);
      }
      const existingRows = db.query("SELECT vault, path, mtime, sha256 FROM docs").all();
      const existing = new Map(existingRows.map((r) => [`${r.vault}\x00${r.path}`, r]));
      const seen = new Set;
      let indexed = 0;
      let skipped = 0;
      let deleted = 0;
      const toWrite = [];
      for (const vault of vaults) {
        const vaultDir = join(vaultsDir, vault);
        if (!existsSync(vaultDir))
          continue;
        const files = walkVaultMarkdownFiles(vaultDir);
        for (const f of files) {
          const key = `${vault}\x00${f.relPath}`;
          seen.add(key);
          const prev = existing.get(key);
          if (prev && Number(prev.mtime) === f.mtime) {
            skipped += 1;
            continue;
          }
          let content = "";
          try {
            content = readIndexText(f);
          } catch {
            continue;
          }
          const digest = sha256(content);
          if (prev && prev.sha256 === digest) {
            db.query("UPDATE docs SET mtime = ? WHERE vault = ? AND path = ?").run(f.mtime, vault, f.relPath);
            skipped += 1;
            continue;
          }
          toWrite.push({ vault, relPath: f.relPath, content, mtime: f.mtime });
        }
      }
      const toDelete = [];
      const allowedSet = new Set(vaults);
      for (const row of existingRows) {
        if (allowedSet.has(row.vault) && !seen.has(`${row.vault}\x00${row.path}`)) {
          toDelete.push(row);
        }
      }
      if (toWrite.length > 0 || toDelete.length > 0) {
        db.transaction(() => {
          for (const row of toDelete) {
            db.query("DELETE FROM docs WHERE vault = ? AND path = ?").run(row.vault, row.path);
            db.query("DELETE FROM chunks_fts WHERE vault = ? AND path = ?").run(row.vault, row.path);
            db.query("DELETE FROM edges WHERE from_vault = ? AND from_path = ?").run(row.vault, row.path);
            deleted += 1;
          }
          for (const item of toWrite) {
            indexSingleFile(item.vault, item.relPath, item.content, item.mtime);
            indexed += 1;
          }
        }).immediate();
      }
      return { indexed, deleted, skipped };
    },
    upsertDocument(vault, relPath, content, mtime = Date.now()) {
      if (isPrivateVaultPath(relPath))
        return false;
      // Match the disk reader, including a possible incomplete UTF-8 character.
      if (Buffer.byteLength(content) > MAX_FILE_BYTES) {
        const bytes = Buffer.alloc(MAX_FILE_BYTES);
        const length = bytes.write(content);
        content = new TextDecoder().decode(bytes.subarray(0, length));
      }
      db.transaction(() => {
        indexSingleFile(vault, relPath, content, Math.trunc(mtime));
      }).immediate();
      return true;
    },
    getNeighbors(vault, relPath, hops = 1) {
      const maxHops = Math.max(1, Math.min(2, Number(hops) || 1));
      const doc = db.query("SELECT vault, path, stem, stem_norm, path_norm FROM docs WHERE vault = ? AND path = ?").get(vault, relPath);
      if (!doc)
        return { outgoing: [], incoming: [], related: [] };
      const outgoingQuery = db.query(`SELECT e.to_heading, d.vault, d.path, d.stem_norm, d.path_norm, d.title
        FROM edges e JOIN docs d ON d.rowid = COALESCE(
          (SELECT rowid FROM docs WHERE vault = e.from_vault
            AND (stem_norm = e.to_target_norm OR path_norm = e.to_target_norm) LIMIT 1),
          (SELECT rowid FROM docs WHERE stem_norm = e.to_target_norm OR path_norm = e.to_target_norm LIMIT 1)
        ) WHERE e.from_vault = ? AND e.from_path = ?`);
      const visited = new Set([`${doc.vault}\x00${doc.path}`]);
      let frontier = [doc];
      const outgoing = [];
      const incoming = [];
      const related = [];
      for (let depth = 1;depth <= maxHops; depth += 1) {
        const nextFrontier = [];
        for (const node of frontier) {
          for (const target of outgoingQuery.all(node.vault, node.path)) {
            const k = `${target.vault}\x00${target.path}`;
            if (depth === 1)
              outgoing.push({ vault: target.vault, path: target.path, title: target.title, heading: target.to_heading || null });
            if (!visited.has(k)) {
              visited.add(k);
              related.push({ vault: target.vault, path: target.path, title: target.title, depth, via: "outgoing" });
              nextFrontier.push(target);
            }
          }
          const inRows = db.query(`SELECT d.vault, d.path, d.stem, d.stem_norm, d.path_norm, d.title
            FROM edges e JOIN docs d ON d.vault = e.from_vault AND d.path = e.from_path
            WHERE e.to_target_norm = ? OR e.to_target_norm = ?`).all(node.stem_norm, node.path_norm);
          for (const src of inRows) {
            const k = `${src.vault}\x00${src.path}`;
            if (depth === 1)
              incoming.push({ vault: src.vault, path: src.path, title: src.title });
            if (!visited.has(k)) {
              visited.add(k);
              related.push({ vault: src.vault, path: src.path, title: src.title, depth, via: "incoming" });
              nextFrontier.push(src);
            }
          }
        }
        frontier = nextFrontier;
      }
      return { outgoing: outgoing.slice(0, 12), incoming: incoming.slice(0, 12), related: related.slice(0, 15) };
    },
    searchHybridGraph(query, { vault = null, limit = 8, hops = 1 } = {}) {
      const ftsQuery = buildFtsQuery(query);
      if (!ftsQuery)
        return [];
      const cap = Math.max(1, Math.min(20, Number(limit) || 8));
      const sql = vault ? `SELECT vault, path, raw_heading AS heading, snippet(chunks_fts, 3, '', '', '…', 32) AS snippet, bm25(chunks_fts, 0.0, 0.0, 2.0, 1.0) AS rank
           FROM chunks_fts WHERE chunks_fts MATCH ? AND vault = ? ORDER BY rank LIMIT ?` : `SELECT vault, path, raw_heading AS heading, snippet(chunks_fts, 3, '', '', '…', 32) AS snippet, bm25(chunks_fts, 0.0, 0.0, 2.0, 1.0) AS rank
           FROM chunks_fts WHERE chunks_fts MATCH ? ORDER BY rank LIMIT ?`;
      let rows = [];
      try {
        rows = vault ? db.query(sql).all(ftsQuery, vault, cap * 3) : db.query(sql).all(ftsQuery, cap * 3);
      } catch {
        return [];
      }
      const byFile = new Map;
      for (const r of rows) {
        if (isPrivateVaultPath(r.path))
          continue;
        const key = `${r.vault}\x00${r.path}`;
        const wikiBoost = r.vault === WIKI_VAULT_ID && r.path.startsWith("20_Wiki/") ? -0.35 : 0;
        const score = Number(r.rank) + wikiBoost;
        const prev = byFile.get(key);
        if (!prev || score < prev.score) {
          const stem = stemOf(r.path);
          const citation = r.heading ? `[[${stem}#${r.heading}]]` : `[[${stem}]]`;
          byFile.set(key, {
            vault: r.vault,
            path: r.path,
            heading: r.heading || null,
            citation,
            snippet: String(r.snippet ?? "").replace(/\s+/g, " ").trim().slice(0, 320),
            score
          });
        }
      }
      const ranked = [...byFile.values()].sort((a, b) => a.score - b.score).slice(0, cap);
      return ranked.map((item, idx) => ({
        vault: item.vault,
        path: item.path,
        heading: item.heading,
        citation: item.citation,
        snippet: item.snippet,
        neighbors: idx < 3 && hops > 0 ? this.getNeighbors(item.vault, item.path, hops).related.slice(0, 4).map((n) => ({
          vault: n.vault,
          path: n.path,
          title: n.title
        })) : []
      }));
    },
    validateLinks(markdown, preferredVault = WIKI_VAULT_ID, { selfPath = null, linkCache = null } = {}) {
      const links = extractWikilinks(markdown);
      const catalog = selfPath ? buildCatalog() : linkCache?.get(preferredVault) ?? buildCatalog();
      if (!selfPath) linkCache?.set(preferredVault, catalog);
      const { byStem, byPath, aliasMap } = catalog;
      function buildCatalog() {
        const allDocs = db.query("SELECT vault, path, stem, stem_norm, path_norm, headings_json, aliases_json FROM docs").all();
        const byStem = new Map;
        const byPath = new Map;
        const aliasMap = new Map;
        for (const d of allDocs) {
          const parsedHeadings = (() => {
            try {
              return JSON.parse(d.headings_json || "[]");
            } catch {
              return [];
            }
          })();
          const parsedAliases = (() => {
            try {
              return JSON.parse(d.aliases_json || "[]");
            } catch {
              return [];
            }
          })();
          const entry = {
            vault: d.vault,
            path: d.path,
            stem: d.stem,
            headingsNorm: new Set(parsedHeadings.map(normKey))
          };
          if (!byStem.has(d.stem_norm) || d.vault === preferredVault)
            byStem.set(d.stem_norm, entry);
          if (!byPath.has(d.path_norm) || d.vault === preferredVault)
            byPath.set(d.path_norm, entry);
          for (const al of parsedAliases) {
            const alNorm = normKey(al);
            if (alNorm && (!aliasMap.has(alNorm) || d.vault === preferredVault))
              aliasMap.set(alNorm, entry);
          }
        }
        return { byStem, byPath, aliasMap };
      }
      const { body } = parseFrontmatter(markdown);
      const selfHeadings = new Set(chunkMarkdownCyrillic(body).headings.map(normKey));
      if (selfPath) {
        const self = { vault: preferredVault, path: selfPath, stem: stemOf(selfPath), headingsNorm: selfHeadings };
        byStem.set(normKey(self.stem), self);
        byPath.set(normKey(selfPath.replace(/\.md$/i, "")), self);
      }
      const errors = [];
      for (const link of links) {
        if (link.isSelfHeading) {
          if (!selfHeadings.has(normKey(link.heading))) {
            errors.push({ link: link.raw, reason: "missing-self-heading", detail: `Заголовок \xAB${link.heading}\xBB не найден в текущем документе` });
          }
          continue;
        }
        const targetNorm = normKey(link.target.replace(/\.md$/i, ""));
        const doc = byPath.get(targetNorm) ?? byStem.get(targetNorm);
        if (!doc) {
          const aliased = aliasMap.get(targetNorm);
          if (aliased) {
            errors.push({
              link: link.raw,
              reason: "bare-alias",
              detail: `Голый алиас запрещён в Obsidian — используй [[${aliased.stem}|${link.target}]]`
            });
          } else {
            errors.push({
              link: link.raw,
              reason: "missing-target",
              detail: `Файл \xAB${link.target}\xBB не найден в индексе хранилищ`
            });
          }
          continue;
        }
        if (link.heading && !doc.headingsNorm.has(normKey(link.heading))) {
          errors.push({
            link: link.raw,
            reason: "missing-heading",
            detail: `Заголовок \xAB${link.heading}\xBB не найден в файле ${doc.path}`
          });
        }
      }
      return { ok: errors.length === 0, checkedCount: links.length, errors };
    },
    hasIncomingLinks(vault, relPath) {
      return this.getNeighbors(vault, relPath, 1).incoming.some((n) => n.vault !== vault || n.path !== relPath);
    },
    stats() {
      const docsCount = Number(db.query("SELECT COUNT(*) AS n FROM docs").get()?.n ?? 0);
      const edgesCount = Number(db.query("SELECT COUNT(*) AS n FROM edges").get()?.n ?? 0);
      return { docsCount, edgesCount };
    }
  };
}
