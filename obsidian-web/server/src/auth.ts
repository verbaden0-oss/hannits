import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import { isServiceRequestAllowed, parseServiceTokens, resolveServiceToken, type ServiceScope } from './serviceTokens';

const COOKIE_NAME = 'obsidian_web_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const KNOWN_PLACEHOLDER_SECRETS = new Set([
  '',
  'obsidian-web-local-secret-change-in-prod',
  'replace-with-random-64-char-secret',
  'change-this-to-a-long-random-secret',
]);

interface AuthConfigFile {
  passwordHash: string; // salt:hash (scrypt)
  updatedAt: number;
}

export class AuthManager {
  private vaultsDir: string;
  private secret: string;
  private envPassword: string;
  private envPasswordSalt: string;
  private envPasswordDerived: Buffer | null;
  private serviceTokens: ReturnType<typeof parseServiceTokens>;

  constructor(vaultsDir: string, secret: string, envPassword = '', serviceTokensRaw = '') {
    if (serviceTokensRaw.trim() && !/^\[\s*\]$/.test(serviceTokensRaw.trim()) && !envPassword.trim()) {
      throw new Error('Для SERVICE_TOKENS требуется APP_PASSWORD');
    }
    this.serviceTokens = parseServiceTokens(serviceTokensRaw);
    this.vaultsDir = vaultsDir;
    this.secret = this.resolveSecret(secret);
    this.envPassword = envPassword.trim();
    this.envPasswordSalt = crypto.randomBytes(16).toString('hex');
    this.envPasswordDerived =
      this.envPassword.length > 0
        ? crypto.scryptSync(this.envPassword, this.envPasswordSalt, 64)
        : null;
  }

