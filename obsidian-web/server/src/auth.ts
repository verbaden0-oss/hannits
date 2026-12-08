import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const COOKIE_NAME = 'obsidian_web_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

interface AuthConfigFile {
  passwordHash: string; // salt:hash (scrypt)
  updatedAt: number;
}

export class AuthManager {
  private vaultsDir: string;
  private secret: string;
  private envPassword: string;

  constructor(vaultsDir: string, secret: string, envPassword = '') {
    this.vaultsDir = vaultsDir;
    this.secret = secret || crypto.randomBytes(32).toString('hex');
    this.envPassword = envPassword.trim();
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
    if (this.envPassword.length > 0) {
      const a = Buffer.from(password);
      const b = Buffer.from(this.envPassword);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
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
      if (data.pwv && data.pwv !== this.getPasswordFingerprint()) return false;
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
    if (!this.verifyToken(token)) {
      res.status(401).json({ error: 'Unauthorized', authRequired: true });
      return;
    }
    next();
  };
}
