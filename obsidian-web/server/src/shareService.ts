import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface NoteShareRecord {
  token: string;
  vaultId: string;
  path: string;
  createdAt: number;
  expiresAt?: number;
  passwordHash?: string; // salt:scryptHex
}

export interface PublicShareInfo {
  token: string;
  vaultId: string;
  path: string;
  title: string;
  createdAt: number;
  expiresAt?: number;
  hasPassword: boolean;
}

export class ShareService {
  private vaultsDir: string;

  constructor(vaultsDir: string) {
    this.vaultsDir = path.resolve(vaultsDir);
  }

  private getSharesFile(vaultRoot: string): string {
    return path.join(vaultRoot, '.obsidian', 'web-shares.json');
  }

  private readShares(vaultRoot: string): NoteShareRecord[] {
    const fp = this.getSharesFile(vaultRoot);
    try {
      if (!fs.existsSync(fp)) return [];
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
      return Array.isArray(parsed) ? (parsed as NoteShareRecord[]) : [];
    } catch {
      return [];
    }
  }

  private writeShares(vaultRoot: string, list: NoteShareRecord[]): void {
    const fp = this.getSharesFile(vaultRoot);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(list, null, 2), 'utf-8');
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hex = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hex}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  }

  public createShare(
    vaultId: string,
    vaultRoot: string,
    relPath: string,
    options?: { password?: string; ttlHours?: number }
  ): PublicShareInfo {
    const list = this.readShares(vaultRoot);
    const token = crypto.randomBytes(12).toString('base64url');
    const now = Date.now();
    const expiresAt =
      options?.ttlHours && options.ttlHours > 0
        ? now + options.ttlHours * 60 * 60 * 1000
        : undefined;
    const pwd = options?.password?.trim();
    const record: NoteShareRecord = {
      token,
      vaultId,
      path: relPath,
      createdAt: now,
      ...(expiresAt ? { expiresAt } : {}),
      ...(pwd ? { passwordHash: this.hashPassword(pwd) } : {}),
    };
    list.push(record);
    this.writeShares(vaultRoot, list);
    return {
      token: record.token,
      vaultId: record.vaultId,
      path: record.path,
      title: path.posix.basename(record.path, path.posix.extname(record.path)),
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      hasPassword: Boolean(record.passwordHash),
    };
  }

  public listShares(vaultRoot: string, filterPath?: string): PublicShareInfo[] {
    const now = Date.now();
    const list = this.readShares(vaultRoot).filter((s) => !s.expiresAt || s.expiresAt > now);
    return list
      .filter((s) => !filterPath || s.path === filterPath)
      .map((s) => ({
        token: s.token,
        vaultId: s.vaultId,
        path: s.path,
        title: path.posix.basename(s.path, path.posix.extname(s.path)),
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        hasPassword: Boolean(s.passwordHash),
      }));
  }

  public revokeShare(vaultRoot: string, token: string): boolean {
    const list = this.readShares(vaultRoot);
    const next = list.filter((s) => s.token !== token);
    if (next.length === list.length) return false;
    this.writeShares(vaultRoot, next);
    return true;
  }

  public resolvePublicShare(
    token: string,
    password?: string
  ):
    | { status: 'not_found' | 'expired' }
    | { status: 'password_required'; title: string; vaultId: string }
    | {
        status: 'ok';
        vaultId: string;
        path: string;
        title: string;
        content: string;
        updatedAt: number;
      } {
    if (!token || !/^[a-zA-Z0-9_-]+$/.test(token)) return { status: 'not_found' };
    if (!fs.existsSync(this.vaultsDir)) return { status: 'not_found' };
    const entries = fs.readdirSync(this.vaultsDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const vaultRoot = path.join(this.vaultsDir, ent.name);
      const list = this.readShares(vaultRoot);
      const match = list.find((s) => s.token === token);
      if (!match) continue;

      if (match.expiresAt && match.expiresAt <= Date.now()) {
        return { status: 'expired' };
      }

      const title = path.posix.basename(match.path, path.posix.extname(match.path));
      if (match.passwordHash) {
        if (!password || !this.verifyPassword(password, match.passwordHash)) {
          return { status: 'password_required', title, vaultId: ent.name };
        }
      }

      const full = path.resolve(vaultRoot, match.path);
      if (!full.startsWith(path.resolve(vaultRoot) + path.sep) || !fs.existsSync(full)) {
        return { status: 'not_found' };
      }
      const stat = fs.statSync(full);
      const content = fs.readFileSync(full, 'utf-8');
      return {
        status: 'ok',
        vaultId: ent.name,
        path: match.path,
        title,
        content,
        updatedAt: stat.mtimeMs,
      };
    }
    return { status: 'not_found' };
  }
}
