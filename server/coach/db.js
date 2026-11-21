/**
 * server/coach/db.js — хранилище настроек, кэша и учёта токенов Наставника.
 * Таблицы: coach_settings, coach_cache, coach_usage.
 */

export function openCoachDb(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS coach_settings (
      user_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      push INTEGER NOT NULL DEFAULT 0,
      tone TEXT NOT NULL DEFAULT 'direct',
      consent_at TEXT,
      pacing TEXT,
      pacing_at TEXT
    );
    CREATE TABLE IF NOT EXISTS coach_cache (
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      expires TEXT NOT NULL,
      PRIMARY KEY (user_id, kind, key)
    );
    CREATE TABLE IF NOT EXISTS coach_usage (
      day TEXT NOT NULL,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      model TEXT NOT NULL,
      calls INTEGER NOT NULL DEFAULT 0,
      failures INTEGER NOT NULL DEFAULT 0,
      hit_tokens INTEGER NOT NULL DEFAULT 0,
      miss_tokens INTEGER NOT NULL DEFAULT 0,
      out_tokens INTEGER NOT NULL DEFAULT 0,
      usd REAL NOT NULL DEFAULT 0,
      PRIMARY KEY (day, user_id, kind, model)
    );
    CREATE TABLE IF NOT EXISTS coach_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      event TEXT NOT NULL,
      kind TEXT,
      lever TEXT,
      pacing TEXT,
      tone TEXT,
      slot TEXT,
      source TEXT,
      model TEXT,
      prompt_version INTEGER,
      latency_ms INTEGER,
      reason TEXT,
      outcome TEXT
    );
    CREATE INDEX IF NOT EXISTS coach_cache_expires ON coach_cache(expires);
    CREATE INDEX IF NOT EXISTS coach_usage_day ON coach_usage(day);
    CREATE INDEX IF NOT EXISTS coach_events_ts ON coach_events(ts);
    CREATE INDEX IF NOT EXISTS coach_events_user ON coach_events(user_id, ts);
  `)

  // Аддитивная миграция для обезличенных окон риска (weekday + hour)
  const settingsCols = new Set(db.query('PRAGMA table_info(coach_settings)').all().map((c) => c.name))
  if (!settingsCols.has('risk_windows')) {
    db.exec('ALTER TABLE coach_settings ADD COLUMN risk_windows TEXT')
  }

  return {
    getSettings(userId) {
      const row = db.query('SELECT enabled, push, tone, consent_at, pacing, pacing_at, risk_windows FROM coach_settings WHERE user_id = ?').get(userId)
      if (!row) {
        return {
          enabled: false,
          push: false,
          tone: 'direct',
          consent_at: null,
          pacing: null,
          pacing_at: null,
          risk_windows: [],
        }
      }
      let parsedWindows = []
      if (row.risk_windows) {
        try {
          const arr = JSON.parse(row.risk_windows)
          if (Array.isArray(arr)) parsedWindows = arr
        } catch { /* ignore */ }
      }
      return {
        enabled: Boolean(row.enabled),
        push: Boolean(row.push),
        tone: row.tone || 'direct',
        consent_at: row.consent_at || null,
        pacing: row.pacing || null,
        pacing_at: row.pacing_at || null,
        risk_windows: parsedWindows,
      }
    },

    putSettings(userId, settings) {
      const existing = this.getSettings(userId)
      const enabled = settings.enabled !== undefined ? (settings.enabled ? 1 : 0) : (existing.enabled ? 1 : 0)
      const push = settings.push !== undefined ? (settings.push ? 1 : 0) : (existing.push ? 1 : 0)
      const tone = settings.tone || existing.tone || 'direct'
      const consent_at = settings.consent_at !== undefined ? settings.consent_at : (enabled && !existing.consent_at ? new Date().toISOString() : existing.consent_at)
      const pacing = settings.pacing !== undefined ? settings.pacing : existing.pacing
      const pacing_at = settings.pacing_at !== undefined ? settings.pacing_at : (settings.pacing ? new Date().toISOString() : existing.pacing_at)

      db.query(`
        INSERT INTO coach_settings(user_id, enabled, push, tone, consent_at, pacing, pacing_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          enabled = excluded.enabled,
          push = excluded.push,
          tone = excluded.tone,
          consent_at = excluded.consent_at,
          pacing = excluded.pacing,
          pacing_at = excluded.pacing_at
      `).run(userId, enabled, push, tone, consent_at, pacing, pacing_at)

      return this.getSettings(userId)
    },

    updatePacing(userId, pacing, nowIso = new Date().toISOString(), riskWindows = undefined) {
      if (riskWindows !== undefined) {
        db.query(`
          UPDATE coach_settings
          SET pacing = ?, pacing_at = ?, risk_windows = ?
          WHERE user_id = ?
        `).run(pacing, pacing ? nowIso : null, JSON.stringify(riskWindows), userId)
        return
      }
      db.query(`
        UPDATE coach_settings
        SET pacing = ?, pacing_at = ?
        WHERE user_id = ?
      `).run(pacing, pacing ? nowIso : null, userId)
    },

    deleteSettings(userId) {
      db.transaction(() => {
        db.query('DELETE FROM coach_settings WHERE user_id = ?').run(userId)
        db.query('DELETE FROM coach_cache WHERE user_id = ?').run(userId)
        db.query('DELETE FROM coach_usage WHERE user_id = ?').run(userId)
        db.query('DELETE FROM coach_events WHERE user_id = ?').run(userId)
      }).immediate()
    },

    getCache(userId, kind, key, nowIso) {
      const row = db.query('SELECT value FROM coach_cache WHERE user_id = ? AND kind = ? AND key = ? AND expires > ?').get(userId, kind, key, nowIso)
      if (!row) return null
      try {
        return JSON.parse(row.value)
      } catch {
        return null
      }
    },

    setCache(userId, kind, key, value, expiresIso) {
      const str = typeof value === 'string' ? value : JSON.stringify(value)
      db.query(`
        INSERT INTO coach_cache(user_id, kind, key, value, expires)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, kind, key) DO UPDATE SET
          value = excluded.value,
          expires = excluded.expires
      `).run(userId, kind, key, str, expiresIso)
    },

    recordUsage({ day, userId, kind, model, failure = false, hitTokens = 0, missTokens = 0, outTokens = 0, usd = 0 }) {
      db.query(`
        INSERT INTO coach_usage(day, user_id, kind, model, calls, failures, hit_tokens, miss_tokens, out_tokens, usd)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
        ON CONFLICT(day, user_id, kind, model) DO UPDATE SET
          calls = coach_usage.calls + 1,
          failures = coach_usage.failures + excluded.failures,
          hit_tokens = coach_usage.hit_tokens + excluded.hit_tokens,
          miss_tokens = coach_usage.miss_tokens + excluded.miss_tokens,
          out_tokens = coach_usage.out_tokens + excluded.out_tokens,
          usd = coach_usage.usd + excluded.usd
      `).run(day, userId, kind, model, failure ? 1 : 0, hitTokens, missTokens, outTokens, usd)
    },

    getDailyCalls(day, userId, kind) {
      const row = db.query('SELECT SUM(calls) as total FROM coach_usage WHERE day = ? AND user_id = ? AND kind = ?').get(day, userId, kind)
      return Number(row?.total ?? 0)
    },

    getGlobalDailyCalls(day) {
      const row = db.query('SELECT SUM(calls) as total FROM coach_usage WHERE day = ?').get(day)
      return Number(row?.total ?? 0)
    },

    getMonthlyUsd(monthPrefix) {
      const row = db.query('SELECT SUM(usd) as total FROM coach_usage WHERE day LIKE ?').get(monthPrefix)
      return Number(row?.total ?? 0)
    },

    recordEvent({
      ts = Date.now(),
      userId,
      event,
      kind = null,
      lever = null,
      pacing = null,
      tone = null,
      slot = null,
      source = null,
      model = null,
      promptVersion = null,
      latencyMs = null,
      reason = null,
      outcome = null,
    }) {
      db.query(`
        INSERT INTO coach_events(
          ts, user_id, event, kind, lever, pacing, tone, slot, source, model, prompt_version, latency_ms, reason, outcome
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        ts,
        userId,
        event,
        kind,
        lever,
        pacing,
        tone,
        slot,
        source,
        model,
        promptVersion,
        latencyMs,
        reason,
        outcome,
      )
    },

    getRecentFailureStats(sinceTs) {
      const row = db.query(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN event LIKE '%_fallback' OR event LIKE '%_validation_fail' THEN 1 ELSE 0 END) as failures
        FROM coach_events
        WHERE ts >= ?
          AND event IN (
            'line_served', 'line_fallback', 'line_validation_fail',
            'thought_served', 'thought_fallback', 'thought_validation_fail',
            'insights_served', 'insights_fallback', 'insights_validation_fail',
            'push_personalized', 'push_fallback'
          )
      `).get(sinceTs)
      return {
        total: Number(row?.total ?? 0),
        failures: Number(row?.failures ?? 0),
      }
    },

    cleanup(nowIso, purgeBeforeDay, purgeEventsBeforeTs) {
      db.query('DELETE FROM coach_cache WHERE expires <= ?').run(nowIso)
      if (purgeBeforeDay) {
        db.query('DELETE FROM coach_usage WHERE day < ?').run(purgeBeforeDay)
      }
      if (typeof purgeEventsBeforeTs === 'number') {
        db.query('DELETE FROM coach_events WHERE ts < ?').run(purgeEventsBeforeTs)
      }
    },
  }
}
