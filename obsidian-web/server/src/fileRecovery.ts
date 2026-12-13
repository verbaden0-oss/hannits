import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface RecoverySnapshotMeta {
  id: string;
  ts: number;
  sha256: string;
  size: number;
  preview: string;
}

export interface RecoverySnapshotFull extends RecoverySnapshotMeta {
  content: string;
}

interface RecoveryFileRecord {
  path: string;
  snapshots: RecoverySnapshotFull[];
}

export interface TrackedRecoveryFile {
  path: string;
  count: number;
  latestTs: number;
}

const DEFAULT_MIN_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
const DEFAULT_HISTORY_DAYS = 14;
const MAX_SNAPSHOTS_PER_FILE = 80;
const TRACKED_EXTS = new Set(['.md', '.canvas', '.base']);

export class ServerFileRecovery {
  private readonly minIntervalMs: number;
  private readonly historyDays: number;
  private readonly metaCache = new Map<string, { lastTs: number; lastSha256: string }>();

  constructor(options?: { minIntervalMs?: number; historyDays?: number }) {
    this.minIntervalMs = options?.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
    this.historyDays = options?.historyDays ?? DEFAULT_HISTORY_DAYS;
  }

  private getStoreDir(vaultRoot: string): string {
    return path.join(vaultRoot, '.obsidian', 'file-recovery');
  }

  private getRecordPath(vaultRoot: string, relPath: string): string {
    const key = crypto.createHash('sha1').update(relPath, 'utf8').digest('hex');
    return path.join(this.getStoreDir(vaultRoot), `${key}.json`);
  }

  private readRecord(filePath: string): RecoveryFileRecord | null {
    try {
      if (!fs.existsSync(filePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as RecoveryFileRecord;
      if (!parsed || typeof parsed.path !== 'string' || !Array.isArray(parsed.snapshots)) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private writeRecord(filePath: string, record: RecoveryFileRecord): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tmp, JSON.stringify(record), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  public recordSnapshot(
    vaultRoot: string,
    relPath: string,
    content: string,
    options?: { force?: boolean; now?: number }
  ): RecoverySnapshotMeta | null {
    const ext = path.posix.extname(relPath).toLowerCase();
    if (!TRACKED_EXTS.has(ext)) return null;

    const now = options?.now ?? Date.now();
    const recordPath = this.getRecordPath(vaultRoot, relPath);
    const sha256 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');

    // Fast path: skip synchronous disk read/JSON.parse during 2-minute cooldown when cached
    if (!options?.force) {
      const cached = this.metaCache.get(recordPath);
      if (cached && (cached.lastSha256 === sha256 || now - cached.lastTs < this.minIntervalMs)) {
        return null;
      }
    }

    const existing = this.readRecord(recordPath) ?? { path: relPath, snapshots: [] };
    const last = existing.snapshots[existing.snapshots.length - 1];

    if (!options?.force && last) {
      this.metaCache.set(recordPath, { lastTs: last.ts, lastSha256: last.sha256 });
      if (last.sha256 === sha256) return null;
      if (now - last.ts < this.minIntervalMs) return null;
    }

    const cutoff = now - this.historyDays * 24 * 60 * 60 * 1000;
    const pruned = existing.snapshots.filter((s) => s.ts >= cutoff);

    const snap: RecoverySnapshotFull = {
      id: `${now}-${sha256.slice(0, 10)}`,
      ts: now,
      sha256,
      size: Buffer.byteLength(content, 'utf8'),
      preview: content.replace(/\s+/g, ' ').trim().slice(0, 140),
      content,
    };

    pruned.push(snap);
    const trimmed = pruned.slice(-MAX_SNAPSHOTS_PER_FILE);
    this.writeRecord(recordPath, { path: relPath, snapshots: trimmed });
    this.metaCache.set(recordPath, { lastTs: snap.ts, lastSha256: snap.sha256 });

    return {
      id: snap.id,
      ts: snap.ts,
      sha256: snap.sha256,
      size: snap.size,
      preview: snap.preview,
    };
  }

  public listTrackedFiles(vaultRoot: string): TrackedRecoveryFile[] {
    const dir = this.getStoreDir(vaultRoot);
    if (!fs.existsSync(dir)) return [];
    const out: TrackedRecoveryFile[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
      const rec = this.readRecord(path.join(dir, ent.name));
      if (!rec || rec.snapshots.length === 0) continue;
      const latest = rec.snapshots[rec.snapshots.length - 1];
      out.push({
        path: rec.path,
        count: rec.snapshots.length,
        latestTs: latest.ts,
      });
    }
    return out.sort((a, b) => b.latestTs - a.latestTs);
  }

  public getSnapshots(vaultRoot: string, relPath: string): RecoverySnapshotFull[] {
    const rec = this.readRecord(this.getRecordPath(vaultRoot, relPath));
    if (!rec) return [];
    return [...rec.snapshots].sort((a, b) => b.ts - a.ts);
  }

  public getSnapshotById(vaultRoot: string, relPath: string, snapshotId: string): RecoverySnapshotFull | null {
    const rec = this.readRecord(this.getRecordPath(vaultRoot, relPath));
    if (!rec) return null;
    return rec.snapshots.find((s) => s.id === snapshotId) ?? null;
  }
}
