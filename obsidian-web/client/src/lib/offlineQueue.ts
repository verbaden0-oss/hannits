import type {
  BookmarkItem,
  CssSnippet,
  FileTreeNode,
  HotkeysMap,
  VaultConfig,
  VaultIndex,
  VaultInfo,
  VaultTheme,
} from '../types';

export interface OfflineCachedFile {
  key: string; // `${vaultId}:${path}`
  vaultId: string;
  path: string;
  content: string;
  mtime: number;
  cachedAt: number;
}

export interface OfflinePendingSave {
  key: string; // `${vaultId}:${path}`
  vaultId: string;
  path: string;
  content: string;
  baseMtime?: number;
  queuedAt: number;
}

export interface OfflineVaultSnapshot {
  vaultId: string;
  tree: FileTreeNode[];
  index: VaultIndex | null;
  config: VaultConfig | null;
  bookmarks: BookmarkItem[];
  snippets: CssSnippet[];
  hotkeys: HotkeysMap;
  themes: VaultTheme[];
  cachedAt: number;
}

const DB_NAME = 'obsidian-web-offline';
const DB_VERSION = 2;
const STORE_FILES = 'files';
const STORE_QUEUE = 'pendingSaves';
const STORE_META = 'vault_meta';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Memory fallback for non-IDB environments (tests, restricted private mode)
const memFiles = new Map<string, OfflineCachedFile>();
const memQueue = new Map<string, OfflinePendingSave>();
const memMeta = new Map<string, unknown>();

export async function cacheFileOffline(
  vaultId: string,
  filePath: string,
  content: string,
  mtime: number
): Promise<void> {
  const rec: OfflineCachedFile = {
    key: `${vaultId}:${filePath}`,
    vaultId,
    path: filePath,
    content,
    mtime,
    cachedAt: Date.now(),
  };
  memFiles.set(rec.key, rec);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota errors
  }
}

export async function getCachedFileOffline(
  vaultId: string,
  filePath: string
): Promise<OfflineCachedFile | null> {
  const key = `${vaultId}:${filePath}`;
  if (!hasIndexedDb()) return memFiles.get(key) || null;
  try {
    const db = await openDb();
    const res = await new Promise<OfflineCachedFile | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(key);
      req.onsuccess = () => resolve(req.result as OfflineCachedFile | undefined);
      req.onerror = () => reject(req.error);
    });
    return res || memFiles.get(key) || null;
  } catch {
    return memFiles.get(key) || null;
  }
}

export async function enqueueOfflineSave(
  vaultId: string,
  filePath: string,
  content: string,
  baseMtime?: number
): Promise<number> {
  const key = `${vaultId}:${filePath}`;
  let preservedBaseMtime = baseMtime;
  if (preservedBaseMtime === undefined) {
    const existingQueued = memQueue.get(key);
    if (existingQueued?.baseMtime !== undefined) preservedBaseMtime = existingQueued.baseMtime;
  }
  const rec: OfflinePendingSave = {
    key,
    vaultId,
    path: filePath,
    content,
    baseMtime: preservedBaseMtime,
    queuedAt: Date.now(),
  };
  memQueue.set(rec.key, rec);
  if (hasIndexedDb()) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // fallback already stored in memory
    }
  }
  return (await listOfflineQueue(vaultId)).length;
}

export async function listOfflineQueue(vaultId?: string): Promise<OfflinePendingSave[]> {
  if (!hasIndexedDb()) {
    const arr = Array.from(memQueue.values());
    return vaultId ? arr.filter((x) => x.vaultId === vaultId) : arr;
  }
  try {
    const db = await openDb();
    const all = await new Promise<OfflinePendingSave[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as OfflinePendingSave[]) || []);
      req.onerror = () => reject(req.error);
    });
    return vaultId ? all.filter((x) => x.vaultId === vaultId) : all;
  } catch {
    const arr = Array.from(memQueue.values());
    return vaultId ? arr.filter((x) => x.vaultId === vaultId) : arr;
  }
}

