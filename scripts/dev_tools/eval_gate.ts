/**
 * eval_gate.ts — автоматический контур приёмки Stride (без запуска браузеров).
 *
 *   bun scripts/dev_tools/eval_gate.ts                 аудит → тесты → сборка → PWA-сборка → живой сайт
 *   bun scripts/dev_tools/eval_gate.ts --only=audit,unit,build,pwa,live
 *   bun scripts/dev_tools/eval_gate.ts --skip-build    проверить уже собранный dist
 *   bun scripts/dev_tools/eval_gate.ts --no-live       без сети
 *   bun scripts/dev_tools/eval_gate.ts --strict        долг аудита тоже валит гейт
 *
 * Интерфейс (375 px, темы, касания ≥ 44, офлайн) проверяется во встроенной панели браузера Claude
 * по скиллу ios-pwa-verification (/eval-pwa): headless-браузеры на этом ПК не работают
 * (политика Chrome/Edge запрещает отладку, сборки Playwright падают с системным окном).
 *
 * Отчёт: scripts/dev_tools/.out/eval-report.json. Код выхода 1, если хоть одна ступень не прошла.
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runAudit } from './audit_stride'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DIST = join(ROOT, 'dist')
const OUT = join(ROOT, 'scripts', 'dev_tools', '.out')
const SITE = 'https://hannits.duckdns.org'
const NEIGHBOR = 'https://ccpptt.duckdns.org/'
const STEPS = ['audit', 'unit', 'build', 'pwa', 'live'] as const
type Step = (typeof STEPS)[number]

interface StepResult {
  step: Step
  ok: boolean
  summary: string
  details: string[]
  ms: number
}

const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '')

function run(cmd: string, args: string[]): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    const child = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    child.stdout.on('data', (d: Buffer) => (out += d.toString()))
    child.stderr.on('data', (d: Buffer) => (out += d.toString()))
    child.on('error', (e) => done({ code: 1, out: `${out}\n${e.message}` }))
    child.on('close', (code) => done({ code: code ?? 1, out: stripAnsi(out) }))
  })
}

const tail = (out: string, n: number) => out.trim().split('\n').slice(-n).map((l) => l.trimEnd())

// ───────────── ступени ─────────────

function stepAudit(strict: boolean): Omit<StepResult, 'ms'> {
  const r = runAudit()
  const byTask = new Map<string, number>()
  for (const f of r.findings.filter((x) => x.severity === 'debt')) {
    const task = /^(px-arbitrary|raw-color|inline-size|press-scale|css-raw-value)$/.test(f.rule) ? '#61' : f.rule === 'todo' ? 'прочее' : '#62'
    byTask.set(task, (byTask.get(task) ?? 0) + 1)
  }
  const debt = [...byTask].map(([t, n]) => `${t}: ${n}`).join(', ')
  const errors = r.findings.filter((f) => f.severity === 'error').map((f) => `${f.file}:${f.line} [${f.rule}] ${f.text}`)
  return {
    step: 'audit',
    ok: r.errors === 0 && (!strict || r.debt === 0),
    summary: `ошибок ${r.errors} · долг ${r.debt}${debt ? ` (${debt})` : ''}`,
    details: errors,
  }
}

async function stepUnit(): Promise<Omit<StepResult, 'ms'>> {
  const { code, out } = await run('bun', ['run', 'test'])
  const tests = /Tests\s+(.+?)\s*$/m.exec(out)?.[1] ?? '?'
  return { step: 'unit', ok: code === 0, summary: tests, details: code === 0 ? [] : tail(out, 30) }
}

async function stepBuild(): Promise<Omit<StepResult, 'ms'>> {
  const { code, out } = await run('bun', ['run', 'build'])
  const precache = /precache\s+(\d+ entries \([^)]+\))/.exec(out)?.[1] ?? '?'
  const main = /dist\/assets\/(index-[\w-]+\.js)\s+([\d.]+ kB)/.exec(out)
  return {
    step: 'build',
    ok: code === 0,
    summary: `precache ${precache}${main ? ` · основной чанк ${main[2]}` : ''}`,
    details: code === 0 ? [] : tail(out, 30),
  }
}

/** Ширина и высота PNG из заголовка IHDR. */
function pngSize(file: string): [number, number] | null {
  const b = readFileSync(file)
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

function stepPwa(): Omit<StepResult, 'ms'> {
  const problems: string[] = []
  const check = (ok: boolean, msg: string) => {
    if (!ok) problems.push(msg)
  }
  if (!existsSync(DIST)) return { step: 'pwa', ok: false, summary: 'нет dist — сначала сборка', details: [] }

  const html = readFileSync(join(DIST, 'index.html'), 'utf8')
  check(/name="viewport"[^>]*viewport-fit=cover/.test(html), 'index.html: viewport без viewport-fit=cover (safe-area не работает)')
  check(/name="theme-color"[^>]*prefers-color-scheme: light/.test(html) && /name="theme-color"[^>]*prefers-color-scheme: dark/.test(html), 'index.html: нет theme-color для светлой и тёмной темы')
  check(/rel="apple-touch-icon"/.test(html), 'index.html: нет apple-touch-icon')
  check(/name="description"/.test(html), 'index.html: нет meta description')
  check(/<html lang="ru"/.test(html), 'index.html: lang не ru')

  const manifestRaw: unknown = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'))
  const m = typeof manifestRaw === 'object' && manifestRaw !== null ? (manifestRaw as Record<string, unknown>) : {}
  check(typeof m.name === 'string' && typeof m.short_name === 'string', 'manifest: нет name/short_name')
  check(m.display === 'standalone', 'manifest: display не standalone')
  check(m.start_url === '/', 'manifest: start_url не «/»')
  const icons = Array.isArray(m.icons) ? m.icons.filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null) : []
  for (const want of ['192x192', '512x512']) check(icons.some((i) => i.sizes === want), `manifest: нет иконки ${want}`)
  check(icons.some((i) => typeof i.purpose === 'string' && i.purpose.includes('maskable')), 'manifest: нет maskable-иконки')
  for (const icon of icons) {
    const src = typeof icon.src === 'string' ? join(DIST, icon.src) : ''
    const size = src && existsSync(src) ? pngSize(src) : null
    const want = typeof icon.sizes === 'string' ? icon.sizes.split('x').map(Number) : []
    check(size !== null && size[0] === want[0] && size[1] === want[1], `иконка ${String(icon.src)}: файл не найден или размер не ${String(icon.sizes)}`)
  }
  const touch = join(DIST, 'icons', 'icon-180.png')
  const t = existsSync(touch) ? pngSize(touch) : null
  check(t !== null && t[0] === 180, 'apple-touch-icon 180×180 не найден')

  const sw = existsSync(join(DIST, 'sw.js')) ? readFileSync(join(DIST, 'sw.js'), 'utf8') : ''
  check(sw.includes('index.html'), 'sw.js: index.html не в precache — офлайн-запуск сломается')
  check(sw.includes('sw-notify.js'), 'sw.js: не подключён sw-notify.js (клик по уведомлению)')
  const assets = readdirSync(join(DIST, 'assets'))
  const missing = assets.filter((a) => /\.(js|css)$/.test(a) && !sw.includes(a))
  check(missing.length === 0, `sw.js: не в precache: ${missing.join(', ')}`)

  return { step: 'pwa', ok: problems.length === 0, summary: problems.length === 0 ? 'манифест, иконки, мета-теги, precache — в порядке' : `замечаний ${problems.length}`, details: problems }
}

