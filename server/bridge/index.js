import { open, mkdir, rename, rm } from "fs/promises";
import { dirname } from "path";
import { randomUUID } from "crypto";
import { createOwnerRecordsReader } from "../shared/owner-records.js";
import { createObsidianClient, ObsidianError } from "../shared/obsidian-client.js";
import { runBridgeCycle } from "./run.js";

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`[bridge] missing env ${name}`);
    process.exit(2);
  }
  return value;
}

const once = process.argv.includes("--once");
const forceReconcile = process.argv.includes("--repair");
if (forceReconcile && !once) {
  console.error("[bridge] --repair requires --once");
  process.exit(2);
}

const interval = Math.max(10, Number(process.env.BRIDGE_INTERVAL_S) || 60) * 1000;
const statePath = process.env.BRIDGE_STATE_FILE || "/srv/stride/bridge/data/state.json";
const MAX_BACKOFF_MS = 15 * 60 * 1000;
let reader;
let obsidian;
try {
  reader = createOwnerRecordsReader({
    pocketbaseUrl: process.env.POCKETBASE_URL || "http://127.0.0.1:8090",
    email: required("BRIDGE_EMAIL"),
    password: required("BRIDGE_PASSWORD"),
    ownerId: required("STRIDE_OWNER_ID")
  });
  obsidian = createObsidianClient({ baseUrl: required("OBSIDIAN_URL"), token: required("BRIDGE_TOKEN") });
} catch {
  console.error("[bridge] invalid configuration");
  process.exit(2);
}

const state = {
  async load() {
    let file;
    try {
      file = await open(statePath, "r");
    } catch (e) {
      if (e.code !== "ENOENT")
        throw e;
      return { cursor: "", files: {} };
    }
    try {
      if (true) {
        const { mode } = await file.stat();
        if (mode & 63)
          await file.chmod(mode & 384);
      }
      return JSON.parse(await file.readFile("utf8"));
    } finally {
      await file.close();
    }
  },
  async save(next) {
    await mkdir(dirname(statePath), { recursive: true, mode: 448 });
    const tmp = `${statePath}.${randomUUID()}.tmp`;
    const file = await open(tmp, "wx", 384);
    try {
      try {
        await file.writeFile(JSON.stringify(next));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(tmp, statePath);
      if (true) {
        const dir = await open(dirname(statePath), "r");
        try {
          await dir.sync();
        } finally {
          await dir.close();
        }
      }
    } catch (e) {
      await rm(tmp, { force: true });
      throw e;
    }
  }
};

let failures = 0;
async function loop() {
  try {
    const result = await runBridgeCycle({ reader, obsidian, state, forceReconcile });
    if (!result.skipped)
      console.log(`[bridge] synced: ${result.writes} written, ${result.deletes} deleted`);
    failures = 0;
  } catch (e) {
    failures++;
    const category = e instanceof ObsidianError && Number.isInteger(e.status) && e.status >= 0 && e.status <= 599 ? `obsidian status=${e.status}` : "bridge_error";
    console.error(`[bridge] cycle failed (${failures}): ${category}`);
  }
  if (once) {
    process.exitCode = failures ? 1 : 0;
    return;
  }
  const delay = failures === 0 ? interval : Math.min(MAX_BACKOFF_MS, interval * 2 ** Math.min(failures, 10));
  setTimeout(loop, delay);
}

console.log(`[bridge] started, interval ${interval / 1000}s`);
loop();
