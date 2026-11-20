/**
 * Клиент сервера синхронизации (PocketBase за nginx того же домена, `/api/…`).
 * Только сеть: никаких решений о конфликтах — их принимает merge.ts.
 * Сетевые сбои, 429 и 5xx повторяются с экспоненциальной задержкой и разбросом.
 */

export const RECORDS = 'stride_records'

export interface Session {
  token: string
  userId: string
  email: string
}

/** Запись на сервере — одна строка любой синхронизируемой таблицы. */
export interface RemoteRecord {
  id: string
  tbl: string
  rid: string
  data: unknown
  deleted: boolean
  /** Метка изменения на устройстве-авторе (мс) — для «кто новее». */
  clientUpdatedAt: number
  /** Время записи на сервере — курсор подкачки. */
  updated: string
}

export interface RemotePut {
  id: string
  tbl: string
  rid: string
  data: unknown
  deleted: boolean
  clientUpdatedAt: number
}

/** Почему не получилось: текст для человека подбирает слой состояния. */
export type SyncErrorCode = 'offline' | 'auth' | 'bad-credentials' | 'email-taken' | 'weak-password' | 'server'

export class SyncError extends Error {
  readonly code: SyncErrorCode
  readonly status: number

  constructor(code: SyncErrorCode, status = 0, detail = '') {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'SyncError'
    this.code = code
    this.status = status
  }
}

export interface SyncApi {
  login(email: string, password: string): Promise<Session>
  register(email: string, password: string): Promise<Session>
  refresh(session: Session): Promise<Session>
  /** Записи, изменённые на сервере после курсора (по возрастанию `updated`). */
  pull(session: Session, since: string, page: number, perPage: number): Promise<RemoteRecord[]>
  /** Создать или обновить; false — сервер хранит более новую версию (наша устарела). */
  put(session: Session, record: RemotePut): Promise<boolean>
  /**
   * Пачкой (до BATCH_LIMIT) одним запросом: экономит лимит частоты запросов сервера.
   * Пачка на сервере — одна транзакция: если в ней есть устаревшая запись, вся пачка отклоняется,
   * и тогда записи отправляются по одной (put) — так устаревшая не тянет за собой остальные.
   */
  putMany(session: Session, records: readonly RemotePut[]): Promise<boolean[]>
  /** Удалить аккаунт; записи синхронизации сервер удаляет каскадом. */
  deleteAccount(session: Session): Promise<void>
}

/** Сколько записей в одном пакетном запросе (= batch.maxRequests на сервере). */
export const BATCH_LIMIT = 50

const RETRIES = 4

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

