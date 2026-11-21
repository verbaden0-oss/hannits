/**
 * scripts/dev_tools/coach_export_fails.ts — авто-экспорт провальных событий валидации Наставника
 * из SQLite `coach_events` (0 ПДн) в шаблоны регрессионных фикстур (#112a).
 *
 * Запуск:
 *   bun scripts/dev_tools/coach_export_fails.ts [путь_к_notifications.sqlite] [--days=14] [--out=путь.json]
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { Database } from 'bun:sqlite'

interface FailSummaryRow {
  event: string
  kind: string
  reason: string
  model: string | null
  prompt_version: number | null
  cnt: number
  last_ts: number
}

interface FailFixtureTemplate {
  id: string
  event: string
  kind: string
  reason: string
  model: string | null
  promptVersion: number | null
  count: number
  lastSeenIso: string
  todo: string
}

const args = process.argv.slice(2)
const dbPath = resolve(
  args.find((a) => !a.startsWith('--')) ??
    process.env.TELEGRAM_DATA_PATH ??
    '.local/telegram/notifications.sqlite',
)
const daysArg = args.find((a) => a.startsWith('--days='))?.slice(7)
const days = Math.max(1, Number(daysArg) || 14)
const outArg = args.find((a) => a.startsWith('--out='))?.slice(6)

if (!existsSync(dbPath)) {
  console.log(`БД не найдена (${dbPath}) — провалов для экспорта нет.`)
  process.exit(0)
}

const db = new Database(dbPath, { readonly: true, strict: true })
const hasEventsTable = db
  .query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='coach_events'")
  .get()

if (!hasEventsTable) {
  console.log('Таблица coach_events ещё не создана.')
  db.close()
  process.exit(0)
}

const sinceTs = Date.now() - days * 86400_000
const rows = db
  .query(
    `SELECT event, kind, COALESCE(reason, 'unknown') AS reason, model, prompt_version,
            COUNT(*) AS cnt, MAX(ts) AS last_ts
       FROM coach_events
      WHERE ts >= ? AND (event LIKE '%fail%' OR event LIKE '%fallback%')
      GROUP BY event, kind, reason, model, prompt_version
      ORDER BY cnt DESC, last_ts DESC`,
  )
  .all(sinceTs) as FailSummaryRow[]

db.close()

const templates: FailFixtureTemplate[] = rows.map((r, i) => ({
  id: `regression_${r.kind}_${r.reason.replace(/[^a-z0-9_-]+/gi, '_')}_${i + 1}`,
  event: r.event,
  kind: r.kind,
  reason: r.reason,
  model: r.model,
  promptVersion: r.prompt_version,
  count: r.cnt,
  lastSeenIso: new Date(r.last_ts).toISOString(),
  todo: 'Добавить синтетический бриф без ПДн, воспроизводящий причину отказа, в scripts/dev_tools/coach_fixtures/',
}))

console.log(`Найдено уникальных шаблонов отказов за ${days} дн.: ${templates.length}`)
for (const t of templates) {
  console.log(`- [${t.count}x] ${t.event} (${t.kind}): reason=${t.reason} (last: ${t.lastSeenIso})`)
}

if (outArg) {
  const outPath = resolve(outArg)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), days, items: templates }, null, 2))
  console.log(`Экспортировано в ${outPath}`)
}
