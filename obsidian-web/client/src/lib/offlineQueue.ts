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
  queuedAt: number;
}

const DB_NAME = 'obsidian-web-offline';
const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_QUEUE = 'pendingSaves';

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
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Memory/localStorage fallback for non-IDB environments (tests, restricted private mode)
const memFiles = new Map<string, OfflineCachedFile>();
const memQueue = new Map<string, OfflinePendingSave>();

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
  content: string
): Promise<number> {
  const rec: OfflinePendingSave = {
    key: `${vaultId}:${filePath}`,
    vaultId,
    path: filePath,
    content,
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

export async function flushOfflineQueue(
  vaultId: string,
  writeFn: (path: string, content: string) => Promise<{ mtime: number }>
): Promise<{ flushed: number; remaining: number }> {
  const pending = await listOfflineQueue(vaultId);
  let flushed = 0;
  for (const item of pending) {
    try {
      const saved = await writeFn(item.path, item.content);
      await removeOfflineSave(item.key);
      await cacheFileOffline(vaultId, item.path, item.content, saved.mtime);
      flushed++;
    } catch {
      // still offline or server error — keep in queue
    }
  }
  const remaining = (await listOfflineQueue(vaultId)).length;
  return { flushed, remaining };
}
