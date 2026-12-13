import { shortTitle } from "./persona-store.js";
import { diffMirror, hashContent } from "../shared/mirror-diff.js";
import { buildPersonaMap } from "./persona-map.js";

const LAYOUT_VERSION = 1;
export function createPersonaMapSync({ db, obsidian, ownerId, vaultName = "Личность", tzOffsetMinutes = 0 }) {
  const stateKey = `persona-map:state:${ownerId}`;
  const load = () => {
    try {
      const saved = JSON.parse(db.getMeta(stateKey) ?? "null");
      if (saved && typeof saved === "object")
        return saved;
    } catch {}
    return {};
  };
  const active = () => {
    const settings = db.getSettings(ownerId);
    return settings.enabled === true && Boolean(settings.notes_consent_at) && Boolean(settings.persona_map_at);
  };
  async function once() {
    const saved = load();
    let files = { ...saved.files ?? {} };
    const pendingWrites = new Set(saved.pendingWrites ?? []);
    let graphHash = saved.graphHash ?? null;
    const save = () => db.setMeta(stateKey, JSON.stringify({ files, pendingWrites: [...pendingWrites], graphHash, layoutVersion: LAYOUT_VERSION }));
    const managed = new Set([...Object.keys(files), ...pendingWrites]);
    const claims = db.listClaims(ownerId);
    const decisions = typeof db.listDecisions === "function" ? db.listDecisions(ownerId, 30) : [];
    const weeklyBriefs = typeof db.listWeeklyBriefs === "function" ? db.listWeeklyBriefs(ownerId, 12) : [];
    const hasData = claims.length > 0 || decisions.length > 0 || weeklyBriefs.length > 0;
    if (!hasData && managed.size) {
      const vault = await obsidian.ensureVault(vaultName, { mirror: true, create: false });
      if (vault)
        for (const path of [...managed].sort())
          await obsidian.deleteFile(vault, path);
      files = {};
      pendingWrites.clear();
      graphHash = null;
      save();
      return { writes: 0, deletes: vault ? managed.size : 0 };
    }
    if (!active())
      return { skipped: "no-consent" };
    if (!hasData)
      return { writes: 0, deletes: 0 };
    for (const claim of claims) {
      if (claim.shortTitle || claim.status === "rejected")
        continue;
      claim.shortTitle = shortTitle(claim.statement);
      db.updateClaim(ownerId, claim.id, { shortTitle: claim.shortTitle });
    }
    const evidence = Object.fromEntries(claims.filter((claim) => claim.status !== "rejected").map((claim) => [claim.id, db.evidenceFor(ownerId, claim.id)]));
    const map = buildPersonaMap({ claims, evidence, themes: db.listThemes(ownerId), decisions, weeklyBriefs, tzOffsetMinutes });
    let emptyMirror = false;
    const vault = await obsidian.ensureVault(vaultName, { mirror: true, onEmptyMirror: () => {
      emptyMirror = true;
    } });
    if (emptyMirror) {
      files = {};
      pendingWrites.clear();
      graphHash = null;
    }
    const known = { ...files };
    for (const path of pendingWrites)
      known[path] = "";
    if (saved.layoutVersion !== LAYOUT_VERSION)
      for (const path of Object.keys(known))
        known[path] = "";
    const { writes, deletes } = diffMirror(known, map.files);
    if (writes.length) {
      for (const write of writes)
        pendingWrites.add(write.path);
      save();
    }
    try {
      for (const write of writes) {
        if (!active()) {
          save();
          return { skipped: "consent-changed" };
        }
        await obsidian.putFile(vault, write.path, write.content);
        files[write.path] = write.hash;
        pendingWrites.delete(write.path);
      }
      for (const path of deletes) {
        await obsidian.deleteFile(vault, path);
        delete files[path];
        pendingWrites.delete(path);
      }
      const nextGraph = hashContent(JSON.stringify(map.colorGroups));
      if (nextGraph !== graphHash) {
        try {
          await obsidian.putGraphConfig(vault, { colorGroups: map.colorGroups });
          graphHash = nextGraph;
        } catch {
          console.error("Persona map: graph colors not applied");
        }
      }
    } catch (error) {
      save();
      throw error;
    }
    save();
    return { writes: writes.length, deletes: deletes.length };
  }
  let tail = Promise.resolve();
  return {
    sync() {
      const run = tail.then(once);
      tail = run.catch(() => {});
      return run;
    }
  };
}