export async function removeOfflineSave(key: string): Promise<void> {
  memQueue.delete(key);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function removeOfflineEntry(vaultId: string, targetPath: string): Promise<void> {
  const prefix = `${vaultId}:${targetPath}`;
  const folderPrefix = `${prefix}/`;
  for (const k of Array.from(memFiles.keys())) {
    if (k === prefix || k.startsWith(folderPrefix)) memFiles.delete(k);
  }
  for (const k of Array.from(memQueue.keys())) {
    if (k === prefix || k.startsWith(folderPrefix)) memQueue.delete(k);
  }
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_FILES, STORE_QUEUE], 'readwrite');
      for (const storeName of [STORE_FILES, STORE_QUEUE]) {
        const store = tx.objectStore(storeName);
        const keysReq = store.getAllKeys();
        keysReq.onsuccess = () => {
          for (const rawKey of keysReq.result || []) {
            const k = String(rawKey);
            if (k === prefix || k.startsWith(folderPrefix)) store.delete(rawKey);
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function renameOfflineEntry(vaultId: string, oldPath: string, newPath: string): Promise<void> {
  const match = (p: string) => p === oldPath || p.startsWith(`${oldPath}/`);
  const remap = (p: string) => (p === oldPath ? newPath : `${newPath}${p.slice(oldPath.length)}`);

  for (const [k, v] of Array.from(memFiles.entries())) {
    if (v.vaultId === vaultId && match(v.path)) {
      memFiles.delete(k);
      const np = remap(v.path);
      const nk = `${vaultId}:${np}`;
      memFiles.set(nk, { ...v, key: nk, path: np });
    }
  }
  for (const [k, v] of Array.from(memQueue.entries())) {
    if (v.vaultId === vaultId && match(v.path)) {
      memQueue.delete(k);
      const np = remap(v.path);
      const nk = `${vaultId}:${np}`;
      memQueue.set(nk, { ...v, key: nk, path: np });
    }
  }
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_FILES, STORE_QUEUE], 'readwrite');
      for (const storeName of [STORE_FILES, STORE_QUEUE]) {
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => {
          for (const item of (req.result || []) as Array<OfflineCachedFile | OfflinePendingSave>) {
            if (item.vaultId === vaultId && match(item.path)) {
              store.delete(item.key);
              const np = remap(item.path);
              store.put({ ...item, key: `${vaultId}:${np}`, path: np });
            }
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function cacheVaultList(vaults: VaultInfo[]): Promise<void> {
  memMeta.set('vaults_list', vaults);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'vaults_list', value: vaults });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getCachedVaultList(): Promise<VaultInfo[] | null> {
  if (!hasIndexedDb()) return (memMeta.get('vaults_list') as VaultInfo[] | undefined) || null;
  try {
    const db = await openDb();
    const res = await new Promise<{ key: string; value: VaultInfo[] } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('vaults_list');
      req.onsuccess = () => resolve(req.result as { key: string; value: VaultInfo[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    return res?.value || (memMeta.get('vaults_list') as VaultInfo[] | undefined) || null;
  } catch {
    return (memMeta.get('vaults_list') as VaultInfo[] | undefined) || null;
  }
}

export async function cacheVaultSnapshot(snapshot: OfflineVaultSnapshot): Promise<void> {
  const key = `snapshot:${snapshot.vaultId}`;
  memMeta.set(key, snapshot);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value: snapshot });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getCachedVaultSnapshot(vaultId: string): Promise<OfflineVaultSnapshot | null> {
  const key = `snapshot:${vaultId}`;
  if (!hasIndexedDb()) return (memMeta.get(key) as OfflineVaultSnapshot | undefined) || null;
  try {
    const db = await openDb();
    const res = await new Promise<{ key: string; value: OfflineVaultSnapshot } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result as { key: string; value: OfflineVaultSnapshot } | undefined);
      req.onerror = () => reject(req.error);
    });
    return res?.value || (memMeta.get(key) as OfflineVaultSnapshot | undefined) || null;
  } catch {
    return (memMeta.get(key) as OfflineVaultSnapshot | undefined) || null;
  }
}

let flushInFlight: Promise<{ flushed: number; remaining: number; conflictCopies: string[] }> | null = null;

export async function flushOfflineQueue(
  vaultId: string,
  writeFn: (
    path: string,
    content: string,
    opts?: { baseMtime?: number; onConflict?: 'copy' | 'error' }
  ) => Promise<{ path: string; mtime: number; conflictCopy?: boolean }>
): Promise<{ flushed: number; remaining: number; conflictCopies: string[] }> {
  if (flushInFlight) return flushInFlight;
  const run = (async () => {
    const pending = await listOfflineQueue(vaultId);
    let flushed = 0;
    const conflictCopies: string[] = [];
    for (const item of pending) {
      try {
        const saved = await writeFn(item.path, item.content, {
          baseMtime: item.baseMtime,
          onConflict: 'copy',
        });
        await removeOfflineSave(item.key);
        await cacheFileOffline(vaultId, saved.path, item.content, saved.mtime);
        if (saved.conflictCopy) conflictCopies.push(saved.path);
        flushed++;
      } catch (err) {
        const msg = (err as Error)?.message || '';
        if (msg.includes('Unauthorized') || msg.includes('401')) {
          break;
        }
        // still offline or server error — keep in queue
      }
    }
    const remaining = (await listOfflineQueue(vaultId)).length;
    return { flushed, remaining, conflictCopies };
  })();
  flushInFlight = run;
  try {
    return await run;
  } finally {
    flushInFlight = null;
  }
}
