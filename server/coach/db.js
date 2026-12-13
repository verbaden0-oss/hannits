import { sectionFor } from './persona-sections.js';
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
    CREATE TABLE IF NOT EXISTS coach_claims (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      dimension TEXT NOT NULL,
      statement TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'hypothesis',
      confidence REAL NOT NULL DEFAULT 0.3,
      evidence TEXT NOT NULL DEFAULT '[]',
      provenance TEXT NOT NULL DEFAULT 'chat',
      confirmations INTEGER NOT NULL DEFAULT 1,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      created_at TEXT NOT NULL,
      history TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (user_id, id)
    );
    CREATE TABLE IF NOT EXISTS coach_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS coach_claims_user_dimension ON coach_claims(user_id, dimension);
    CREATE TABLE IF NOT EXISTS coach_evidence (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      kind TEXT NOT NULL,
      at TEXT,
      excerpt TEXT NOT NULL DEFAULT '',
      themes TEXT NOT NULL DEFAULT '[]',
      alive INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );
    CREATE TABLE IF NOT EXISTS coach_claim_evidence (
      user_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      evidence_id TEXT NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (user_id, claim_id, evidence_id)
    );
    CREATE INDEX IF NOT EXISTS coach_claim_evidence_ev ON coach_claim_evidence(user_id, evidence_id);
    CREATE TABLE IF NOT EXISTS coach_themes (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      label TEXT NOT NULL,
      synonyms TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'proposed',
      merged_into TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );
    CREATE INDEX IF NOT EXISTS coach_cache_expires ON coach_cache(expires);
    CREATE INDEX IF NOT EXISTS coach_usage_day ON coach_usage(day);
    CREATE INDEX IF NOT EXISTS coach_events_ts ON coach_events(ts);
    CREATE INDEX IF NOT EXISTS coach_events_user ON coach_events(user_id, ts);
    CREATE TABLE IF NOT EXISTS agent_state (
      user_id TEXT PRIMARY KEY,
      situation_summary TEXT NOT NULL DEFAULT '',
      surface_json TEXT,
      last_digest_hash TEXT,
      last_tick_at TEXT,
      last_user_activity_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_loops (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      question TEXT NOT NULL,
      source TEXT NOT NULL,
      experiment_id TEXT,
      when_kind TEXT NOT NULL DEFAULT 'tomorrow',
      not_before INTEGER NOT NULL,
      first_shown_at INTEGER,
      expires_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      private INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      closed_at INTEGER,
      PRIMARY KEY (user_id, id)
    );
    CREATE INDEX IF NOT EXISTS agent_loops_user_status ON agent_loops(user_id, status, created_at);
    CREATE TABLE IF NOT EXISTS agent_actions (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      kind TEXT NOT NULL,
      domain TEXT NOT NULL,
      title TEXT NOT NULL,
      cta_label TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      action_json TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'suggested',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      resolved_at INTEGER,
      expires_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, id)
    );
    CREATE INDEX IF NOT EXISTS agent_actions_user_status ON agent_actions(user_id, status, created_at);
    CREATE TABLE IF NOT EXISTS agent_decisions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      chosen_option TEXT NOT NULL,
      alternatives_json TEXT NOT NULL DEFAULT '[]',
      rationale TEXT NOT NULL DEFAULT '',
      premortem_risk TEXT NOT NULL DEFAULT '',
      expected_outcome TEXT NOT NULL DEFAULT '',
      review_days INTEGER NOT NULL DEFAULT 14,
      review_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      outcome_note TEXT,
      loop_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_decisions_user ON agent_decisions(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS agent_weekly_briefs (
      user_id TEXT NOT NULL,
      week_key TEXT NOT NULL,
      headline TEXT NOT NULL,
      synthesis TEXT NOT NULL,
      main_lever TEXT NOT NULL,
      strategic_question TEXT NOT NULL,
      metrics_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, week_key)
    );
    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      mood INTEGER,
      energy INTEGER,
      stress INTEGER,
      tags_json TEXT NOT NULL DEFAULT '[]',
      vault TEXT NOT NULL DEFAULT 'мозг-наставника',
      md_path TEXT NOT NULL DEFAULT '',
      synced_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, id)
    );
    CREATE INDEX IF NOT EXISTS idx_journal_user_date ON journal_entries(user_id, date DESC, time DESC, created_at DESC);
    CREATE TABLE IF NOT EXISTS journal_outbox (
      user_id TEXT NOT NULL,
      md_path TEXT NOT NULL,
      vault TEXT NOT NULL,
      op TEXT NOT NULL CHECK (op IN ('put', 'delete')),
      content TEXT,
      entry_id TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, md_path)
    );
  `)

  // Аддитивная миграция для обезличенных окон риска (weekday + hour)
  const settingsCols = new Set(db.query('PRAGMA table_info(coach_settings)').all().map((c) => c.name))
  if (!settingsCols.has('risk_windows')) {
    db.exec('ALTER TABLE coach_settings ADD COLUMN risk_windows TEXT')
  }
  if (!settingsCols.has("notes_consent_at")) {
    db.exec("ALTER TABLE coach_settings ADD COLUMN notes_consent_at TEXT");
  }
  if (!settingsCols.has("persona_map_at")) {
    db.exec("ALTER TABLE coach_settings ADD COLUMN persona_map_at TEXT");
  }
  const claimCols = new Set(db.query("PRAGMA table_info(coach_claims)").all().map((c) => c.name));
  for (const [name, type] of [["themes", "TEXT NOT NULL DEFAULT '[]'"], ["decided_by", "TEXT"], ["relations", "TEXT NOT NULL DEFAULT '[]'"], ["short_title", "TEXT"]]) {
    if (!claimCols.has(name))
      db.exec(`ALTER TABLE coach_claims ADD COLUMN ${name} ${type}`);
  }
  migratePersonaV1(db);
  const setNotesConsent = db.transaction((userId, at) => {
    if (at !== null && (typeof at !== "string" || !at.trim()))
      throw new TypeError("Expected notes consent timestamp or null");
    const previous = db.query("SELECT notes_consent_at FROM coach_settings WHERE user_id = ?").get(userId);
    if ((previous?.notes_consent_at ?? null) === at)
      return;
    db.query(`INSERT INTO coach_settings(user_id, notes_consent_at) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET notes_consent_at = excluded.notes_consent_at`).run(userId, at);
    if (at === null) {
      db.query("UPDATE coach_settings SET persona_map_at = NULL WHERE user_id = ?").run(userId);
      db.query("DELETE FROM agent_loops WHERE user_id = ? AND private = 1").run(userId);
      db.query("DELETE FROM agent_state WHERE user_id = ?").run(userId);
      db.query("DELETE FROM agent_actions WHERE user_id = ? AND status = 'pending'").run(userId);
      db.query("DELETE FROM agent_decisions WHERE user_id = ?").run(userId);
      db.query("DELETE FROM agent_weekly_briefs WHERE user_id = ?").run(userId);
    }
    db.query("DELETE FROM coach_cache WHERE user_id = ?").run(userId);
  });

  return {
    setNotesConsent(userId, at) {
      setNotesConsent.immediate(userId, at);
    },
    setPersonaMap(userId, at) {
      if (at !== null && (typeof at !== "string" || !at.trim()))
        throw new TypeError("Expected persona map timestamp or null");
      db.query(`INSERT INTO coach_settings(user_id, persona_map_at) VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET persona_map_at = excluded.persona_map_at`).run(userId, at);
    },
    getSettings(userId) {
      const row = db.query("SELECT enabled, push, tone, consent_at, notes_consent_at, persona_map_at, pacing, pacing_at, risk_windows FROM coach_settings WHERE user_id = ?").get(userId)
      if (!row) {
        return {
          enabled: false,
          push: false,
          tone: 'direct',
          consent_at: null,
          notes_consent_at: null,
          persona_map_at: null,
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
        notes_consent_at: row.notes_consent_at || null,
        persona_map_at: row.persona_map_at || null,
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
        db.query("DELETE FROM agent_state WHERE user_id = ?").run(userId);
        db.query("DELETE FROM agent_loops WHERE user_id = ?").run(userId);
        db.query("DELETE FROM agent_actions WHERE user_id = ?").run(userId);
        db.query("DELETE FROM agent_decisions WHERE user_id = ?").run(userId);
        db.query("DELETE FROM agent_weekly_briefs WHERE user_id = ?").run(userId);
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
    getMeta(key) {
      return db.query("SELECT value FROM coach_meta WHERE key = ?").get(key)?.value ?? null;
    },
    setMeta(key, value) {
      db.query(`
        INSERT INTO coach_meta(key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(key, String(value));
    },
    listClaims(userId, status = null) {
      const where = status ? "c.user_id = ? AND c.status = ?" : "c.user_id = ?";
      const rows = db.query(`${CLAIM_SELECT} WHERE ${where} ORDER BY c.confidence DESC, c.last_seen DESC`).all(...status ? [userId, status] : [userId]);
      return rows.map(mapClaim);
    },
    getClaim(userId, id) {
      const row = db.query(`${CLAIM_SELECT} WHERE c.user_id = ? AND c.id = ?`).get(userId, id);
      return row ? mapClaim(row) : null;
    },
    insertClaim({ userId, id, dimension, statement, provenance, themes = [], shortTitle = null, nowIso, status = "hypothesis", confidence = 0.3, decidedBy = null, relations = [], history = [] }) {
      db.query(`
        INSERT INTO coach_claims(user_id, id, dimension, statement, status, confidence, provenance, first_seen, last_seen, created_at, history, themes, decided_by, relations, short_title)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(userId, id, dimension, statement, status, confidence, provenance, nowIso, nowIso, nowIso, JSON.stringify(history), JSON.stringify(themes), decidedBy, JSON.stringify(relations), shortTitle);
    },
    updateClaim(userId, id, patch) {
      const sets = [];
      const values = [];
      for (const [key, value] of Object.entries(patch)) {
        const column = CLAIM_PATCH_COLUMNS[key];
        if (!column || value === undefined)
          continue;
        sets.push(`${column} = ?`);
        values.push(CLAIM_JSON_FIELDS.has(key) ? JSON.stringify(value) : value);
      }
      if (sets.length === 0)
        return;
      db.query(`UPDATE coach_claims SET ${sets.join(", ")} WHERE user_id = ? AND id = ?`).run(...values, userId, id);
    },
    upsertEvidence(userId, { id, kind, at = null, excerpt = "", themes = [] }) {
      db.query(`
        INSERT INTO coach_evidence(user_id, id, kind, at, excerpt, themes, alive, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(user_id, id) DO UPDATE SET
          kind = excluded.kind, at = COALESCE(excluded.at, coach_evidence.at),
          excerpt = excluded.excerpt, themes = excluded.themes, alive = 1
      `).run(userId, id, kind, at, excerpt, JSON.stringify(themes), new Date().toISOString());
    },
    linkEvidence(userId, claimId, evidenceIds, nowIso) {
      let added = 0;
      const insert = db.query("INSERT OR IGNORE INTO coach_claim_evidence(user_id, claim_id, evidence_id, added_at) VALUES (?, ?, ?, ?)");
      for (const evidenceId of new Set(evidenceIds))
        added += Number(insert.run(userId, claimId, evidenceId, nowIso)?.changes ?? 0);
      return added;
    },
    markEvidenceDead(userId, evidenceIds) {
      let changed = 0;
      const update = db.query("UPDATE coach_evidence SET alive = 0 WHERE user_id = ? AND id = ? AND alive = 1");
      for (const evidenceId of new Set(evidenceIds))
        changed += Number(update.run(userId, evidenceId)?.changes ?? 0);
      return changed;
    },
    evidenceFor(userId, claimId) {
      return db.query(`
        SELECT e.id, e.kind, e.at, e.excerpt, e.themes, e.alive FROM coach_claim_evidence l
        JOIN coach_evidence e ON e.user_id = l.user_id AND e.id = l.evidence_id
        WHERE l.user_id = ? AND l.claim_id = ? ORDER BY e.at IS NULL, e.at, e.id
      `).all(userId, claimId).map(mapEvidence);
    },
    claimsForEvidence(userId, evidenceIds) {
      const ids = [...new Set(evidenceIds)];
      if (ids.length === 0)
        return [];
      return db.query(`SELECT DISTINCT claim_id FROM coach_claim_evidence WHERE user_id = ? AND evidence_id IN (${ids.map(() => "?").join(",")})`).all(userId, ...ids).map((row) => row.claim_id);
    },
    listEvidenceIds(userId, kinds, alive = true) {
      if (!kinds.length)
        return [];
      return db.query(`SELECT id FROM coach_evidence WHERE user_id = ? AND alive = ? AND kind IN (${kinds.map(() => "?").join(",")}) ORDER BY id`).all(userId, alive ? 1 : 0, ...kinds).map((row) => row.id);
    },
    reviveEvidence(userId, evidenceIds) {
      let changed = 0;
      const update = db.query("UPDATE coach_evidence SET alive = 1 WHERE user_id = ? AND id = ? AND alive = 0");
      for (const evidenceId of new Set(evidenceIds))
        changed += Number(update.run(userId, evidenceId)?.changes ?? 0);
      return changed;
    },
    listThemes(userId) {
      return db.query("SELECT id, label, synonyms, status, merged_into FROM coach_themes WHERE user_id = ? ORDER BY id").all(userId).map((row) => ({ id: row.id, label: row.label, synonyms: JSON.parse(row.synonyms || "[]"), status: row.status, mergedInto: row.merged_into ?? null }));
    },
    upsertTheme(userId, { id, label, synonyms = [], status = "proposed" }) {
      db.query(`
        INSERT INTO coach_themes(user_id, id, label, synonyms, status, created_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, id) DO UPDATE SET label = excluded.label, synonyms = excluded.synonyms, status = excluded.status
      `).run(userId, id, label, JSON.stringify(synonyms), status, new Date().toISOString());
    },
    mergeTheme(userId, fromId, intoId) {
      if (fromId === intoId)
        return;
      db.query("UPDATE coach_themes SET merged_into = ? WHERE user_id = ? AND id = ?").run(intoId, userId, fromId);
    },
    deletePersona(userId) {
      const count = (table) => Number(db.query(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(userId)?.n ?? 0);
      const result = { claims: count("coach_claims"), evidence: count("coach_evidence"), themes: count("coach_themes") };
      for (const table of ["coach_claim_evidence", "coach_claims", "coach_evidence", "coach_themes"]) {
        db.query(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
      }
      return result;
    },
    countClaimsSince(userId, day) {
      const row = db.query("SELECT COUNT(*) AS n FROM coach_claims WHERE user_id = ? AND created_at >= ? AND provenance IN ('sweep', 'chat')").get(userId, day);
      return Number(row?.n ?? 0);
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
    getAgentState(userId) {
      const row = db.query("SELECT situation_summary, surface_json, last_digest_hash, last_tick_at, last_user_activity_at, updated_at FROM agent_state WHERE user_id = ?").get(userId);
      if (!row)
        return null;
      let surface = null;
      if (row.surface_json) {
        try {
          surface = JSON.parse(row.surface_json);
        } catch {
          surface = null;
        }
      }
      return {
        situationSummary: row.situation_summary || "",
        surface,
        lastDigestHash: row.last_digest_hash ?? null,
        lastTickAt: row.last_tick_at ?? null,
        lastUserActivityAt: row.last_user_activity_at ?? null,
        updatedAt: row.updated_at
      };
    },
    putAgentState(userId, state) {
      db.query(`
        INSERT INTO agent_state(user_id, situation_summary, surface_json, last_digest_hash, last_tick_at, last_user_activity_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          situation_summary = excluded.situation_summary,
          surface_json = excluded.surface_json,
          last_digest_hash = excluded.last_digest_hash,
          last_tick_at = excluded.last_tick_at,
          last_user_activity_at = excluded.last_user_activity_at,
          updated_at = excluded.updated_at
      `).run(userId, state.situationSummary ?? "", state.surface ? JSON.stringify(state.surface) : null, state.lastDigestHash ?? null, state.lastTickAt ?? null, state.lastUserActivityAt ?? null, state.updatedAt);
    },
    getOpenLoop(userId) {
      const row = db.query("SELECT * FROM agent_loops WHERE user_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1").get(userId);
      return row ? mapAgentLoop(row) : null;
    },
    getAgentLoop(userId, loopId) {
      const row = db.query("SELECT * FROM agent_loops WHERE user_id = ? AND id = ?").get(userId, loopId);
      return row ? mapAgentLoop(row) : null;
    },
    listRecentLoops(userId, limit = 10) {
      return db.query("SELECT * FROM agent_loops WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit).map(mapAgentLoop);
    },
    upsertAgentLoop(userId, loop) {
      db.transaction(() => {
        db.query("UPDATE agent_loops SET status = 'superseded', closed_at = ? WHERE user_id = ? AND status = 'open' AND id != ?").run(loop.createdAt, userId, loop.id);
        db.query(`
          INSERT INTO agent_loops(user_id, id, question, source, experiment_id, when_kind, not_before, first_shown_at, expires_at, status, private, created_at, closed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            question = excluded.question,
            source = excluded.source,
            experiment_id = excluded.experiment_id,
            when_kind = excluded.when_kind,
            not_before = excluded.not_before,
            first_shown_at = COALESCE(agent_loops.first_shown_at, excluded.first_shown_at),
            expires_at = excluded.expires_at,
            status = excluded.status,
            private = excluded.private,
            closed_at = excluded.closed_at
        `).run(userId, loop.id, loop.question, loop.source, loop.experimentId ?? null, loop.whenKind ?? "tomorrow", loop.notBefore, loop.firstShownAt ?? null, loop.expiresAt, loop.status ?? "open", loop.private ? 1 : 0, loop.createdAt, loop.closedAt ?? null);
      }).immediate();
    },
    markLoopShown(userId, loopId, nowMs) {
      const res = db.query("UPDATE agent_loops SET first_shown_at = COALESCE(first_shown_at, ?) WHERE user_id = ? AND id = ? AND status = 'open'").run(nowMs, userId, loopId);
      return Number(res?.changes ?? 0) > 0;
    },
    closeAgentLoop(userId, loopId, status, nowMs) {
      const res = db.query("UPDATE agent_loops SET status = ?, closed_at = ? WHERE user_id = ? AND id = ? AND status = 'open'").run(status, nowMs, userId, loopId);
      return Number(res?.changes ?? 0) > 0;
    },
    reopenAgentLoop(userId, loopId) {
      const res = db.query("UPDATE agent_loops SET status = 'open', closed_at = NULL WHERE user_id = ? AND id = ? AND status = 'dismissed'").run(userId, loopId);
      return Number(res?.changes ?? 0) > 0;
    },
    listPendingAgentActions(userId, nowMs) {
      return db.query("SELECT * FROM agent_actions WHERE user_id = ? AND status = 'pending' AND expires_at > ? ORDER BY created_at ASC").all(userId, nowMs).map(mapAgentAction);
    },
    listRecentAgentActions(userId, limit = 15) {
      return db.query("SELECT * FROM agent_actions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit).map(mapAgentAction);
    },
    replacePendingAgentActions(userId, actions) {
      db.transaction(() => {
        db.query("DELETE FROM agent_actions WHERE user_id = ? AND status = 'pending'").run(userId);
        const stmt = db.query(`
          INSERT INTO agent_actions(user_id, id, kind, domain, title, cta_label, reason, action_json, mode, status, created_at, resolved_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const a of actions) {
          stmt.run(userId, a.id, a.kind, a.domain, a.title, a.ctaLabel, a.reason ?? "", JSON.stringify(a.action), a.mode ?? "suggested", a.status ?? "pending", a.createdAt, a.resolvedAt ?? null, a.expiresAt);
        }
      }).immediate();
    },
    resolveAgentAction(userId, actionId, status, nowMs) {
      const res = db.query("UPDATE agent_actions SET status = ?, resolved_at = ? WHERE user_id = ? AND id = ?").run(status, nowMs, userId, actionId);
      return Number(res?.changes ?? 0) > 0;
    },
    insertDecision(userId, d) {
      db.query(`
        INSERT INTO agent_decisions(
          id, user_id, title, chosen_option, alternatives_json, rationale,
          premortem_risk, expected_outcome, review_days, review_at, status,
          outcome_note, loop_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(d.id, userId, d.title, d.chosenOption, JSON.stringify(Array.isArray(d.alternatives) ? d.alternatives : []), d.rationale ?? "", d.premortemRisk ?? "", d.expectedOutcome ?? "", d.reviewDays ?? 14, d.reviewAt, d.status ?? "open", d.outcomeNote ?? null, d.loopId ?? null, d.createdAt, d.updatedAt ?? d.createdAt);
      return mapAgentDecision(db.query("SELECT * FROM agent_decisions WHERE user_id = ? AND id = ?").get(userId, d.id));
    },
    listDecisions(userId, limit = 20) {
      return db.query("SELECT * FROM agent_decisions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit).map(mapAgentDecision);
    },
    listDueDecisions(userId, nowMs) {
      return db.query("SELECT * FROM agent_decisions WHERE user_id = ? AND status = 'open' AND review_at <= ? AND loop_id IS NULL ORDER BY review_at ASC").all(userId, nowMs).map(mapAgentDecision);
    },
    attachDecisionLoop(userId, decisionId, loopId, updatedAt) {
      const res = db.query("UPDATE agent_decisions SET loop_id = ?, updated_at = ? WHERE user_id = ? AND id = ?").run(loopId, updatedAt, userId, decisionId);
      return Number(res?.changes ?? 0) > 0;
    },
    resolveDecision(userId, decisionId, { status, outcomeNote = null, updatedAt }) {
      const res = db.query("UPDATE agent_decisions SET status = ?, outcome_note = COALESCE(?, outcome_note), updated_at = ? WHERE user_id = ? AND id = ?").run(status, outcomeNote, updatedAt, userId, decisionId);
      return Number(res?.changes ?? 0) > 0;
    },
    putWeeklyBrief(userId, brief) {
      db.query(`
        INSERT INTO agent_weekly_briefs(user_id, week_key, headline, synthesis, main_lever, strategic_question, metrics_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, week_key) DO UPDATE SET
          headline = excluded.headline,
          synthesis = excluded.synthesis,
          main_lever = excluded.main_lever,
          strategic_question = excluded.strategic_question,
          metrics_json = excluded.metrics_json,
          created_at = excluded.created_at
      `).run(userId, brief.weekKey, brief.headline, brief.synthesis, brief.mainLever, brief.strategicQuestion, JSON.stringify(brief.metrics ?? {}), brief.createdAt);
      return mapWeeklyBrief(db.query("SELECT * FROM agent_weekly_briefs WHERE user_id = ? AND week_key = ?").get(userId, brief.weekKey));
    },
    getLatestWeeklyBrief(userId) {
      const row = db.query("SELECT * FROM agent_weekly_briefs WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").get(userId);
      return row ? mapWeeklyBrief(row) : null;
    },
    listWeeklyBriefs(userId, limit = 12) {
      return db.query("SELECT * FROM agent_weekly_briefs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit).map(mapWeeklyBrief);
    },
    listJournalEntries(userId, limit = 120) {
      return db.query("SELECT * FROM journal_entries WHERE user_id = ? ORDER BY date DESC, time DESC, created_at DESC LIMIT ?").all(userId, limit).map(mapJournalEntry);
    },
    getJournalEntry(userId, id) {
      const row = db.query("SELECT * FROM journal_entries WHERE user_id = ? AND id = ?").get(userId, id);
      return row ? mapJournalEntry(row) : null;
    },
    upsertJournalEntry(entry) {
      db.query(`
        INSERT INTO journal_entries(id, user_id, date, time, title, body, mood, energy, stress, tags_json, vault, md_path, synced_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, id) DO UPDATE SET
          date = excluded.date,
          time = excluded.time,
          title = excluded.title,
          body = excluded.body,
          mood = excluded.mood,
          energy = excluded.energy,
          stress = excluded.stress,
          tags_json = excluded.tags_json,
          vault = excluded.vault,
          md_path = excluded.md_path,
          synced_at = excluded.synced_at,
          updated_at = excluded.updated_at
      `).run(
        entry.id,
        entry.userId,
        entry.date,
        entry.time ?? "",
        entry.title ?? "",
        entry.body,
        entry.mood ?? null,
        entry.energy ?? null,
        entry.stress ?? null,
        JSON.stringify(entry.tags ?? []),
        entry.vault ?? "мозг-наставника",
        entry.mdPath ?? "",
        entry.syncedAt ?? null,
        entry.createdAt,
        entry.updatedAt
      );
      return this.getJournalEntry(entry.userId, entry.id);
    },
    queueJournalSync({ userId, mdPath, vault, op, content = null, entryId, nextAt }) {
      db.query(`
        INSERT INTO journal_outbox(user_id, md_path, vault, op, content, entry_id, attempts, next_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
        ON CONFLICT(user_id, md_path) DO UPDATE SET
          vault = excluded.vault, op = excluded.op, content = excluded.content,
          entry_id = excluded.entry_id, attempts = 0, next_at = excluded.next_at
      `).run(userId, mdPath, vault, op, content, entryId, nextAt);
    },
    nextJournalSync(nowMs) {
      return db.query("SELECT * FROM journal_outbox WHERE next_at <= ? ORDER BY next_at LIMIT 1").get(nowMs) ?? null;
    },
    finishJournalSync(userId, mdPath) {
      db.query("DELETE FROM journal_outbox WHERE user_id = ? AND md_path = ?").run(userId, mdPath);
    },
    postponeJournalSync(userId, mdPath, nextAt) {
      db.query("UPDATE journal_outbox SET attempts = attempts + 1, next_at = ? WHERE user_id = ? AND md_path = ?").run(nextAt, userId, mdPath);
    },
    markJournalSynced(userId, id, syncedAt) {
      db.query("UPDATE journal_entries SET synced_at = ? WHERE user_id = ? AND id = ?").run(syncedAt, userId, id);
    },
    deleteJournalEntry(userId, id) {
      const res = db.query("DELETE FROM journal_entries WHERE user_id = ? AND id = ?").run(userId, id);
      return (res?.changes ?? 0) > 0;
    },
  }
}

function mapAgentDecision(row) {
  let alternatives = [];
  try {
    alternatives = JSON.parse(row.alternatives_json || "[]");
  } catch {
    alternatives = [];
  }
  return {
    id: row.id,
    title: row.title,
    chosenOption: row.chosen_option,
    alternatives: Array.isArray(alternatives) ? alternatives : [],
    rationale: row.rationale ?? "",
    premortemRisk: row.premortem_risk ?? "",
    expectedOutcome: row.expected_outcome ?? "",
    reviewDays: Number(row.review_days) || 14,
    reviewAt: Number(row.review_at),
    status: row.status,
    outcomeNote: row.outcome_note ?? null,
    loopId: row.loop_id ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

function mapJournalEntry(row) {
  let tags = [];
  try {
    tags = JSON.parse(row.tags_json || "[]");
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    date: row.date,
    time: row.time ?? "",
    title: row.title ?? "",
    body: row.body ?? "",
    mood: row.mood != null ? Number(row.mood) : null,
    energy: row.energy != null ? Number(row.energy) : null,
    stress: row.stress != null ? Number(row.stress) : null,
    tags: Array.isArray(tags) ? tags : [],
    vault: row.vault || "мозг-наставника",
    mdPath: row.md_path ?? "",
    syncedAt: row.synced_at != null ? Number(row.synced_at) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

function mapWeeklyBrief(row) {
  let metrics = {};
  try {
    metrics = JSON.parse(row.metrics_json || "{}");
  } catch {
    metrics = {};
  }
  return {
    weekKey: row.week_key,
    headline: row.headline,
    synthesis: row.synthesis,
    mainLever: row.main_lever,
    strategicQuestion: row.strategic_question,
    metrics: metrics && typeof metrics === "object" ? metrics : {},
    createdAt: Number(row.created_at)
  };
}

function mapAgentLoop(row) {
  return {
    id: row.id,
    question: row.question,
    source: row.source,
    experimentId: row.experiment_id ?? null,
    whenKind: row.when_kind,
    notBefore: Number(row.not_before),
    firstShownAt: row.first_shown_at != null ? Number(row.first_shown_at) : null,
    expiresAt: Number(row.expires_at),
    status: row.status,
    private: row.private === 1,
    createdAt: Number(row.created_at),
    closedAt: row.closed_at != null ? Number(row.closed_at) : null
  };
}

function mapAgentAction(row) {
  let action = null;
  try {
    action = JSON.parse(row.action_json);
  } catch {
    action = null;
  }
  return {
    id: row.id,
    kind: row.kind,
    domain: row.domain,
    title: row.title,
    ctaLabel: row.cta_label,
    reason: row.reason ?? "",
    action,
    mode: row.mode,
    status: row.status,
    createdAt: Number(row.created_at),
    resolvedAt: row.resolved_at != null ? Number(row.resolved_at) : null,
    expiresAt: Number(row.expires_at)
  };
}

const CLAIM_SELECT = `
  SELECT c.*,
    (SELECT COUNT(*) FROM coach_claim_evidence l WHERE l.user_id = c.user_id AND l.claim_id = c.id) AS evidence_count,
    (SELECT COUNT(*) FROM coach_claim_evidence l JOIN coach_evidence e ON e.user_id = l.user_id AND e.id = l.evidence_id
      WHERE l.user_id = c.user_id AND l.claim_id = c.id AND e.alive = 1) AS live_evidence_count
  FROM coach_claims c`;

const CLAIM_PATCH_COLUMNS = {
  dimension: "dimension",
  statement: "statement",
  status: "status",
  confidence: "confidence",
  decidedBy: "decided_by",
  themes: "themes",
  relations: "relations",
  history: "history",
  lastSeen: "last_seen",
  shortTitle: "short_title"
};
const CLAIM_JSON_FIELDS = new Set(["themes", "relations", "history"]);

function mapClaim(row) {
  return {
    id: row.id,
    dimension: row.dimension,
    statement: row.statement,
    status: row.status,
    confidence: row.confidence,
    decidedBy: row.decided_by ?? null,
    provenance: row.provenance,
    themes: JSON.parse(row.themes || "[]"),
    relations: JSON.parse(row.relations || "[]"),
    shortTitle: row.short_title ?? null,
    evidenceCount: Number(row.evidence_count ?? 0),
    liveEvidenceCount: Number(row.live_evidence_count ?? 0),
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    createdAt: row.created_at,
    history: JSON.parse(row.history || "[]")
  };
}

function mapEvidence(row) {
  return { id: row.id, kind: row.kind, at: row.at ?? null, excerpt: row.excerpt, themes: JSON.parse(row.themes || "[]"), alive: row.alive === 1 };
}

function migratePersonaV1(db) {
  const flag = "persona:migrated:v1";
  if (db.query("SELECT value FROM coach_meta WHERE key = ?").get(flag))
    return;
  const rows = db.query("SELECT user_id, id, dimension, status, provenance, evidence, decided_by, created_at FROM coach_claims").all();
  for (const row of rows) {
    let legacy = [];
    try {
      legacy = JSON.parse(row.evidence || "[]");
    } catch {
      legacy = [];
    }
    for (const item of Array.isArray(legacy) ? legacy : []) {
      if (!item || typeof item.id !== "string")
        continue;
      const evidenceId = `record:${item.id}`;
      db.query(`INSERT OR IGNORE INTO coach_evidence(user_id, id, kind, at, excerpt, themes, alive, created_at)
        VALUES (?, ?, 'record', NULL, '', '[]', 1, ?)`).run(row.user_id, evidenceId, row.created_at);
      db.query("INSERT OR IGNORE INTO coach_claim_evidence(user_id, claim_id, evidence_id, added_at) VALUES (?, ?, ?, ?)").run(row.user_id, row.id, evidenceId, row.created_at);
    }
    const section = sectionFor(row.dimension) ?? "selfImage";
    const decidedBy = row.decided_by ?? (row.status === "confirmed" || row.status === "rejected" ? "user" : null);
    const provenance = row.provenance === "auto" ? "memory" : row.provenance;
    db.query("UPDATE coach_claims SET dimension = ?, decided_by = ?, provenance = ? WHERE user_id = ? AND id = ?").run(section, decidedBy, provenance, row.user_id, row.id);
  }
  db.query("INSERT INTO coach_meta(key, value) VALUES (?, ?)").run(flag, new Date().toISOString());
}
