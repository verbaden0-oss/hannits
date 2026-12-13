import { createOwnerRecordsReader } from "../shared/owner-records.js";
import { createObsidianClient } from "../shared/obsidian-client.js";
import { createPersonalContext } from "./personal-context.js";

export function createConfiguredReader(env) {
  const ownerId = env.COACH_NOTES_OWNER_ID?.trim();
  if (!ownerId || !env.BRIDGE_EMAIL || !env.BRIDGE_PASSWORD)
    return null;
  if (env.STRIDE_OWNER_ID && env.STRIDE_OWNER_ID !== ownerId)
    return null;
  try {
    return createOwnerRecordsReader({ pocketbaseUrl: env.POCKETBASE_URL || "http://127.0.0.1:8090", email: env.BRIDGE_EMAIL, password: env.BRIDGE_PASSWORD, ownerId });
  } catch {
    return null;
  }
}

export function configuredPersonalContext(env, db) {
  const ownerId = env.COACH_NOTES_OWNER_ID?.trim();
  if (!ownerId || !env.OBSIDIAN_URL || !env.COACH_TOKEN)
    return null;
  try {
    const reader = createConfiguredReader(env);
    if (!reader)
      return null;
    const obsidian = createObsidianClient({ baseUrl: env.OBSIDIAN_URL, token: env.COACH_TOKEN });
    const notesVaults = env.COACH_NOTES_VAULTS?.trim() ? env.COACH_NOTES_VAULTS.split(",").map((s) => s.trim()).filter(Boolean) : null;
    return createPersonalContext({ ownerId, reader, obsidian, db, notesVaults });
  } catch {
    console.warn("[coach] personal context disabled: invalid configuration");
    return null;
  }
}