export function createPocketBaseApi(base = '', fetchImpl: typeof fetch = (...args) => fetch(...args)): SyncApi {
  /** Запрос с повторами: сеть, 429 и 5xx — до 4 попыток, задержка 0,4 → 0,8 → 1,6 с ± 30%. */
  async function request(path: string, init: RequestInit, token?: string): Promise<{ status: number; body: unknown }> {
    let lastError: unknown = null
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      if (attempt > 0) await sleep(400 * 2 ** (attempt - 1) * (0.7 + Math.random() * 0.6))
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (token) headers.Authorization = token
        const res = await fetchImpl(`${base}/api${path}`, { ...init, headers, signal: AbortSignal.timeout(15000) })
        const text = await res.text()
        let body: unknown = null
        try {
          body = text ? JSON.parse(text) : null
        } catch {
          body = text
        }
        if (res.status === 429 || res.status >= 500) {
          lastError = new SyncError('server', res.status)
          continue
        }
        return { status: res.status, body }
      } catch (e) {
        lastError = e
      }
    }
    // Сервер или шлюз временно недоступен (502–504) — это «нет связи», а не поломка: повторим позже.
    if (lastError instanceof SyncError && lastError.status >= 502 && lastError.status <= 504) throw new SyncError('offline', lastError.status)
    if (lastError instanceof SyncError) throw lastError
    throw new SyncError('offline', 0, lastError instanceof Error ? lastError.message : '')
  }

  function sessionFrom(body: unknown): Session {
    if (!isRecord(body) || typeof body.token !== 'string' || !isRecord(body.record)) throw new SyncError('server', 200, 'bad auth response')
    const { id, email } = body.record
    if (typeof id !== 'string') throw new SyncError('server', 200, 'bad auth record')
    return { token: body.token, userId: id, email: typeof email === 'string' ? email : '' }
  }

  /** Поле валидации из ответа PocketBase (`data.email.code` и т. п.). */
  function fieldError(body: unknown, field: string): string | null {
    if (!isRecord(body) || !isRecord(body.data)) return null
    const f = body.data[field]
    return isRecord(f) && typeof f.code === 'string' ? f.code : null
  }

  return {
    async login(email, password) {
      const { status, body } = await request('/collections/users/auth-with-password', { method: 'POST', body: JSON.stringify({ identity: email, password }) })
      if (status === 400 || status === 401 || status === 403) throw new SyncError('bad-credentials', status)
      if (status !== 200) throw new SyncError('server', status)
      return sessionFrom(body)
    },

    async register(email, password) {
      const { status, body } = await request('/collections/users/records', { method: 'POST', body: JSON.stringify({ email, password, passwordConfirm: password }) })
      if (status === 400) {
        if (fieldError(body, 'email')) throw new SyncError('email-taken', status)
        if (fieldError(body, 'password')) throw new SyncError('weak-password', status)
        throw new SyncError('server', status)
      }
      if (status !== 200) throw new SyncError('server', status)
      return this.login(email, password)
    },

    async refresh(session) {
      const { status, body } = await request('/collections/users/auth-refresh', { method: 'POST' }, session.token)
      if (status === 401 || status === 403 || status === 404) throw new SyncError('auth', status)
      if (status !== 200) throw new SyncError('server', status)
      return sessionFrom(body)
    },

    async pull(session, since, page, perPage) {
      const filter = since ? `updated > "${since}"` : ''
      const q = new URLSearchParams({ sort: 'updated,id', page: String(page), perPage: String(perPage), skipTotal: '1' })
      if (filter) q.set('filter', filter)
      const { status, body } = await request(`/collections/${RECORDS}/records?${q.toString()}`, { method: 'GET' }, session.token)
      if (status === 401 || status === 403) throw new SyncError('auth', status)
      if (status !== 200 || !isRecord(body) || !Array.isArray(body.items)) throw new SyncError('server', status)
      return body.items.filter(isRecord).map((r) => ({
        id: String(r.id),
        tbl: String(r.tbl),
        rid: String(r.rid),
        data: r.data,
        deleted: r.deleted === true,
        clientUpdatedAt: typeof r.clientUpdatedAt === 'number' ? r.clientUpdatedAt : 0,
        updated: String(r.updated),
      }))
    },

    async put(session, record) {
      const patch = { data: record.data, deleted: record.deleted, clientUpdatedAt: record.clientUpdatedAt }
      const upd = await request(`/collections/${RECORDS}/records/${record.id}`, { method: 'PATCH', body: JSON.stringify(patch) }, session.token)
      if (upd.status === 200) return true
      if (upd.status === 401 || upd.status === 403) throw new SyncError('auth', upd.status)
      if (upd.status !== 404) throw new SyncError('server', upd.status)
      // 404: записи нет — создаём. Если она есть (правило обновления отказало: на сервере новее) — создание упадёт на id.
      const create = await request(`/collections/${RECORDS}/records`, { method: 'POST', body: JSON.stringify({ ...record, user: session.userId }) }, session.token)
      if (create.status === 200) return true
      if (create.status === 401 || create.status === 403) throw new SyncError('auth', create.status)
      if (create.status === 400) {
        // Запись уже есть — значит, обновление отклонило правило «на сервере новее». Иначе это настоящая ошибка данных.
        const existing = await request(`/collections/${RECORDS}/records/${record.id}`, { method: 'GET' }, session.token)
        if (existing.status === 200) return false
      }
      throw new SyncError('server', create.status)
    },

    async deleteAccount(session) {
      const { status } = await request(`/collections/users/records/${session.userId}`, { method: 'DELETE' }, session.token)
      if (status === 401 || status === 403) throw new SyncError('auth', status)
      if (status !== 204 && status !== 404) throw new SyncError('server', status)
    },

    async putMany(session, records) {
      if (records.length === 0) return []
      const requests = records.map((r) => ({
        method: 'PUT', // upsert по id: нет записи — создать, есть — обновить по правилу «не старее»
        url: `/api/collections/${RECORDS}/records`,
        body: { ...r, user: session.userId },
      }))
      const { status, body } = await request('/batch', { method: 'POST', body: JSON.stringify({ requests }) }, session.token)
      if (status === 401 || status === 403) throw new SyncError('auth', status)
      if (status === 200 && Array.isArray(body) && body.length === records.length) {
        return body.map((item) => isRecord(item) && item.status === 200)
      }
      // Пачка отклонена целиком (обычно из-за одной устаревшей записи) — по одной.
      const results: boolean[] = []
      for (const r of records) results.push(await this.put(session, r))
      return results
    },
  }
}

/** Id записи на сервере: 15 символов [0-9a-f] из SHA-256(пользователь|таблица|id) — один и тот же на всех устройствах. */
export async function remoteId(userId: string, table: string, rid: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userId}|${table}|${rid}`)))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 15)
}