async function stepLive(): Promise<Omit<StepResult, 'ms'>> {
  const problems: string[] = []
  const notes: string[] = []
  const get = async (url: string) => {
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) })
      return { status: r.status, type: r.headers.get('content-type') ?? '', cache: r.headers.get('cache-control') ?? '', body: await r.text() }
    } catch (e) {
      return { status: 0, type: '', cache: '', body: e instanceof Error ? e.message : String(e) }
    }
  }
  for (const path of ['/', '/today', '/path', '/progress', '/profile', '/onboarding']) {
    const r = await get(SITE + path)
    if (r.status !== 200 || !r.body.includes('<div id="root">')) problems.push(`${path}: ${r.status} — SPA-фоллбэк не отдаёт приложение`)
  }
  const sw = await get(`${SITE}/sw.js`)
  if (sw.status !== 200 || !sw.cache.includes('no-cache')) problems.push(`/sw.js: ${sw.status}, Cache-Control «${sw.cache}» (нужен no-cache)`)
  const manifest = await get(`${SITE}/manifest.webmanifest`)
  if (manifest.status !== 200 || !manifest.type.includes('manifest+json')) problems.push(`manifest: ${manifest.status}, ${manifest.type}`)
  // Сервер синхронизации: живой, а админ-API и панель снаружи закрыты.
  const health = await get(`${SITE}/api/health`)
  if (health.status !== 200 || !health.body.includes('healthy')) problems.push(`/api/health: ${health.status} — сервер синхронизации не отвечает`)
  for (const closed of ['/api/collections/_superusers/auth-with-password', '/api/settings', '/_/']) {
    const r = await get(SITE + closed)
    if (r.status !== 404) problems.push(`${closed}: ${r.status} — должен быть закрыт (404)`)
  }
  const anon = await get(`${SITE}/api/collections/stride_records/records`)
  if (!anon.body.includes('"totalItems":0')) problems.push('записи синхронизации видны без входа')

  const neighbor = await get(NEIGHBOR)
  if (neighbor.status !== 200) problems.push(`соседний сервис ${NEIGHBOR}: ${neighbor.status} — проверить, не задел ли его деплой`)

  // Совпадает ли выложенная сборка с локальной (только сведения, не ошибка).
  const home = await get(`${SITE}/`)
  const liveBundle = /assets\/(index-[\w-]+\.js)/.exec(home.body)?.[1]
  const localHtml = existsSync(join(DIST, 'index.html')) ? readFileSync(join(DIST, 'index.html'), 'utf8') : ''
  const localBundle = /assets\/(index-[\w-]+\.js)/.exec(localHtml)?.[1]
  if (liveBundle && localBundle) notes.push(liveBundle === localBundle ? 'на сайте та же сборка, что в dist' : `на сайте другая сборка (${liveBundle}), локально ${localBundle} — не выложено`)

  return { step: 'live', ok: problems.length === 0, summary: problems.length === 0 ? `сайт и соседний сервис отвечают · ${notes.join('')}` : `замечаний ${problems.length}`, details: problems }
}