  private resolveSecret(rawSecret: string): string {
    const trimmed = (rawSecret || '').trim();
    if (trimmed && !KNOWN_PLACEHOLDER_SECRETS.has(trimmed)) {
      return trimmed;
    }
    const secretPath = path.join(this.vaultsDir, '.auth-secret');
    try {
      if (fs.existsSync(secretPath)) {
        const persisted = fs.readFileSync(secretPath, 'utf-8').trim();
        if (persisted.length >= 32) return persisted;
      }
      fs.mkdirSync(this.vaultsDir, { recursive: true });
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretPath, generated, { encoding: 'utf-8', mode: 0o600 });
      return generated;
    } catch {
      return crypto.randomBytes(32).toString('hex');
    }
  }

  private get authFilePath(): string {
    return path.join(this.vaultsDir, '.auth.json');
  }

  private readAuthFile(): AuthConfigFile | null {
    try {
      if (!fs.existsSync(this.authFilePath)) return null;
      const raw = fs.readFileSync(this.authFilePath, 'utf-8');
      return JSON.parse(raw) as AuthConfigFile;
    } catch {
      return null;
    }
  }

  public isAuthEnabled(): boolean {
    if (this.envPassword.length > 0) return true;
    const file = this.readAuthFile();
    return Boolean(file && file.passwordHash);
  }

  public isEnvLocked(): boolean {
    return this.envPassword.length > 0;
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  public verifyPassword(password: string): boolean {
    if (!this.isAuthEnabled()) return true;
    if (this.envPasswordDerived) {
      const actual = crypto.scryptSync(password, this.envPasswordSalt, 64);
      return (
        actual.length === this.envPasswordDerived.length &&
        crypto.timingSafeEqual(actual, this.envPasswordDerived)
      );
    }
    const file = this.readAuthFile();
    if (!file?.passwordHash) return true;
    const [salt, expectedHex] = file.passwordHash.split(':');
    if (!salt || !expectedHex) return false;
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  }

  public setPassword(newPassword: string | null): void {
    if (this.envPassword.length > 0) {
      throw new Error('Пароль задан через переменную окружения APP_PASSWORD');
    }
    fs.mkdirSync(this.vaultsDir, { recursive: true });
    if (!newPassword || newPassword.trim().length === 0) {
      if (fs.existsSync(this.authFilePath)) {
        fs.unlinkSync(this.authFilePath);
      }
      return;
    }
    const payload: AuthConfigFile = {
      passwordHash: this.hashPassword(newPassword.trim()),
      updatedAt: Date.now(),
    };
    fs.writeFileSync(this.authFilePath, JSON.stringify(payload, null, 2), 'utf-8');
  }

  private getPasswordFingerprint(): string {
    const source = this.envPassword.length > 0 ? `env:${this.envPassword}` : `file:${this.readAuthFile()?.passwordHash || ''}`;
    return crypto.createHash('sha256').update(source).digest('hex').slice(0, 16);
  }

  /** Права сервисного токена (мост, коуч) или null, если это не сервисный токен. */
  public resolveServiceScope(token: string | undefined): ServiceScope | null {
    return resolveServiceToken(this.serviceTokens, token);
  }

  /** Сервисный токен приходит только заголовком `Authorization: Bearer`. */
  public serviceScopeFromRequest(req: Request): ServiceScope | null {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    return this.resolveServiceScope(header.slice(7).trim());
  }

  public issueToken(): string {
    const payload = Buffer.from(
      JSON.stringify({
        exp: Date.now() + TOKEN_TTL_MS,
        jti: crypto.randomBytes(8).toString('hex'),
        pwv: this.getPasswordFingerprint(),
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifyToken(token: string | undefined): boolean {
    if (!this.isAuthEnabled()) return true;
    if (!token) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expectedSig = crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        exp?: number;
        pwv?: string;
      };
      if (typeof data.exp !== 'number' || data.exp <= Date.now()) return false;
      const expectedPwv = this.getPasswordFingerprint();
      if (typeof data.pwv !== 'string' || data.pwv.length !== expectedPwv.length) return false;
      if (!crypto.timingSafeEqual(Buffer.from(data.pwv), Buffer.from(expectedPwv))) return false;
      return true;
    } catch {
      return false;
    }
  }

  public extractCandidateTokens(req: Request): string[] {
    const tokens: string[] = [];
    const cookieToken = req.cookies?.[COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) tokens.push(cookieToken);
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer) tokens.push(bearer);
    }
    if (typeof req.query.token === 'string' && req.query.token.length > 0) {
      tokens.push(req.query.token);
    }
    return tokens;
  }

  public extractTokenFromRequest(req: Request): string | undefined {
    const candidates = this.extractCandidateTokens(req);
    for (const t of candidates) {
      if (this.verifyToken(t)) return t;
    }
    return candidates[0];
  }

  public extractTokenFromRawCookie(cookieHeader: string | undefined): string | undefined {
    if (!cookieHeader) return undefined;
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === COOKIE_NAME) return decodeURIComponent(rest.join('='));
    }
    return undefined;
  }

  public setSessionCookie(res: Response, token: string, req?: Request): void {
    const isHttps =
      Boolean(req?.secure) ||
      String(req?.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: TOKEN_TTL_MS,
      path: '/',
    });
  }

  public clearSessionCookie(res: Response): void {
    res.clearCookie(COOKIE_NAME, { path: '/' });
  }

  public requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    if (!this.isAuthEnabled()) {
      next();
      return;
    }
    const token = this.extractTokenFromRequest(req);
    if (this.verifyToken(token)) {
      next();
      return;
    }
    const scope = this.serviceScopeFromRequest(req);
    if (scope) {
      // Права проверяются здесь, а не отдельным middleware: requireAuth стоит и на маршрутах,
      // объявленных раньше общего `app.use('/api', …)` (например, смена пароля).
      const apiPath = String(req.originalUrl || req.url || '').split('?')[0].replace(/^\/api(?=\/|$)/, '') || '/';
      const match = /^\/vaults\/([^/]+)(?:\/|$)/.exec(apiPath);
      let vaultId: string | null = null;
      try { vaultId = match ? decodeURIComponent(match[1]) : null; }
      catch { res.status(400).json({ error: 'Некорректный путь vault' }); return; }
      const allowed = isServiceRequestAllowed(scope, { method: req.method, path: apiPath, vaultId, body: req.body, filePath: req.query?.path });
      console.log(`[service] ${scope.name} ${req.method} /api${apiPath} ${allowed ? 'ok' : 'denied'}`);
      if (!allowed) {
        res.status(403).json({ error: 'Forbidden for service token' });
        return;
      }
      res.locals.serviceScope = scope;
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized', authRequired: true });
  };
}
