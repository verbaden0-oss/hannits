/** Never propagate provider URLs, request bodies, JWTs or bot tokens into errors/logs. */
export class ServiceError extends Error {
  constructor(code, status = 503, retryAfter = 0) {
    super(code)
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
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

export function pocketbaseApi(baseUrl, fetcher = fetch) {
  const base = new URL(baseUrl)
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Invalid POCKETBASE_URL')
  }
  if (base.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
    throw new Error('Remote POCKETBASE_URL requires HTTPS')
  }
  const origin = base.href.replace(/\/$/, '')
  async function request(path, token, method = 'GET') {
    let response
    try {
      response = await fetcher(`${origin}/api${path}`, {
        method, headers: { Authorization: token }, signal: AbortSignal.timeout(15_000), redirect: 'error',
      })
    } catch { throw new ServiceError('server-unavailable') }
    if ([400, 401, 403].includes(response.status)) throw new ServiceError('auth-required', 401)
    if (!response.ok) throw new ServiceError('server-unavailable')
    try { return await response.json() } catch { throw new ServiceError('server-unavailable') }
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
          filter: `user = ${JSON.stringify(user.id)} && deleted = false`,
        })
        const body = await request(`/collections/stride_records/records?${params}`, user.token)
        if (!Array.isArray(body.items)) throw new ServiceError('server-unavailable')
        for (const row of body.items) {
          if (row.user !== user.id) throw new ServiceError('server-unavailable')
          records.push(row)
        }
        if (body.items.length < 500) return records
        if (page >= 200) throw new ServiceError('record-limit', 503)
      }
    },
  }
}
