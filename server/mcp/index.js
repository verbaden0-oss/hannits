import { resolve, dirname } from "path";
import { mkdirSync, existsSync } from "fs";
import { Database } from "bun:sqlite";
import { createInterface } from "readline";
import { openCoachDb } from "../coach/db.js";
import { createObsidianClient } from "../shared/obsidian-client.js";
import { createConfiguredReader } from "../coach/personal-config.js";
import { createPersonaMapSync } from "../coach/persona-map-sync.js";
import { createStrideMcp } from "./stride-mcp.js";
import { openVaultIndex } from "./vault-index.js";
import { createWikiCommit } from "./wiki-git.js";

function parseTzOffset(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 180;
}

const vaultsDir = resolve(process.env.VAULTS_DIR || "/opt/obsidian/vaults");
const indexPath = resolve(process.env.MCP_INDEX_PATH || "/srv/stride/mcp/vault-index.sqlite");
mkdirSync(dirname(indexPath), { recursive: true });
const indexRawDb = new Database(indexPath, { create: true });
indexRawDb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
const vaultIndex = openVaultIndex(indexRawDb);
let coachDb = null;
const coachDbPath = resolve(process.env.TELEGRAM_DATA_PATH || "/srv/stride/telegram/data/notifications.sqlite");
if (existsSync(coachDbPath)) {
  try {
    const rawCoach = new Database(coachDbPath, { create: false });
    rawCoach.exec("PRAGMA busy_timeout = 5000;");
    coachDb = openCoachDb(rawCoach);
  } catch (err) {
    console.error("[stride-mcp] failed to open coach db:", err instanceof Error ? err.message : err);
  }
}

const ownerId = process.env.COACH_NOTES_OWNER_ID?.trim() || null;
const tzOffsetMinutes = parseTzOffset(process.env.STRIDE_TZ_OFFSET_MIN);
const reader = createConfiguredReader(process.env);
let personaSync = null;
if (coachDb && ownerId && process.env.PERSONA_TOKEN && process.env.OBSIDIAN_URL) {
  try {
    personaSync = createPersonaMapSync({
      db: coachDb,
      obsidian: createObsidianClient({ baseUrl: process.env.OBSIDIAN_URL, token: process.env.PERSONA_TOKEN }),
      ownerId,
      vaultName: process.env.PERSONA_VAULT || "Личность",
      tzOffsetMinutes
    });
  } catch {
    personaSync = null;
  }
}

const mcp = createStrideMcp({
  coachDb,
  vaultIndex,
  vaultsDir,
  ownerId,
  reader,
  onPersonaChange: () => personaSync?.sync(),
  gitCommit: createWikiCommit(vaultsDir),
  tzOffsetMinutes
});

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed)
    return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}
`);
    return;
  }
  const reply = await mcp.handleMessage(parsed);
  if (reply) {
    process.stdout.write(`${JSON.stringify(reply)}
`);
  }
});
