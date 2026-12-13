import { scrub } from "./scrub.js";
import { isCoachContextPath, WIKI_VAULT_ID, isCompiledWikiPath } from "../shared/vault-guard.js";
import { terms, relevance } from "./chat-context.js";

const MAX_TERMS = 5;
const MAX_RESULTS = 8;
const MAX_SNIPPETS = 3;
const MAX_LISTED = 80;
const SNIPPET_CHARS = 280;
const PAGE_CHARS = 6000;
const MAP_CHARS = 6000;
const WIKI_BOOST = 6;
const tool = (name, description, properties, required) => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required } }
});

const KNOWLEDGE_TOOLS = [
  tool("knowledge_search", "Поиск по базе знаний и заметкам человека. Возвращает страницы с фрагментами, проверенные страницы вики — первыми.", {
    query: { type: "string", description: "1–5 ключевых слов по-русски" }
  }, ["query"]),
  tool("knowledge_read", "Прочитать страницу целиком. Длинная страница отдаётся частями: повтори вызов с offset = nextOffset.", {
    vault: { type: "string", description: "vault из результата поиска" },
    path: { type: "string", description: "path из результата поиска" },
    offset: { type: "integer", minimum: 0 }
  }, ["vault", "path"]),
  tool("knowledge_list", "Названия заметок человека, свежие первыми. Нужен, когда поиск по словам ничего не дал или спрашивают о последних записях.", {}, [])
];

export function stripFrontmatter(markdown) {
  const text = typeof markdown === "string" ? markdown.trim() : "";
  const end = text.startsWith("---") ? text.indexOf(`
---`, 3) : -1;
  return end === -1 ? text : text.slice(end + 4).trim();
}

const stem = (word) => word.length >= 6 ? word.slice(0, Math.max(5, word.length - 3)) : word;
export function createKnowledge({ obsidian, listVaults, active }) {
  const used = new Map;
  let vaultsPromise = null;
  const vaults = () => vaultsPromise ??= Promise.resolve(listVaults());
  async function search({ query }) {
    if (typeof query !== "string")
      return { error: "invalid-arguments" };
    const queryTerms = new Set([...terms(query)].slice(0, MAX_TERMS));
    if (!queryTerms.size)
      return { results: [] };
    const ids = await vaults();
    const found = new Map;
    let failures = 0;
    const jobs = ids.flatMap((vault) => [...queryTerms].map((term) => ({ vault, term })));
    await Promise.all(jobs.map(async ({ vault, term }) => {
      let files;
      try {
        files = await obsidian.search(vault, stem(term));
      } catch {
        failures += 1;
        return;
      }
      for (const file of files) {
        if (typeof file?.path !== "string" || !isCoachContextPath(vault, file.path))
          continue;
        if (vault === WIKI_VAULT_ID && file.path === "index.md")
          continue;
        const key = `${vault}/${file.path}`;
        const row = found.get(key) ?? { vault, path: file.path, snippets: new Set };
        for (const match of Array.isArray(file.matches) ? file.matches : []) {
          const text = scrub(match?.text ?? "").trim().slice(0, SNIPPET_CHARS);
          if (text)
            row.snippets.add(text);
        }
        found.set(key, row);
      }
    }));
    if (jobs.length && failures === jobs.length)
      return { error: "unavailable" };
    const results = [...found.values()].map((row) => {
      const snippets = [...row.snippets].sort((a, b) => relevance(b, queryTerms) - relevance(a, queryTerms)).slice(0, MAX_SNIPPETS);
      const score = relevance(`${row.path} ${snippets.join(" ")}`, queryTerms) + (isCompiledWikiPath(row.vault, row.path) ? WIKI_BOOST : 0);
      return { score, result: { vault: row.vault, path: row.path, snippets } };
    }).sort((a, b) => b.score - a.score).slice(0, MAX_RESULTS).map((row) => row.result);
    return { results };
  }
  async function read({ vault, path, offset = 0 }) {
    if (typeof vault !== "string" || typeof path !== "string" || !Number.isInteger(offset) || offset < 0)
      return { error: "invalid-arguments" };
    if (!(await vaults()).includes(vault) || !isCoachContextPath(vault, path))
      return { error: "not-allowed" };
    const file = await obsidian.readFile(vault, path);
    if (!file)
      return { error: "not-found" };
    if (!active())
      return { error: "consent-required" };
    const full = scrub(stripFrontmatter(file.content));
    used.set(`${vault}/${path}`, { kind: "note", vault, path });
    const end = offset + PAGE_CHARS;
    return { vault, path, text: full.slice(offset, end), ...end < full.length ? { nextOffset: end } : {} };
  }
  async function list() {
    const indexes = await Promise.allSettled((await vaults()).map(async (vault) => (await obsidian.getIndex(vault)).map((n) => ({ ...n, vault }))));
    if (indexes.length && indexes.every((r) => r.status === "rejected"))
      return { error: "unavailable" };
    const notes = indexes.flatMap((r) => r.value ?? []).filter((n) => n.path.toLowerCase().endsWith(".md") && isCoachContextPath(n.vault, n.path)).filter((n) => n.vault !== WIKI_VAULT_ID || n.path.startsWith("00_Raw/")).sort((a, b) => b.mtime - a.mtime).slice(0, MAX_LISTED).map((n) => ({ vault: n.vault, path: n.path, changed: new Date(n.mtime).toISOString().slice(0, 10) }));
    return { notes };
  }
  const handlers = { knowledge_search: search, knowledge_read: read, knowledge_list: list };
  return {
    tools: KNOWLEDGE_TOOLS,
    async run(name, rawArguments) {
      const result = await (async () => {
        if (!active())
          return { error: "consent-required" };
        if (!Object.hasOwn(handlers, name))
          return { error: "unknown-tool" };
        let args;
        try {
          args = JSON.parse(rawArguments);
        } catch {
          return { error: "invalid-arguments" };
        }
        if (!args || typeof args !== "object")
          return { error: "invalid-arguments" };
        try {
          const value = await handlers[name](args);
          return active() ? value : { error: "consent-required" };
        } catch {
          return { error: "unavailable" };
        }
      })();
      return JSON.stringify(result);
    },
    async map() {
      if (!active())
        return "";
      try {
        if (!(await vaults()).includes(WIKI_VAULT_ID))
          return "";
        const file = await obsidian.readFile(WIKI_VAULT_ID, "index.md");
        return active() ? scrub(stripFrontmatter(file?.content)).slice(0, MAP_CHARS) : "";
      } catch {
        return "";
      }
    },
    sources: () => [...used.values()]
  };
}
