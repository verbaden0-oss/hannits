/**
 * pb_setup.ts — настройка PocketBase для синхронизации Stride (идемпотентно: можно запускать повторно).
 *
 *   $env:PB_URL='http://127.0.0.1:8090'; $env:PB_ADMIN_EMAIL='…'; $env:PB_ADMIN_PASSWORD='…'
 *   bun scripts/dev_tools/pb_setup.ts
 *
 * Делает:
 *  - коллекцию `stride_records` (одна строка = одна запись любой синхронизируемой таблицы) с правилами
 *    «только свои записи» и «не перезаписывать более новую версию старой»;
 *  - уникальный индекс (user, tbl, rid) и индекс курсора (user, updated);
 *  - ограничение частоты запросов, доверенный прокси (nginx → X-Forwarded-For), ежедневный бэкап в 03:00, хранить 7.
 */

const url = process.env.PB_URL ?? 'http://127.0.0.1:8090'
const email = process.env.PB_ADMIN_EMAIL
const password = process.env.PB_ADMIN_PASSWORD
if (!email || !password) {
  console.error('Нужны PB_ADMIN_EMAIL и PB_ADMIN_PASSWORD')
  process.exit(2)
}

async function call(path: string, method: string, token: string | null, body?: unknown): Promise<{ status: number; json: unknown }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = token
  const res = await fetch(`${url}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status, json }
}

function field(json: unknown, key: string): unknown {
  return typeof json === 'object' && json !== null ? (json as Record<string, unknown>)[key] : undefined
}

const auth = await call('/collections/_superusers/auth-with-password', 'POST', null, { identity: email, password })
const token = field(auth.json, 'token')
if (auth.status !== 200 || typeof token !== 'string') {
  console.error(`Вход суперпользователя: ${auth.status} ${JSON.stringify(auth.json)}`)
  process.exit(1)
}

const collection = {
  name: 'stride_records',
  type: 'base',
  listRule: 'user = @request.auth.id',
  viewRule: 'user = @request.auth.id',
  createRule: '@request.auth.id != "" && user = @request.auth.id',
  // Хозяин записи; поле user менять нельзя; старая версия не перезаписывает новую.
  updateRule: 'user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id) && @request.body.clientUpdatedAt >= clientUpdatedAt',
  deleteRule: null,
  fields: [
    { name: 'user', type: 'relation', required: true, collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: true },
    { name: 'tbl', type: 'text', required: true, max: 32 },
    { name: 'rid', type: 'text', required: true, max: 200 },
    { name: 'data', type: 'json', maxSize: 2000000 },
    { name: 'deleted', type: 'bool' },
    { name: 'clientUpdatedAt', type: 'number' },
    { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
  ],
  indexes: [
    'CREATE UNIQUE INDEX idx_stride_user_tbl_rid ON stride_records (user, tbl, rid)',
    'CREATE INDEX idx_stride_user_updated ON stride_records (user, updated)',
  ],
}

const existing = await call('/collections/stride_records', 'GET', token)
if (existing.status === 404) {
  const created = await call('/collections', 'POST', token, collection)
  console.log(`коллекция stride_records: создана (${created.status})`)
  if (created.status !== 200) console.log(JSON.stringify(created.json))
} else {
  // Поля обновляем по именам: существующие сохраняют id (данные не теряются).
  const current = field(existing.json, 'fields')
  const fields = collection.fields.map((f) => {
    const old = Array.isArray(current) ? current.find((c: unknown) => field(c, 'name') === f.name) : undefined
    const id = field(old, 'id')
    return typeof id === 'string' ? { ...f, id } : f
  })
  const system = Array.isArray(current) ? current.filter((c: unknown) => field(c, 'system') === true) : []
  const updated = await call('/collections/stride_records', 'PATCH', token, { ...collection, fields: [...system, ...fields] })
  console.log(`коллекция stride_records: обновлена (${updated.status})`)
  if (updated.status !== 200) console.log(JSON.stringify(updated.json))
}

// Сессия входа — 90 дней (по умолчанию 7: не открывал приложение неделю — «войди снова»); продлевается при каждом запуске.
// authAlert отключён: пока нет SMTP, PocketBase пытается слать письма через локальный sendmail, что приводит к зависаниям в strict systemd.
const users = await call('/collections/users', 'PATCH', token, { authToken: { duration: 90 * 24 * 60 * 60 }, authAlert: { enabled: false } })
console.log(`сессия пользователей 90 дней: ${users.status}`)
if (users.status !== 200) console.log(JSON.stringify(users.json))

const settings = await call('/settings', 'PATCH', token, {
  meta: { appName: 'Stride' },
  // Лимиты: вход — строго (подбор пароля), записи синхронизации — с запасом на первую выгрузку года отметок.
  rateLimits: {
    enabled: true,
    rules: [
      { label: '*:auth', audience: '', maxRequests: 5, duration: 15 },
      { label: 'users:create', audience: '', maxRequests: 5, duration: 60 },
      { label: 'stride_records:create', audience: '@auth', maxRequests: 600, duration: 10 },
      { label: 'stride_records:update', audience: '@auth', maxRequests: 600, duration: 10 },
      { label: '/api/batch', audience: '@auth', maxRequests: 20, duration: 10 },
      { label: '/api/', audience: '', maxRequests: 300, duration: 10 },
    ],
  },
  // Отправка изменений идёт пачками по 50 (src/db/sync/api.ts: BATCH_LIMIT).
  batch: { enabled: true, maxRequests: 50, timeout: 10, maxBodySize: 0 },
  trustedProxy: { headers: ['X-Real-IP'] },
  backups: { cron: '0 3 * * *', cronMaxKeep: 7 },
})
console.log(`настройки (лимиты, прокси, бэкапы): ${settings.status}`)
if (settings.status !== 200) console.log(JSON.stringify(settings.json))
