export class ObsidianError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ObsidianError";
    this.status = status;
  }
}

function validateBase(baseUrl) {
  const base = new URL(baseUrl);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error("Invalid OBSIDIAN_URL");
  }
  if (base.protocol === "http:" && !["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
    throw new Error("Remote OBSIDIAN_URL requires HTTPS");
  }
  return base.href.replace(/\/$/, "");
}

const vaultIdOf = (name) => name.trim().toLowerCase().replace(/[^a-z0-9\u0430-\u044F\u0451_-]+/gi, "-").replace(/^-+|-+$/g, "");
export function createObsidianClient({ baseUrl, token, fetcher = fetch, timeoutMs = 15000 }) {
  const origin = validateBase(baseUrl);
  if (typeof token !== "string" || token.length < 32)
    throw new Error("Invalid ObsidianWeb service token");
  async function request(method, path, { query, body } = {}) {
    const url = `${origin}/api${path}${query ? `?${new URLSearchParams(query)}` : ""}`;
    const headers = { Authorization: `Bearer ${token}` };
    const init = { method, headers, signal: AbortSignal.timeout(timeoutMs), redirect: "error" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetcher(url, init);
    } catch {
      throw new ObsidianError("ObsidianWeb unavailable", 0);
    }
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      throw new ObsidianError("ObsidianWeb request failed", res.status);
    }
    return res.json().catch(() => null);
  }
  const vaultPath = (vault) => `/vaults/${encodeURIComponent(vault)}`;
  async function vaults() {
    const json = await request("GET", "/vaults");
    if (!Array.isArray(json?.vaults))
      throw new ObsidianError("Invalid vault list", 502);
    return json.vaults;
  }
  return {
    async listVaults() {
      return (await vaults()).map((v) => ({ id: v.id, name: v.name, mirror: v.mirror === true }));
    },
    async ensureVault(name, { mirror, create = true, onEmptyMirror }) {
      const id = vaultIdOf(name);
      const existing = (await vaults()).find((v) => v.id === id);
      if (!existing && !create)
        return null;
      const vault = existing ?? (await request("POST", "/vaults", { body: { name, mirror } }))?.vault;
      if (!id || vault?.id !== id)
        throw new ObsidianError("Unexpected vault id", 502);
      if (mirror && vault.mirror !== true)
        throw new ObsidianError("Not a confirmed mirror", 409);
      if (mirror && (!existing || vault.noteCount === 0))
        onEmptyMirror?.();
      return id;
    },
    async putFile(vault, path, content) {
      await request("PUT", `${vaultPath(vault)}/file`, { body: { path, content } });
    },
    async putGraphConfig(vault, { colorGroups }) {
      await request("PUT", `${vaultPath(vault)}/graph-config`, { body: { colorGroups } });
    },
    async deleteFile(vault, path) {
      try {
        await request("DELETE", `${vaultPath(vault)}/file`, { query: { path } });
      } catch (e) {
        if (!(e instanceof ObsidianError) || e.status !== 404)
          throw e;
      }
    },
    async search(vault, q) {
      const json = await request("GET", `${vaultPath(vault)}/search`, { query: { q } });
      return Array.isArray(json?.results) ? json.results : [];
    },
    async getIndex(vault) {
      const json = await request("GET", `${vaultPath(vault)}/index`);
      const notes = Array.isArray(json?.notes) ? json.notes : [];
      return notes.filter((n) => n && typeof n.path === "string").map((n) => ({
        path: n.path,
        title: typeof n.title === "string" ? n.title : n.path,
        ext: typeof n.ext === "string" ? n.ext : "",
        mtime: typeof n.mtime === "number" && Number.isFinite(n.mtime) ? n.mtime : 0,
        tags: Array.isArray(n.tags) ? n.tags.filter((t) => typeof t === "string") : []
      }));
    },
    async readFile(vault, path) {
      try {
        const json = await request("GET", `${vaultPath(vault)}/file`, { query: { path } });
        if (!json || typeof json.content !== "string") {
          throw new ObsidianError("Invalid file payload", 502);
        }
        return {
          path: typeof json.path === "string" ? json.path : path,
          content: json.content,
          mtime: typeof json.mtime === "number" && Number.isFinite(json.mtime) ? json.mtime : 0
        };
      } catch (e) {
        if (e instanceof ObsidianError && e.status === 404)
          return null;
        throw e;
      }
    }
  };
}
