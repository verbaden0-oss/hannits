import { diffMirror } from "../shared/mirror-diff.js";
import { buildMirror } from "./layout.js";

const LAYOUT_VERSION = 2;
// Only keep data for this reader in memory. A restart always rebuilds from live rows.
const snapshots = new WeakMap();
const keyOf = row => JSON.stringify([row.tbl, row.rid]);
export async function runBridgeCycle({ reader, obsidian, state, vaultName = "Stride", forceReconcile = false }) {
  const saved = await state.load();
  const cursor = typeof saved?.cursor === "string" ? saved.cursor : "";
  let files = { ...saved?.files ?? {} };
  const pendingWrites = new Set(saved?.pendingWrites ?? []);
  const checkpoint = () => state.save({ cursor, files, pending: true, pendingWrites: [...pendingWrites] });
  const skipped = { writes: 0, deletes: 0, skipped: true };
  const owner = await reader.ownerStatus();
  if (owner !== "present") snapshots.delete(reader);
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
  const cached = snapshots.get(reader);
  let nextCursor = cursor;
  let rows;
  if (!reconcile && cursor && cached?.cursor === cursor) {
    // Include the cursor timestamp: another record can share its millisecond.
    const boundary = await reader.changedSince(cursor);
    const delta = await reader.all({ since: cursor });
    const changed = delta.filter(row => {
      const prev = cached.rows.get(keyOf(row));
      return row.deleted ? !!prev : !prev || JSON.stringify(prev) !== JSON.stringify(row);
    });
    if (!changed.length) return skipped;
    rows = new Map(cached.rows);
    for (const row of changed) {
      if (row.deleted) rows.delete(keyOf(row));
      else rows.set(keyOf(row), row);
    }
    // Use the pre-read boundary so a concurrent change behind the last page is replayed.
    nextCursor = boundary.cursor;
  } else {
    const change = await reader.changedSince("");
    if (cursor && !change.changed) throw new Error("Owner history unavailable; keeping the previous mirror");
    nextCursor = change.cursor;
    rows = new Map((await reader.all()).map(row => [keyOf(row), row]));
  }
  const known = { ...files };
  for (const path of pendingWrites)
    known[path] = "";
  if (forceReconcile)
    for (const path of Object.keys(known))
      known[path] = "";
  const { writes, deletes } = diffMirror(known, buildMirror([...rows.values()], Object.keys(known)));
  if (deletes.length) {
    // Never remove a file based only on a partial or moving snapshot.
    const verified = buildMirror(await reader.all(), Object.keys(known));
    if (deletes.some(path => verified.has(path))) {
      snapshots.delete(reader);
      throw new Error("Mirror changed during reconciliation");
    }
  }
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
  await state.save({ cursor: nextCursor, files, layoutVersion: LAYOUT_VERSION });
  snapshots.set(reader, { cursor: nextCursor, rows });
  return { writes: writes.length, deletes: deletes.length, skipped: false };
}