// ───────────── запуск ─────────────

async function main(): Promise<number> {
  const args = process.argv.slice(2)
  const onlyArg = args.find((a) => a.startsWith('--only='))
  let steps: Step[] = onlyArg ? STEPS.filter((s) => onlyArg.slice('--only='.length).split(',').includes(s)) : [...STEPS]
  if (args.includes('--skip-build')) steps = steps.filter((s) => s !== 'build')
  if (args.includes('--no-live')) steps = steps.filter((s) => s !== 'live')
  const strict = args.includes('--strict')

  const results: StepResult[] = []
  for (const step of steps) {
    const started = Date.now()
    process.stdout.write(`… ${step}\r`)
    const r =
      step === 'audit' ? stepAudit(strict) : step === 'unit' ? await stepUnit() : step === 'build' ? await stepBuild() : step === 'pwa' ? stepPwa() : await stepLive()
    results.push({ ...r, ms: Date.now() - started })
    const res = results[results.length - 1]
    console.log(`${res.ok ? '✓' : '✗'} ${res.step.padEnd(6)} ${res.summary}  (${(res.ms / 1000).toFixed(1)} с)`)
    for (const d of res.details.slice(0, 40)) console.log(`    ${d}`)
  }

  const failed = results.filter((r) => !r.ok)
  console.log('')
  console.log(failed.length === 0 ? 'ГЕЙТ ПРОЙДЕН' : `ГЕЙТ НЕ ПРОЙДЕН: ${failed.map((r) => r.step).join(', ')}`)
  console.log('Интерфейс (375 px, светлая/тёмная, касания ≥ 44, офлайн) — /eval-pwa во встроенной панели браузера.')

  mkdirSync(OUT, { recursive: true })
  writeFileSync(join(OUT, 'eval-report.json'), JSON.stringify({ at: new Date().toISOString(), strict, results }, null, 2))
  return failed.length === 0 ? 0 : 1
}

process.exit(await main())
