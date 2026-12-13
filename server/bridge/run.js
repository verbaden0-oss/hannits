import { diffMirror } from "../shared/mirror-diff.js";
import { buildMirror } from "./layout.js";

const LAYOUT_VERSION = 1;
export async function runBridgeCycle({ reader, obsidian, state, vaultName = "Stride", forceReconcile = false }) {
  const saved = await state.load();
  const cursor = typeof saved?.cursor === "string" ? saved.cursor : "";
  let files = { ...saved?.files ?? {} };
  const pendingWrites = new Set(saved?.pendingWrites ?? []);
  const checkpoint = () => state.save({ cursor, files, pending: true, pendingWrites: [...pendingWrites] });
  const skipped = { writes: 0, deletes: 0, skipped: true };
  const owner = await reader.ownerStatus();
  if (owner !== "present" && owner !== "absent")
    return skipped;
  if (owner === "absent") {
    const managed = new Set([...Object.keys(files), ...pendingWrites]);
    if (!managed.size && !cursor && !saved?.pending)
      return skipped;
    if (managed.size) {
      const vault = await obsidian.ensureVault(vaultName, { mirror: true, create: false });
      if (!vault)
        return skipped;
      for (const path of managed)
        await obsidian.deleteFile(vault, path);
    }
    await state.save({ cursor: "", files: {}, layoutVersion: LAYOUT_VERSION });
    return managed.size ? { writes: 0, deletes: managed.size, skipped: false } : skipped;
  }
  let emptyMirror = false;
  const vault = await obsidian.ensureVault(vaultName, { mirror: true, onEmptyMirror: () => {
    emptyMirror = true;
  } });
  if (emptyMirror && !forceReconcile && (Object.keys(files).length || pendingWrites.size)) {
    files = {};
    pendingWrites.clear();
    await checkpoint();
  }
  const reconcile = forceReconcile || emptyMirror || saved?.layoutVersion !== LAYOUT_VERSION || saved?.pending === true || pendingWrites.size > 0;
  const change = await reader.changedSince(reconcile ? "" : cursor);
  if (reconcile && cursor && !change.changed)
    throw new Error("Owner history unavailable; keeping the previous mirror");
  if (!reconcile && !change.changed && Object.keys(files).length)
    return skipped;
  const records = await reader.all();
  const known = { ...files };
  for (const path of pendingWrites)
    known[path] = "";
  if (forceReconcile)
    for (const path of Object.keys(known))
      known[path] = "";
  const { writes, deletes } = diffMirror(known, buildMirror(records, Object.keys(known)));
  if (writes.length) {
    for (const w of writes)
      pendingWrites.add(w.path);
    await checkpoint();
  }
  try {
    for (const w of writes) {
      await obsidian.putFile(vault, w.path, w.content);
      files[w.path] = w.hash;
      pendingWrites.delete(w.path);
    }
    for (const path of deletes) {
      await obsidian.deleteFile(vault, path);
      delete files[path];
      pendingWrites.delete(path);
    }
  } catch (e) {
    await checkpoint();
    throw e;
  }
  await state.save({ cursor: change.cursor, files, layoutVersion: LAYOUT_VERSION });
  return { writes: writes.length, deletes: deletes.length, skipped: false };
}
