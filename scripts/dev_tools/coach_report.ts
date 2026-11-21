/**
 * scripts/dev_tools/coach_report.ts — отчёт по телеметрии Наставника V2/V3 (#108).
 * Читает только обезличенные агрегаты из coach_usage и coach_events (0 ПДн).
 * Запуск:
 *   bun scripts/dev_tools/coach_report.ts [--days=7] [--db=.local/telegram/notifications.sqlite]
 */

import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const daysArg = process.argv.find((a) => a.startsWith('--days='))?.slice(7)
const days = Math.max(1, Number(daysArg) || 7)
const dbArg = process.argv.find((a) => a.startsWith('--db='))?.slice(5) ?? '.local/telegram/notifications.sqlite'
const dbPath = resolve(dbArg)

if (!existsSync(dbPath)) {
  console.log(`БД не найдена: ${dbPath}`)
  process.exit(0)
}

const db = new Database(dbPath, { readonly: true })
const nowMs = Date.now()
const sinceMs = nowMs - days * 86_400_000
const sinceDay = new Date(sinceMs).toISOString().slice(0, 10)

interface UsageRow {
  kind: string
  model: string
  calls: number
  failures: number
  hit_tokens: number
  miss_tokens: number
  out_tokens: number
  usd: number
}

interface ReasonRow {
  reason: string
  cnt: number
}

interface LeverRow {
  lever: string
  shown: number
  acted: number
  completed: number
  dismissed: number
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p))
  return sorted[idx] ?? 0
}

console.log(`=== Отчёт Наставника за последние ${days} дн. (с ${sinceDay}) ===\n`)

const usageRows = db.query(`
  SELECT kind, model, SUM(calls) as calls, SUM(failures) as failures,
         SUM(hit_tokens) as hit_tokens, SUM(miss_tokens) as miss_tokens,
         SUM(out_tokens) as out_tokens, SUM(usd) as usd
  FROM coach_usage
  WHERE day >= ?
  GROUP BY kind, model
  ORDER BY calls DESC
`).all(sinceDay) as UsageRow[]

console.log('1. Использование DeepSeek и кэш-хит:')
if (usageRows.length === 0) {
  console.log('   Данных пока нет.')
} else {
  let totalUsd = 0
  for (const r of usageRows) {
    totalUsd += r.usd
    const failPct = r.calls > 0 ? Math.round((r.failures / r.calls) * 100) : 0
    const promptTotal = r.hit_tokens + r.miss_tokens
    const cachePct = promptTotal > 0 ? Math.round((r.hit_tokens / promptTotal) * 100) : 0
    console.log(
      `   ${r.kind.padEnd(10)} | ${r.model.padEnd(16)} | вызовов: ${String(r.calls).padStart(4)} | сбоев: ${String(r.failures).padStart(3)} (${failPct}%) | KV-кэш: ${cachePct}% | $${r.usd.toFixed(5)}`,
    )
  }
  console.log(`   Итого USD за период: $${totalUsd.toFixed(5)}`)
}

const hasEvents = Boolean(
  db.query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='coach_events'").get(),
)

if (!hasEvents) {
  console.log('\nТаблица coach_events ещё не создана.')
  db.close()
  process.exit(0)
}

console.log('\n2. Латентность (ms) и попадания в SQLite-кэш:')
const latencyRows = db.query(`
  SELECT kind, latency_ms FROM coach_events
  WHERE ts >= ? AND latency_ms IS NOT NULL AND latency_ms > 0
  ORDER BY kind, latency_ms ASC
`).all(sinceMs) as { kind: string; latency_ms: number }[]

const byKind = new Map<string, number[]>()
for (const row of latencyRows) {
  const list = byKind.get(row.kind) ?? []
  list.push(row.latency_ms)
  byKind.set(row.kind, list)
}
if (byKind.size === 0) {
  console.log('   Замеров задержки пока нет.')
} else {
  for (const [kind, vals] of byKind.entries()) {
    console.log(`   ${kind.padEnd(10)} | n=${vals.length} | p50=${percentile(vals, 0.5)} ms | p95=${percentile(vals, 0.95)} ms`)
  }
}

console.log('\n3. Топ причин отказов валидатора / fallback:')
const reasonRows = db.query(`
  SELECT reason, COUNT(*) as cnt FROM coach_events
  WHERE ts >= ? AND reason IS NOT NULL
  GROUP BY reason
  ORDER BY cnt DESC
  LIMIT 10
`).all(sinceMs) as ReasonRow[]
if (reasonRows.length === 0) {
  console.log('   Отказов за период нет.')
} else {
  for (const r of reasonRows) {
    console.log(`   ${r.reason.padEnd(28)} : ${r.cnt}`)
  }
}

console.log('\n4. Воронка конверсии рычагов:')
const leverRows = db.query(`
  SELECT
    lever,
    SUM(CASE WHEN event = 'nudge_shown' THEN 1 ELSE 0 END) as shown,
    SUM(CASE WHEN event = 'nudge_action' THEN 1 ELSE 0 END) as acted,
    SUM(CASE WHEN event = 'nudge_outcome' AND outcome = 'completed_1h' THEN 1 ELSE 0 END) as completed,
    SUM(CASE WHEN event = 'nudge_dismissed' THEN 1 ELSE 0 END) as dismissed
  FROM coach_events
  WHERE ts >= ? AND lever IS NOT NULL
  GROUP BY lever
  ORDER BY shown DESC
`).all(sinceMs) as LeverRow[]

if (leverRows.length === 0) {
  console.log('   Показов рычагов пока нет.')
} else {
  console.log('   Рычаг               | Показы | Клики | За 1 ч | Скрыто | Конверсия')
  console.log('   --------------------+--------+-------+--------+--------+----------')
  for (const r of leverRows) {
    const wins = r.acted + r.completed
    const conv = r.shown > 0 ? Math.round((wins / r.shown) * 100) : 0
    console.log(
      `   ${r.lever.padEnd(19)} | ${String(r.shown).padStart(6)} | ${String(r.acted).padStart(5)} | ${String(r.completed).padStart(6)} | ${String(r.dismissed).padStart(6)} | ${conv}%`,
    )
  }
}

db.close()
