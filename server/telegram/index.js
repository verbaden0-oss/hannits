import { resolve } from 'node:path'
import { chmodSync } from 'node:fs'
import { openStore } from './store.js'
import { tokenVault } from './security.js'
import { pocketbaseApi, telegramApi } from './transport.js'
import { createService } from './service.js'
import { openCoachDb } from '../coach/db.js'
import { createDeepSeek } from '../coach/deepseek.js'
import { createCoachRoutes } from '../coach/routes.js'
import { createCoachAlerts } from '../coach/alerts.js'
import pkg from '../../package.json' with { type: 'json' }

process.umask(0o077)
const token = process.env.TELEGRAM_BOT_TOKEN
const secret = process.env.SESSION_SECRET
if (!secret || secret.length < 32) {
  console.error('Telegram service needs SESSION_SECRET with at least 32 characters.')
  process.exit(1)
}
const path = resolve(process.env.TELEGRAM_DATA_PATH ?? '.local/telegram/notifications.sqlite')
const store = openStore(path)
chmodSync(path, 0o600)
const vapid = (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) ? {
  publicKey: process.env.VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT ?? 'mailto:admin@hannits.duckdns.org',
} : null

const telegramClient = telegramApi(token ?? '')
const coachAlerts = createCoachAlerts({
  telegram: token ? telegramClient : null,
  store,
  chatId: process.env.COACH_ALERT_CHAT_ID || null,
})

const coachDb = openCoachDb(store.rawDb)
const coachApiKey = process.env.DEEPSEEK_API_KEY
const coachEnabled = (process.env.COACH_ENABLED === '1' || process.env.COACH_ENABLED === 'true') && Boolean(coachApiKey)
const coachDeepseek = coachApiKey ? createDeepSeek({
  apiKey: coachApiKey,
  baseUrl: process.env.COACH_BASE_URL ?? 'https://api.deepseek.com',
  onCircuitOpen: () => coachAlerts.notifyCircuitOpen(),
}) : null
const coach = createCoachRoutes({
  db: coachDb,
  deepseek: coachDeepseek,
  enabled: coachEnabled,
  models: {
    fast: process.env.COACH_MODEL_FAST ?? 'deepseek-flash',
    deep: process.env.COACH_MODEL_DEEP ?? 'deepseek-v4-pro',
  },
  limitsConfig: {
    dailyLimit: Number(process.env.COACH_DAILY_LIMIT ?? 5000),
    budgetUsd: Number(process.env.COACH_BUDGET_USD ?? 30),
  },
  alerts: coachAlerts,
})

const service = createService({
  store, vault: tokenVault(secret),
  pocketbase: pocketbaseApi(process.env.POCKETBASE_URL ?? 'http://127.0.0.1:8090'),
  telegram: telegramClient, configured: Boolean(token),
  vapid,
  coach,
  version: pkg.version,
})
const server = Bun.serve({
  hostname: process.argv.includes('--public') ? '0.0.0.0' : '127.0.0.1', port: Number(process.env.TELEGRAM_PORT ?? 8099),
  maxRequestBodySize: 64 * 1024, development: false,
  fetch(request, srv) {
    if (request.url.includes('/api/telegram/coach/')) {
      try { srv.timeout(request, 45) } catch { /* ignore if not supported */ }
    }
    return service.handle(request, srv)
  },
})
console.log(`Telegram notification service listening on ${server.port}. Credentials are server-only.`)
// No Telegram requests before a signed-in user explicitly starts connecting.
const poll = setInterval(() => void service.pollUpdates(), 3000)
const schedule = setInterval(() => void service.runNotifications().catch(() => console.error('Telegram scheduler: storage-error')), 60_000)
function stop() {
  clearInterval(poll)
  clearInterval(schedule)
  server.stop()
  // Pending callbacks finish naturally; do not close the DB while a fetch is in flight.
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
