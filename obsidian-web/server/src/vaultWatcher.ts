import fs from 'fs';
import path from 'path';
import type { WsHub } from './wsHub';

/**
 * Watches the vaults root directory for external filesystem edits
 * (e.g., desktop Obsidian, Git pull, Syncthing) and broadcasts
 * debounced sync events to connected WebSocket clients.
 */
export class VaultWatcher {
  private vaultsDir: string;
  private wsHub: WsHub;
  private watcher: fs.FSWatcher | null = null;
  private suppressed = new Map<string, number>();
  private debounceTimers = new Map<string, NodeJS.Timeout>();

  constructor(vaultsDir: string, wsHub: WsHub) {
    this.vaultsDir = path.resolve(vaultsDir);
    this.wsHub = wsHub;
  }

  public start(): void {
    if (this.watcher) return;
    try {
      this.watcher = fs.watch(this.vaultsDir, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        this.handleRawEvent(String(filename));
      });
      this.watcher.on('error', (err) => {
        console.warn('[VaultWatcher]', err);
      });
    } catch (err) {
      console.warn('[VaultWatcher] Failed to start:', err);
      this.watcher = null;
    }
  }

  public close(): void {
    for (const t of this.debounceTimers.values()) clearTimeout(t);
    this.debounceTimers.clear();
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore
      }
      this.watcher = null;
    }
  }

  /**
   * Suppresses watcher broadcasts for self-originated HTTP mutations
   * so WebSocket clients do not receive duplicate events.
   */
  public markInternalChange(vaultId: string, relPath?: string): void {
    const now = Date.now();
    const expiry = now + 1000;
    if (relPath) {
      const norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
      this.suppressed.set(`${vaultId}:${norm}`, expiry);
    } else {
      this.suppressed.set(`${vaultId}:*`, expiry);
    }
    // Periodic cleanup
    if (this.suppressed.size > 200) {
      for (const [k, ts] of this.suppressed.entries()) {
        if (ts < now) this.suppressed.delete(k);
      }
    }
  }

  private isSuppressed(vaultId: string, relPath: string): boolean {
    const now = Date.now();
    const wild = this.suppressed.get(`${vaultId}:*`);
    if (wild && wild >= now) return true;
    const exact = this.suppressed.get(`${vaultId}:${relPath}`);
    if (exact && exact >= now) return true;
    return false;
  }

  private handleRawEvent(rawRel: string): void {
    const posix = rawRel.replace(/\\/g, '/').replace(/^\/+/, '');
    const slashIdx = posix.indexOf('/');
    if (slashIdx <= 0) return;

    const vaultId = posix.slice(0, slashIdx);
    const relPath = posix.slice(slashIdx + 1);
    if (!relPath) return;

    // Ignore internal noisy directories & temp files
    if (
      relPath.startsWith('.trash/') ||
      relPath === '.trash' ||
      relPath.startsWith('.git/') ||
      relPath.startsWith('.obsidian/file-recovery/') ||
      relPath.endsWith('.tmp') ||
      relPath.endsWith('~') ||
      relPath.endsWith('.swp')
    ) {
      return;
    }

    if (this.isSuppressed(vaultId, relPath)) return;

    const key = `${vaultId}:${relPath}`;
    const existing = this.debounceTimers.get(key);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      this.debounceTimers.delete(key);
      if (this.isSuppressed(vaultId, relPath)) return;

      if (relPath.startsWith('.obsidian/')) {
        this.wsHub.broadcast({
          type: 'config:changed',
          vaultId,
          clientId: 'fs-watcher',
        });
        return;
      }

      const full = path.join(this.vaultsDir, vaultId, relPath);
      try {
        if (fs.existsSync(full)) {
          const stat = fs.statSync(full);
          if (stat.isFile()) {
            this.wsHub.broadcast({
              type: 'file:changed',
              vaultId,
              path: relPath,
              mtime: stat.mtimeMs,
              clientId: 'fs-watcher',
            });
          } else {
            this.wsHub.broadcast({
              type: 'tree:changed',
              vaultId,
              clientId: 'fs-watcher',
            });
          }
        } else {
          this.wsHub.broadcast({
            type: 'file:deleted',
            vaultId,
            path: relPath,
            clientId: 'fs-watcher',
          });
        }
      } catch {
        this.wsHub.broadcast({
          type: 'tree:changed',
          vaultId,
          clientId: 'fs-watcher',
        });
      }
    }, 250);
    timer.unref?.();
    this.debounceTimers.set(key, timer);
  }
}
