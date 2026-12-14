const PAGE = 500;
const MAX_PAGES = 200;
const TOKEN_MAX_AGE_MS = 24 * 3600000;
function validateBase(baseUrl) {
  const base = new URL(baseUrl);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error("Invalid POCKETBASE_URL");
  }
  if (base.protocol === "http:" && !["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
    throw new Error("Remote POCKETBASE_URL requires HTTPS");
  }
  return base.href.replace(/\/$/, "");
}

export function createOwnerRecordsReader({ pocketbaseUrl, email, password, ownerId, fetcher = fetch, now = () => Date.now() }) {
  const origin = validateBase(pocketbaseUrl);
  if (typeof ownerId !== "string" || !/^[a-z0-9]+$/i.test(ownerId))
    throw new Error("Invalid owner id");
  let token = null, serviceId = null, tokenAt = 0;
  async function login() {
    const res = await fetcher(`${origin}/api/collections/users/auth-with-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identity: email, password }),
      signal: AbortSignal.timeout(15000),
      redirect: "error"
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || typeof body?.token !== "string")
      throw new Error(`PocketBase login failed (${res.status})`);
    token = body.token;
    tokenAt = now();
    serviceId = typeof body.record?.id === "string" && body.record.id ? body.record.id : null;
  }
  async function list(params, collection = "stride_records") {
    for (let attempt = 0;attempt < 2; attempt++) {
      if (!token || now() - tokenAt >= TOKEN_MAX_AGE_MS)
        await login();
      const res = await fetcher(`${origin}/api/collections/${collection}/records?${new URLSearchParams(params)}`, {
        headers: { Authorization: token },
        signal: AbortSignal.timeout(15000),
        redirect: "error"
      });
      if (res.status === 401 || res.status === 403) {
        token = null;
        continue;
      }
      const body = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(body?.items))
        throw new Error(`PocketBase list failed (${res.status})`);
      if (collection === "stride_records" && body.items.some((r) => r?.user !== ownerId)) {
        throw new Error("PocketBase returned a record of another user");
      }
      return body.items;
    }
    throw new Error("PocketBase auth rejected");
  }
  const toRecord = (r) => ({
    tbl: r.tbl,
    rid: r.rid,
    data: r.data,
    deleted: r.deleted === true,
    clientUpdatedAt: Number(r.clientUpdatedAt) || 0,
    updated: r.updated
  });
  return {
    async all({ tables, since } = {}) {
      const scope = [`user = "${ownerId}"`];
      if (!since) scope.push("deleted = false");
      else scope.push(`updated >= ${JSON.stringify(since)}`);
      if (tables?.length) scope.push(`(${tables.map(t => `tbl = ${JSON.stringify(t)}`).join(" || ")})`);
      let after = "";
      const out = [];
      for (let page = 1;page <= MAX_PAGES; page++) {
        const filter = scope.join(" && ") + (after ? ` && id > ${JSON.stringify(after)}` : "");
        const items = await list({ page: "1", perPage: String(PAGE), sort: "id", skipTotal: "1", filter });
        for (const item of items) {
          if (!item.id || item.id <= after) throw new Error("Invalid owner record order");
          after = item.id;
        }
        out.push(...items.map(toRecord));
        if (items.length < PAGE)
          return out;
      }
      throw new Error("Too many records");
    },
    async ownerStatus() {
      try {
        const items = await list({ page: "1", perPage: "2" }, "stride_bridge_owner_status");
        const row = items[0];
        if (items.length !== 1 || !serviceId || row?.id !== serviceId || row.owner_id !== ownerId || row.collectionId !== "stridebrstatus1" || row.collectionName !== "stride_bridge_owner_status")
          return "unknown";
        if (row.owner_present === true)
          return "present";
        if (row.owner_present === false)
          return "absent";
      } catch {}
      return "unknown";
    },
    async changedSince(cursor) {
      const since = typeof cursor === "string" && cursor ? ` && updated > ${JSON.stringify(cursor)}` : "";
      const items = await list({ page: "1", perPage: "1", sort: "-updated", skipTotal: "1", filter: `user = "${ownerId}"${since}` });
      if (items.length === 0)
        return { changed: false, cursor };
      return { changed: true, cursor: items[0].updated };
    }
  };
}
