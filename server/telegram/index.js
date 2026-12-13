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
import { createObsidianClient } from '../shared/obsidian-client.js';
import { createConfiguredReader, configuredPersonalContext } from '../coach/personal-config.js';
import { createPersonaMapSync } from '../coach/persona-map-sync.js';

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
  defaultReasoningEffort: process.env.COACH_REASONING_EFFORT || "high",
  onCircuitOpen: () => coachAlerts.notifyCircuitOpen(),
}) : null
const claimsReader = coachEnabled ? createConfiguredReader(process.env) : null;
const agentObsidian = coachEnabled && process.env.OBSIDIAN_URL && process.env.COACH_TOKEN ? createObsidianClient({ baseUrl: process.env.OBSIDIAN_URL, token: process.env.COACH_TOKEN }) : null;
const agentNotesVaults = process.env.COACH_NOTES_VAULTS?.trim() ? process.env.COACH_NOTES_VAULTS.split(",").map((s) => s.trim()).filter(Boolean) : null;
const ownerTzOffsetMin = parseTzOffset(process.env.STRIDE_TZ_OFFSET_MIN);
let personaMap = null;

if (process.env.PERSONA_TOKEN && process.env.OBSIDIAN_URL && process.env.COACH_NOTES_OWNER_ID) {
  try {
    personaMap = createPersonaMapSync({
      db: coachDb,
      obsidian: createObsidianClient({ baseUrl: process.env.OBSIDIAN_URL, token: process.env.PERSONA_TOKEN }),
      ownerId: process.env.COACH_NOTES_OWNER_ID,
      vaultName: process.env.PERSONA_VAULT || "Личность",
      tzOffsetMinutes: parseTzOffset(process.env.STRIDE_TZ_OFFSET_MIN)
    });
  } catch {
    console.error("Persona map: invalid configuration");
  }
}

const syncPersonaMap = () => personaMap?.sync().then((result) => {
  if (result?.writes || result?.deletes)
    console.log(`[persona-map] ${result.writes} written, ${result.deletes} deleted`);
});
const journalObsidian = process.env.JOURNAL_TOKEN && process.env.OBSIDIAN_URL ? createObsidianClient({ baseUrl: process.env.OBSIDIAN_URL, token: process.env.JOURNAL_TOKEN }) : null;
const journalOwnerId = process.env.COACH_NOTES_OWNER_ID || process.env.STRIDE_OWNER_ID || null;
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
  personalContext: coachEnabled ? configuredPersonalContext(process.env, coachDb) : null,
  claimsContext: claimsReader ? { ownerId: process.env.COACH_NOTES_OWNER_ID, reader: claimsReader, tzOffsetMinutes: ownerTzOffsetMin } : null,
  agentContext: claimsReader ? {
    ownerId: process.env.COACH_NOTES_OWNER_ID,
    reader: claimsReader,
    obsidian: agentObsidian,
    notesVaults: agentNotesVaults,
    tzOffsetMinutes: ownerTzOffsetMin
  } : null,
  journalObsidian,
  journalOwnerId,
  onPersonaChange: syncPersonaMap,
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
      try { srv.timeout(request, 130) } catch { /* ignore if not supported */ }
    }
    return service.handle(request, srv)
  },
})
console.log(`Telegram notification service listening on ${server.port}. Credentials are server-only.`)
// No Telegram requests before a signed-in user explicitly starts connecting.
const poll = setInterval(() => void service.pollUpdates(), 3000)
const schedule = setInterval(() => void service.runNotifications().catch(() => console.error('Telegram scheduler: storage-error')), 60_000)

const claimsSchedule = setInterval(() => {
  coach.sweepClaims().then((result) => {
    if (result?.created || result?.reinforced)
      console.log(`[claims] ${result.created ?? 0} new, ${result.reinforced ?? 0} reinforced`);
  }).catch(() => console.error("Claims sweep: failed")).then(() => syncPersonaMap()).catch(() => console.error("Persona map: sync failed"));
}, 20 * 60000);

const agentSchedule = setInterval(() => {
  coach.runAgentTick().then((result) => {
    if (result?.ok)
      console.log(`[agent-core] surface=${result.surfaceKind} instruments=${result.instrumentsCount}`);
  }).catch(() => console.error("Agent Core tick: failed"));
}, 10 * 60000);

const retryJournal = () => coach.retryJournalSync().then((result) => {
  if (result.synced || result.failed)
    console.log(`[journal] retry: ${result.synced} synced, ${result.failed} failed`);
}).catch(() => console.error("Journal retry: failed"));
const journalSchedule = setInterval(retryJournal, 60000);
retryJournal();
Promise.resolve(syncPersonaMap()).catch(() => console.error("Persona map: sync failed"));
function stop() {
  clearInterval(poll)
  clearInterval(schedule)
  clearInterval(claimsSchedule);
  clearInterval(agentSchedule);
  clearInterval(journalSchedule);
  server.stop()
  // Pending callbacks finish naturally; do not close the DB while a fetch is in flight.
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)

function parseTzOffset(raw) {
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isFinite(value) && Math.abs(value) <= 840 ? value : 180;
}
