import crypto from 'crypto';

/**
 * Сервисные токены (мост Stride, коуч): долгоживущие Bearer-токены с ограниченными правами.
 * Задаются env `SERVICE_TOKENS` — JSON-массивом:
 *   [{ "name": "bridge", "token": "...", "vaults": ["stride"], "access": "write" },
 *    { "name": "coach",  "token": "...", "vaults": ["*"], "exclude": ["stride"], "access": "read" }]
 * Токен короче 32 символов или с неверной формой игнорируется.
 */

export type ServiceAccess = 'read' | 'write';

export interface ServiceScope {
  name: string;
  vaults: string[];
  exclude: string[];
  access: ServiceAccess;
}

interface ServiceTokenEntry extends ServiceScope {
  token: string;
}

export interface ServiceRequest {
  method: string;
  /** Путь относительно `/api`, например `/vaults/stride/file`. */
  path: string;
  vaultId: string | null;
  body?: unknown;
  filePath?: unknown; // DELETE /file uses a query parameter.
}

const MIN_TOKEN_LENGTH = 32;

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string' && v.length > 0);
}

export function parseServiceTokens(raw: string): ServiceTokenEntry[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const entries: ServiceTokenEntry[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue;
    const e = item as Record<string, unknown>;
    if (typeof e.name !== 'string' || !e.name) continue;
    if (typeof e.token !== 'string' || e.token.length < MIN_TOKEN_LENGTH) continue;
    if (!stringList(e.vaults)) continue;
    if (e.access !== 'read' && e.access !== 'write') continue;
    const exclude = e.exclude === undefined ? [] : e.exclude;
    if (!stringList(exclude)) continue;
    entries.push({ name: e.name, token: e.token, vaults: e.vaults, exclude, access: e.access });
  }
  return entries;
}

function sameToken(a: string, b: string): boolean {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
}

export function resolveServiceToken(entries: readonly ServiceTokenEntry[], token: string | undefined): ServiceScope | null {
  if (!token) return null;
  let found: ServiceTokenEntry | null = null;
  // Сравниваем со всеми, без раннего выхода: время не выдаёт, какой токен совпал.
  for (const e of entries) {
    if (sameToken(e.token, token)) found = e;
  }
  if (!found) return null;
  return { name: found.name, vaults: [...found.vaults], exclude: [...found.exclude], access: found.access };
}

export function sanitizeVaultName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}

export function serviceVaultAllowed(scope: ServiceScope, vaultId: string): boolean {
  if (!vaultId || vaultId !== vaultId.trim() || /[\\/:]/.test(vaultId) || vaultId.startsWith('.') || vaultId.endsWith('.')) return false;
  const key = (s: string) => s.normalize('NFC').toLowerCase();
  if (scope.exclude.some(id => key(id) === key(vaultId))) return false;
  return scope.vaults.includes('*') || scope.vaults.includes(vaultId);
}

function isMirrorDocument(value: unknown): boolean {
  return typeof value === 'string' && /\.(md|base|canvas)$/i.test(value) && !/[\\:\x00-\x1f]/.test(value)
    && value.split('/').every(part => part.length > 0 && !part.startsWith('.') && !/[. ]$/.test(part));
}

const MAX_COLOR_GROUPS = 20;
const MAX_GROUP_QUERY = 200;

/** Генератор зеркала может задать только цвета графа: ровно { colorGroups: [{ query, color }] }. */
function isColorGroupsOnly(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || !Array.isArray(body.colorGroups) || body.colorGroups.length > MAX_COLOR_GROUPS) return false;
  return body.colorGroups.every((group: unknown) => {
    if (typeof group !== 'object' || group === null) return false;
    const g = group as Record<string, unknown>;
    return Object.keys(g).length === 2
      && typeof g.query === 'string' && g.query.length > 0 && g.query.length <= MAX_GROUP_QUERY
      && typeof g.color === 'string' && /^#[0-9a-f]{6}$/i.test(g.color);
  });
}

export function isServiceRequestAllowed(scope: ServiceScope, req: ServiceRequest): boolean {
  const method = req.method.toUpperCase();
  const readOnly = method === 'GET' || method === 'HEAD';
  const p = req.path.replace(/\/+$/, '');
  if (req.vaultId) {
    if (!serviceVaultAllowed(scope, req.vaultId)) return false;
    const route = /^\/vaults\/[^/]+\/(search|index|tree|file|graph-config)$/.exec(p)?.[1];
    if (scope.access === 'read') {
      if (!readOnly || !route) return false;
      if (route === 'search' || route === 'index' || route === 'tree') return true;
      return route === 'file' && isMirrorDocument(req.filePath);
    }
    // Только в собственном зеркале: тип vault проверяет защита зеркал в index.ts.
    if (route === 'graph-config') return method === 'PUT' && isColorGroupsOnly(req.body);
    if (route !== 'file') return false;
    if (method === 'PUT') return isMirrorDocument((req.body as { path?: unknown } | undefined)?.path);
    return method === 'DELETE' && isMirrorDocument(req.filePath);
  }
  if (p === '/vaults' && readOnly) return true;
  if (p === '/vaults' && method === 'POST' && scope.access === 'write') {
    const body = req.body as { name?: unknown; mirror?: boolean } | undefined;
    if (typeof body?.name !== 'string' || body.mirror !== true) return false;
    const id = sanitizeVaultName(body.name);
    return id.length > 0 && !scope.vaults.includes('*') && serviceVaultAllowed(scope, id);
  }
  return false;
}
