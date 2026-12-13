import { createHash } from 'node:crypto'

/** Never propagate provider URLs, request bodies, JWTs or bot tokens into errors/logs. */
export class ServiceError extends Error {
  constructor(code, status = 503, retryAfter = 0) {
    super(code)
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
}

/** Deterministic 15-char PocketBase ID matching src/db/sync/api.ts:remoteId. */
export function remoteRecordId(userId, tbl, rid) {
  return createHash('sha256').update(`${userId}|${tbl}|${rid}`).digest('hex').slice(0, 15)
}

export function telegramApi(token, fetcher = fetch) {
  return async (method, body) => {
    let response
    try {
      response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(30_000), redirect: 'error',
      })
    } catch { throw new ServiceError('delivery-uncertain', 502) }
    let data
    try { data = await response.json() } catch { throw new ServiceError('delivery-uncertain', 502) }
    if (!response.ok || data.ok !== true) {
      const status = Number(data.error_code) || response.status
      if (status === 403) throw new ServiceError('bot-blocked', 409)
      if (status === 429) throw new ServiceError('rate-limited', 429, Math.max(1, Number(data.parameters?.retry_after) || 60))
      if (status === 401) throw new ServiceError('bot-unavailable', 503)
      throw new ServiceError(status >= 500 ? 'delivery-uncertain' : 'telegram-error', 502)
    }
    return data.result
  }
}
const WORK_TABLES = new Set(["habits", "tasks", "checkins", "goals", "skills", "sessions", "cards", "profile"]);
const WORK_FILTER = [...WORK_TABLES].map((table) => `tbl = "${table}"`).join(" || ");

export function pocketbaseApi(baseUrl, fetcher = fetch) {
  const base = new URL(baseUrl)
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Invalid POCKETBASE_URL')
  }
  if (base.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
    throw new Error('Remote POCKETBASE_URL requires HTTPS')
  }
  const origin = base.href.replace(/\/$/, '')
  async function rawRequest(path, token, method = 'GET', body = undefined) {
    const headers = { Authorization: token }
    const init = { method, headers, signal: AbortSignal.timeout(15_000), redirect: 'error' }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    let response
    try {
      response = await fetcher(`${origin}/api${path}`, init)
    } catch { throw new ServiceError('server-unavailable') }
    let parsed = null
    try { parsed = await response.json() } catch { parsed = null }
    return { status: response.status, ok: response.ok, body: parsed }
  }
  async function request(path, token, method = 'GET') {
    const res = await rawRequest(path, token, method)
    if ([400, 401, 403].includes(res.status)) throw new ServiceError('auth-required', 401)
    if (!res.ok || res.body === null) throw new ServiceError('server-unavailable')
    return res.body
  }
  return {
    async authenticate(token) {
      if (typeof token !== 'string' || token.length < 10 || token.length > 8192) throw new ServiceError('auth-required', 401)
      const result = await request('/collections/users/auth-refresh', token, 'POST')
      if (!result.record?.id || typeof result.token !== 'string') throw new ServiceError('auth-required', 401)
      return { id: result.record.id, token: result.token }
    },
    async records(user) {
      const records = []
      for (let page = 1; ; page++) {
        const params = new URLSearchParams({
          page: String(page), perPage: '500', sort: 'id', skipTotal: '1',
          filter: `user = ${JSON.stringify(user.id)} && deleted = false && (${WORK_FILTER})`,
        })
        const body = await request(`/collections/stride_records/records?${params}`, user.token)
        if (!Array.isArray(body.items)) throw new ServiceError('server-unavailable')
        for (const row of body.items) {
          if (row?.user !== user.id || row.deleted !== false || !WORK_TABLES.has(row.tbl)) throw new ServiceError('server-unavailable')
          records.push(row)
        }
        if (body.items.length < 500) return records
        if (page >= 200) throw new ServiceError('record-limit', 503)
      }
    },
    async putRecord(user, { tbl, rid, data, deleted = false, clientUpdatedAt }) {
      const id = remoteRecordId(user.id, tbl, rid)
      const patch = { data, deleted, clientUpdatedAt }
      const upd = await rawRequest(`/collections/stride_records/records/${id}`, user.token, 'PATCH', patch)
      if (upd.status === 200) return { ok: true, id, clientUpdatedAt }
      if (upd.status === 401 || upd.status === 403) throw new ServiceError('auth-required', 401)
      if (upd.status !== 404) throw new ServiceError('server-unavailable')

      const create = await rawRequest('/collections/stride_records/records', user.token, 'POST', {
        id, user: user.id, tbl, rid, data, deleted, clientUpdatedAt,
      })
      if (create.status === 200) return { ok: true, id, clientUpdatedAt }
      if (create.status === 401 || create.status === 403) throw new ServiceError('auth-required', 401)
      if (create.status === 400) {
        // Record already exists (e.g. soft-deleted or newer clock on server): read server LWW timestamp and retry PATCH once.
        const existing = await rawRequest(`/collections/stride_records/records/${id}`, user.token, 'GET')
        if (existing.status === 401 || existing.status === 403)
          throw new ServiceError("auth-required", 401);
        const row = existing.body;
        if (existing.status !== 200 || row?.id !== id || row.user !== user.id || row.tbl !== tbl || row.rid !== rid) {
          throw new ServiceError("server-unavailable");
        }
        const fresh = row.data;
        if (tbl !== "checkins" || deleted !== false || row.deleted !== false || fresh?.id !== rid || data?.id !== rid || typeof data.habitId !== "string" || !data.habitId || data.habitId !== fresh.habitId || typeof data.date !== "string" || !data.date || data.date !== fresh.date || !["done", "mini", "miss"].includes(data.status) || data.status === "done" && data.count !== undefined && data.count !== fresh.count || !Number.isSafeInteger(row.clientUpdatedAt) || row.clientUpdatedAt < 0 || !Number.isSafeInteger(clientUpdatedAt)) {
          throw new ServiceError("stale", 409);
        }
        if (fresh.status === data.status)
          return { ok: true, id, clientUpdatedAt: row.clientUpdatedAt };
        const nextTs = Math.max(clientUpdatedAt, row.clientUpdatedAt + 1);
        if (!Number.isSafeInteger(nextTs))
          throw new ServiceError("stale", 409);
        const retry = await rawRequest(`/collections/stride_records/records/${id}`, user.token, "PATCH", {
          data: { ...fresh, status: data.status, updatedAt: nextTs },
          deleted: false,
          clientUpdatedAt: nextTs
        });
        if (retry.status === 200)
          return { ok: true, id, clientUpdatedAt: nextTs };
        if (retry.status === 401 || retry.status === 403)
          throw new ServiceError("auth-required", 401);
        if (retry.status === 404)
          throw new ServiceError("stale", 409);
      }
      throw new ServiceError('server-unavailable')
    },
  }
}
