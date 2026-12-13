import { Database } from 'bun:sqlite'
import { randomBytes } from 'node:crypto'
import { mkdirSync, chmodSync } from 'node:fs'
import { dirname } from 'node:path'

export function openStore(path) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new Database(path, { create: true, strict: true })
  chmodSync(path, 0o600)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, credential TEXT NOT NULL, chat TEXT UNIQUE,
      settings TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'unlinked',
      error TEXT, tested_at INTEGER NOT NULL DEFAULT 0,
      push_subscription TEXT
    );
    CREATE TABLE IF NOT EXISTS links (
      hash TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS deliveries (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      key TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY(user_id, key)
    );
    CREATE TABLE IF NOT EXISTS tg_callbacks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      payload TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    PRAGMA foreign_keys = ON;
  `)
  // Additive migration: keep the existing deduplication keys and retry deadlines.
  const columns = new Set(db.query('PRAGMA table_info(deliveries)').all().map((column) => column.name))
  if (!columns.has('result')) db.exec('ALTER TABLE deliveries ADD COLUMN result TEXT')
  if (!columns.has('updated_at')) db.exec('ALTER TABLE deliveries ADD COLUMN updated_at INTEGER')
  const userColumns = new Set(db.query('PRAGMA table_info(users)').all().map((column) => column.name))
  if (!userColumns.has('push_subscription')) db.exec('ALTER TABLE users ADD COLUMN push_subscription TEXT')
  db.exec('CREATE INDEX IF NOT EXISTS deliveries_recent ON deliveries(user_id, updated_at DESC)')
  db.exec('CREATE INDEX IF NOT EXISTS tg_callbacks_expires ON tg_callbacks(expires)')
  function decode(row) { return row ? { ...row, settings: JSON.parse(row.settings), push_subscription: row.push_subscription ? JSON.parse(row.push_subscription) : null } : null }
  const stmtGet = db.query('SELECT * FROM users WHERE id = ?')
  const stmtGetByChat = db.query('SELECT * FROM users WHERE chat = ?')
  const stmtPut = db.query(`INSERT INTO users(id,credential,chat,settings,state,error,tested_at,push_subscription) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET credential=excluded.credential, chat=excluded.chat, settings=excluded.settings,
    state=excluded.state, error=excluded.error, tested_at=excluded.tested_at, push_subscription=excluded.push_subscription`)
  const stmtUsers = db.query("SELECT * FROM users WHERE (chat IS NOT NULL AND state = 'linked') OR (push_subscription IS NOT NULL) ORDER BY id")
  const stmtOtherPushEndpoint = db.query("SELECT 1 FROM users WHERE id != ? AND push_subscription IS NOT NULL AND json_extract(push_subscription, '$.endpoint') = ? LIMIT 1")
  const stmtClaim = db.query(`INSERT INTO deliveries(user_id,key,state,at,updated_at) VALUES (?,?,'pending',?,?)
    ON CONFLICT(user_id,key) DO UPDATE SET state='pending', at=excluded.at, updated_at=excluded.updated_at,
    result=NULL, attempts=deliveries.attempts+1
    WHERE deliveries.state='retry' AND deliveries.at <= excluded.at AND deliveries.attempts < 4`)
  const stmtFinish = db.query(`UPDATE deliveries SET state=?,at=?,result=?,updated_at=? WHERE user_id=? AND key=?`)
  const stmtReadCallback = db.query('SELECT payload FROM tg_callbacks WHERE id = ? AND user_id = ? AND expires > ?')
  const stmtRemoveCallback = db.query('DELETE FROM tg_callbacks WHERE id = ? AND user_id = ?')
  const stmtMeta = db.query('SELECT value FROM metadata WHERE key = ?')
  const stmtSetMeta = db.query('INSERT INTO metadata(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')

  const get = (id) => decode(stmtGet.get(id))
  const getByChat = (chat) => decode(stmtGetByChat.get(String(chat)))
  const put = (user) => stmtPut.run(user.id, user.credential, user.chat ?? null, JSON.stringify(user.settings), user.state, user.error ?? null, user.tested_at ?? 0,
    user.push_subscription ? (typeof user.push_subscription === 'string' ? user.push_subscription : JSON.stringify(user.push_subscription)) : null)
  return {
    rawDb: db,
    get, getByChat, put,
    remove(id) { db.query('DELETE FROM users WHERE id = ?').run(id) },
    users() { return stmtUsers.all().map(decode) },
    hasOtherPushEndpoint(userId, endpoint) { return Boolean(endpoint && stmtOtherPushEndpoint.get(userId, endpoint)) },
    hasWork(now) { return Boolean(db.query("SELECT 1 FROM users WHERE (chat IS NOT NULL AND state = 'linked') OR (push_subscription IS NOT NULL) LIMIT 1").get() ||
      db.query('SELECT 1 FROM links WHERE expires > ? LIMIT 1').get(now)) },
    pendingExpiry(id) { return db.query('SELECT expires FROM links WHERE user_id = ?').get(id)?.expires ?? 0 },
    link(user, tokenHash, expires) {
      db.transaction(() => {
        put(user)
        db.query('DELETE FROM links WHERE user_id = ? OR expires < ?').run(user.id, expires - 600_000)
        db.query('INSERT INTO links(hash,user_id,expires) VALUES (?,?,?)').run(tokenHash, user.id, expires)
      }).immediate()
    },
    bind(tokenHash, chat, now) {
      return db.transaction(() => {
        const link = db.query('SELECT * FROM links WHERE hash = ? AND expires > ?').get(tokenHash, now)
        if (!link) return false
        const owner = db.query('SELECT id FROM users WHERE chat = ?').get(chat)
        if (owner && owner.id !== link.user_id) return false
        const user = get(link.user_id)
        if (!user) return false
        put({ ...user, chat, state: 'linked', error: null })
        db.query('DELETE FROM links WHERE user_id = ?').run(user.id)
        return true
      }).immediate()
    },
    claim(userId, key, now) {
      return stmtClaim.run(userId, key, now, now).changes === 1
    },
    finish(userId, key, state, at, result = null, updatedAt = at) {
      stmtFinish.run(state, at, result, updatedAt, userId, key)
    },
    skipRetries(userId, eligibleKeys, now) {
      const eligible = new Set(eligibleKeys)
      for (const row of db.query("SELECT key,attempts FROM deliveries WHERE user_id=? AND state='retry'").all(userId)) {
        if (row.attempts >= 4 || !eligible.has(row.key)) {
          db.query("UPDATE deliveries SET state='skipped',updated_at=? WHERE user_id=? AND key=?")
            .run(now, userId, row.key)
        }
      }
    },
    history(userId) {
      // Never return raw rows: keys may contain private record IDs, and future columns may be sensitive.
      return db.query(`SELECT key,state,at,updated_at,result,attempts FROM deliveries WHERE user_id=?
        ORDER BY COALESCE(updated_at,at) DESC, key ASC LIMIT 10`).all(userId).map((row) => {
        const prefix = row.key.split(':', 1)[0]
        const kind = ['habit', 'task', 'daily'].includes(prefix) ? prefix : 'other'
        const state = row.state === 'sent' ? 'sent'
          : row.state === 'skipped' ? 'skipped'
          : row.state === 'retry' ? 'rate-limited'
          : row.state === 'pending' || row.result === 'delivery-uncertain' ? 'uncertain'
          : row.result === 'bot-blocked' ? 'blocked' : 'failed'
        return { kind, state, at: row.updated_at ?? row.at, attempts: row.attempts }
      })
    },
    saveCallback(userId, payload, expires) {
      const id = randomBytes(8).toString('hex')
      db.query('INSERT INTO tg_callbacks(id, user_id, payload, expires) VALUES (?, ?, ?, ?)')
        .run(id, userId, JSON.stringify(payload), expires)
      return id
    },
    readCallback(id, userId, now) {
      const row = stmtReadCallback.get(id, userId, now)
      if (!row) return null
      try { return JSON.parse(row.payload) } catch { return null }
    },
    removeCallback(id, userId) {
      stmtRemoveCallback.run(id, userId)
    },
    meta(key) { return stmtMeta.get(key)?.value ?? null },
    setMeta(key, value) { stmtSetMeta.run(key, String(value)) },
    clean(now) {
      db.query('DELETE FROM links WHERE expires < ?').run(now)
      db.query('DELETE FROM tg_callbacks WHERE expires < ?').run(now)
      db.query('DELETE FROM deliveries WHERE at < ?').run(now - 45 * 86400_000)
      const nowIso = new Date(now).toISOString()
      const purgeDay = new Date(now - 400 * 86400_000).toISOString().slice(0, 10)
      try {
        db.query('DELETE FROM coach_cache WHERE expires <= ?').run(nowIso)
        db.query('DELETE FROM coach_usage WHERE day < ?').run(purgeDay)
        db.query('DELETE FROM coach_events WHERE ts < ?').run(now - 90 * 86400_000)
      } catch { /* tables might not exist yet if coach not initialized */ }
    },
    close() { db.close() },
  }
}
