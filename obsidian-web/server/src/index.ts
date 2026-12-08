import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import archiver from 'archiver';
import dotenv from 'dotenv';

import { AuthManager } from './auth';
import {
  VaultService,
  type BaseConfig,
  type GraphConfigDocument,
  type HotkeysMap,
  type WorkspacesDocument,
} from './vaultService';
import { VaultWatcher } from './vaultWatcher';
import { WsHub } from './wsHub';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '0.0.0.0';
const VAULTS_DIR = path.resolve(__dirname, '../../', process.env.VAULTS_DIR || './vaults');
const AUTH_SECRET = process.env.AUTH_SECRET || 'obsidian-web-local-secret-change-in-prod';
const APP_PASSWORD = process.env.APP_PASSWORD || '';

const app = express();
const server = http.createServer(app);

const auth = new AuthManager(VAULTS_DIR, AUTH_SECRET, APP_PASSWORD);
const vaults = new VaultService(VAULTS_DIR);
const wsHub = new WsHub(server, auth);
const vaultWatcher = new VaultWatcher(VAULTS_DIR, wsHub);
vaultWatcher.start();

app.use('/api/vaults/:vault', (req, _res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    vaultWatcher.markInternalChange(req.params.vault);
  }
  next();
});

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host || originHost.startsWith('localhost:') || originHost.startsWith('127.0.0.1:')) {
        cors({ origin, credentials: true })(req, res, next);
        return;
      }
    } catch {
      // ignore invalid origin
    }
  }
  next();
});
app.use(cookieParser());
app.use(express.json({ limit: '25mb' }));

// Decode Multer latin1-encoded UTF-8 filenames (fixes Cyrillic mojibake)
function decodeMulterFilename(rawName: string): string {
  if (/[\u0080-\u00ff]/.test(rawName) && !/[\u0400-\u04ff]/.test(rawName)) {
    const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
    if (!decoded.includes('\ufffd')) return decoded;
  }
  return rawName;
}

// Simple in-memory login rate limiter (max 10 failed attempts per 5 min per IP)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 10;
}
function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count++;
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function paramStr(v: unknown): string {
  return Array.isArray(v) ? String(v[0] || '') : String(v || '');
}

function getClientId(req: express.Request): string | undefined {
  const h = req.headers['x-client-id'];
  return typeof h === 'string' ? h : undefined;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    version: '1.0.0',
    authEnabled: auth.isAuthEnabled(),
    connectedClients: wsHub.getConnectedCount(),
  });
});

// Auth endpoints
app.get('/api/auth/status', (req, res) => {
  const token = auth.extractTokenFromRequest(req);
  res.json({
    authEnabled: auth.isAuthEnabled(),
    envLocked: auth.isEnvLocked(),
    authenticated: auth.verifyToken(token),
    connectedClients: wsHub.getConnectedCount(),
  });
});

app.post('/api/auth/login', (req, res) => {
  const ip = String(req.headers['x-real-ip'] || req.ip || 'unknown');
  if (!checkLoginRateLimit(ip)) {
    res.status(429).json({ error: 'Слишком много попыток входа. Попробуйте через 5 минут.' });
    return;
  }
  const password = String((req.body as { password?: string })?.password || '');
  if (!auth.verifyPassword(password)) {
    recordLoginFailure(ip);
    res.status(401).json({ error: 'Неверный пароль' });
    return;
  }
  loginAttempts.delete(ip);
  const token = auth.issueToken();
  auth.setSessionCookie(res, token, req);
  res.json({ ok: true, token });
});

app.post('/api/auth/logout', (_req, res) => {
  auth.clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/password', auth.requireAuth, (req, res) => {
  try {
    const body = req.body as { password?: string | null };
    auth.setPassword(body.password ?? null);
    if (body.password && body.password.trim()) {
      const token = auth.issueToken();
      auth.setSessionCookie(res, token, req);
      res.json({ ok: true, authEnabled: true, token });
    } else {
      auth.clearSessionCookie(res);
      res.json({ ok: true, authEnabled: false });
    }
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Protected API routes
app.use('/api', auth.requireAuth);

// Vaults
app.get('/api/vaults', (_req, res) => {
  res.json({ vaults: vaults.listVaults() });
});

app.post('/api/vaults', (req, res) => {
  try {
    const { name } = req.body as { name?: string };
    const created = vaults.createVault(name || '');
    wsHub.broadcast({ type: 'vault:changed', vaultId: created.id, clientId: getClientId(req) });
    res.json({ vault: created });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:vault', (req, res) => {
  try {
    const vaultId = req.params.vault;
    vaults.deleteVault(vaultId);
    wsHub.broadcast({ type: 'vault:changed', vaultId, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Tree & Index
app.get('/api/vaults/:vault/tree', (req, res) => {
  try {
    res.json({ tree: vaults.getTree(req.params.vault) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.get('/api/vaults/:vault/index', (req, res) => {
  try {
    res.json(vaults.getVaultIndex(req.params.vault));
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

// Files CRUD
app.get('/api/vaults/:vault/file', (req, res) => {
  try {
    const p = String(req.query.path || '');
    res.json(vaults.readFile(req.params.vault, p));
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/file', (req, res) => {
  try {
    const { path: filePath, content } = req.body as { path?: string; content?: string };
    if (!filePath) throw new Error('Missing path');
    const saved = vaults.writeFile(req.params.vault, filePath, content ?? '');
    wsHub.broadcast({
      type: 'file:changed',
      vaultId: req.params.vault,
      path: saved.path,
      mtime: saved.mtime,
      clientId: getClientId(req),
    });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/folder', (req, res) => {
  try {
    const { path: folderPath } = req.body as { path?: string };
    if (!folderPath) throw new Error('Missing path');
    vaults.createFolder(req.params.vault, folderPath);
    wsHub.broadcast({ type: 'tree:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/rename', (req, res) => {
  try {
    const { oldPath, newPath, updateLinks } = req.body as {
      oldPath?: string;
      newPath?: string;
      updateLinks?: boolean;
    };
    if (!oldPath || !newPath) throw new Error('Missing oldPath or newPath');
    const result = vaults.renamePath(req.params.vault, oldPath, newPath, updateLinks ?? true);
    wsHub.broadcast({
      type: 'file:renamed',
      vaultId: req.params.vault,
      path: oldPath,
      newPath,
      clientId: getClientId(req),
    });
    for (const updatedFile of result.updatedFiles) {
      wsHub.broadcast({
        type: 'file:changed',
        vaultId: req.params.vault,
        path: updatedFile,
        clientId: getClientId(req),
      });
    }
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/duplicate', (req, res) => {
  try {
    const { path: filePath } = req.body as { path?: string };
    if (!filePath) throw new Error('Missing path');
    const newPath = vaults.duplicateFile(req.params.vault, filePath);
    wsHub.broadcast({ type: 'tree:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true, path: newPath });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:vault/file', (req, res) => {
  try {
    const p = String(req.query.path || '');
    vaults.deletePath(req.params.vault, p);
    wsHub.broadcast({
      type: 'file:deleted',
      vaultId: req.params.vault,
      path: p,
      clientId: getClientId(req),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Backlinks & Search
app.get('/api/vaults/:vault/backlinks', (req, res) => {
  try {
    const p = String(req.query.path || '');
    res.json(vaults.getBacklinks(req.params.vault, p));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/vaults/:vault/search', (req, res) => {
  try {
    const q = String(req.query.q || '');
    const caseSensitive = req.query.case === 'true';
    const regex = req.query.regex === 'true';
    res.json({ results: vaults.searchVault(req.params.vault, q, { caseSensitive, regex }) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Bases query (legacy JSON) & full Obsidian 1.15.1 YAML/JSON evaluator
app.post('/api/vaults/:vault/base-query', (req, res) => {
  try {
    const rows = vaults.queryBase(req.params.vault, (req.body || {}) as BaseConfig);
    res.json({ rows });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/base-eval', (req, res) => {
  try {
    const { content, viewName } = (req.body || {}) as { content?: string; viewName?: string };
    const evaluated = vaults.evaluateBase(req.params.vault, content ?? '', viewName);
    res.json(evaluated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// File Recovery (.obsidian/file-recovery/)
app.get('/api/vaults/:vault/recovery', (req, res) => {
  try {
    const p = String(req.query.path || '').trim();
    if (p) {
      res.json({ path: p, snapshots: vaults.getRecoverySnapshots(req.params.vault, p) });
    } else {
      res.json({ files: vaults.listRecoveryFiles(req.params.vault) });
    }
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/recovery/restore', (req, res) => {
  try {
    const { path: filePath, snapshotId } = (req.body || {}) as { path?: string; snapshotId?: string };
    if (!filePath || !snapshotId) throw new Error('Missing path or snapshotId');
    const restored = vaults.restoreRecoverySnapshot(req.params.vault, filePath, snapshotId);
    wsHub.broadcast({
      type: 'file:changed',
      vaultId: req.params.vault,
      path: restored.path,
      mtime: restored.mtime,
      clientId: getClientId(req),
    });
    res.json({ ok: true, ...restored });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Trash management (.trash/)
app.get('/api/vaults/:vault/trash', (req, res) => {
  try {
    res.json({ items: vaults.listTrash(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/trash/restore', (req, res) => {
  try {
    const { name, targetFolder } = (req.body || {}) as { name?: string; targetFolder?: string };
    if (!name) throw new Error('Missing trash item name');
    const result = vaults.restoreFromTrash(req.params.vault, name, targetFolder || '');
    wsHub.broadcast({ type: 'tree:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:vault/trash', (req, res) => {
  try {
    const removed = vaults.emptyTrash(req.params.vault);
    res.json({ ok: true, removed });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Workspaces (.obsidian/workspaces.json)
app.get('/api/vaults/:vault/workspaces', (req, res) => {
  try {
    res.json(vaults.getWorkspaces(req.params.vault));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/workspaces', (req, res) => {
  try {
    const saved = vaults.saveWorkspaces(req.params.vault, (req.body || { workspaces: {} }) as WorkspacesDocument);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Note Composer: Merge note into target
app.post('/api/vaults/:vault/merge', (req, res) => {
  try {
    const { sourcePath, targetPath, deleteSource } = (req.body || {}) as {
      sourcePath?: string;
      targetPath?: string;
      deleteSource?: boolean;
    };
    if (!sourcePath || !targetPath) throw new Error('Missing sourcePath or targetPath');
    const result = vaults.mergeNotes(req.params.vault, sourcePath, targetPath, deleteSource ?? true);
    wsHub.broadcast({
      type: 'file:changed',
      vaultId: req.params.vault,
      path: result.targetPath,
      mtime: result.mtime,
      clientId: getClientId(req),
    });
    if (deleteSource ?? true) {
      wsHub.broadcast({
        type: 'file:deleted',
        vaultId: req.params.vault,
        path: sourcePath,
        clientId: getClientId(req),
      });
    }
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/vaults/:vault/property', (req, res) => {
  try {
    const { path: filePath, key, value } = req.body as { path?: string; key?: string; value?: unknown };
    if (!filePath || !key) throw new Error('Missing path or key');
    const saved = vaults.patchNoteProperty(req.params.vault, filePath, key, value);
    wsHub.broadcast({
      type: 'file:changed',
      vaultId: req.params.vault,
      path: filePath,
      mtime: saved.mtime,
      clientId: getClientId(req),
    });
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Config, Bookmarks, Snippets
app.get('/api/vaults/:vault/config', (req, res) => {
  try {
    res.json({ config: vaults.getVaultConfig(req.params.vault) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/config', (req, res) => {
  try {
    const saved = vaults.saveVaultConfig(req.params.vault, (req.body || {}) as Record<string, unknown>);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ config: saved });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/vaults/:vault/bookmarks', (req, res) => {
  try {
    res.json({ bookmarks: vaults.getBookmarks(req.params.vault) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/bookmarks', (req, res) => {
  try {
    const body = req.body as { bookmarks?: unknown[] };
    const saved = vaults.saveBookmarks(req.params.vault, body.bookmarks || []);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ bookmarks: saved });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/vaults/:vault/snippets', (req, res) => {
  try {
    res.json({ snippets: vaults.listSnippets(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/snippets/:name', (req, res) => {
  try {
    const { content } = req.body as { content?: string };
    vaults.saveSnippet(req.params.vault, req.params.name, content ?? '');
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:vault/snippets/:name', (req, res) => {
  try {
    vaults.deleteSnippet(req.params.vault, req.params.name);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Native .obsidian/hotkeys.json
app.get('/api/vaults/:vault/hotkeys', (req, res) => {
  try {
    res.json({ hotkeys: vaults.getHotkeys(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/hotkeys', (req, res) => {
  try {
    const body = (req.body || {}) as { hotkeys?: HotkeysMap };
    const saved = vaults.saveHotkeys(req.params.vault, body.hotkeys || {});
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ hotkeys: saved });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Native .obsidian/graph.json
app.get('/api/vaults/:vault/graph-config', (req, res) => {
  try {
    res.json({ graphConfig: vaults.getGraphConfig(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/graph-config', (req, res) => {
  try {
    const saved = vaults.saveGraphConfig(req.params.vault, (req.body || {}) as GraphConfigDocument);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ graphConfig: saved });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Native .obsidian/themes/
app.get('/api/vaults/:vault/themes', (req, res) => {
  try {
    res.json({ themes: vaults.listThemes(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vaults/:vault/themes/:name', (req, res) => {
  try {
    const { content } = (req.body || {}) as { content?: string };
    vaults.saveTheme(req.params.vault, req.params.name, content ?? '');
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vaults/:vault/themes/:name', (req, res) => {
  try {
    vaults.deleteTheme(req.params.vault, req.params.name);
    wsHub.broadcast({ type: 'config:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Vault-wide Search & Replace
app.post('/api/vaults/:vault/replace', (req, res) => {
  try {
    const body = (req.body || {}) as {
      query?: string;
      replacement?: string;
      caseSensitive?: boolean;
      regex?: boolean;
      paths?: string[];
      dryRun?: boolean;
    };
    if (!body.query) throw new Error('Missing query');
    const result = vaults.replaceInVault(req.params.vault, {
      query: body.query,
      replacement: body.replacement ?? '',
      caseSensitive: Boolean(body.caseSensitive),
      regex: Boolean(body.regex),
      paths: Array.isArray(body.paths) ? body.paths : undefined,
      dryRun: Boolean(body.dryRun),
    });
    if (!result.dryRun && result.filesChanged > 0) {
      wsHub.broadcast({ type: 'tree:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Global Properties View & Key Rename
app.get('/api/vaults/:vault/properties', (req, res) => {
  try {
    res.json({ properties: vaults.listVaultProperties(req.params.vault) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vaults/:vault/properties/rename', (req, res) => {
  try {
    const { oldKey, newKey } = (req.body || {}) as { oldKey?: string; newKey?: string };
    if (!oldKey || !newKey) throw new Error('Missing oldKey or newKey');
    const result = vaults.renameVaultProperty(req.params.vault, oldKey, newKey);
    if (result.updatedFiles.length > 0) {
      wsHub.broadcast({ type: 'tree:changed', vaultId: req.params.vault, clientId: getClientId(req) });
    }
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Attachments & Raw static serving
app.post('/api/vaults/:vault/attachments', upload.single('file'), (req, res) => {
  try {
    if (!req.file) throw new Error('No file uploaded');
    const vaultId = paramStr(req.params.vault);
    const cfg = vaults.getVaultConfig(vaultId);
    const folder = String(cfg.attachmentsFolder || 'attachments').replace(/^\/+|\/+$/g, '');
    const decodedName = decodeMulterFilename(req.file.originalname);
    const orig = path.basename(decodedName).replace(/[^a-zA-Z0-9а-яА-ЯёЁ._ -]/g, '_');
    const stamped = `${Date.now()}_${orig}`;
    const relPath = folder ? `${folder}/${stamped}` : stamped;
    const full = vaults.resolveSafePath(vaultId, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, req.file.buffer);
    wsHub.broadcast({ type: 'tree:changed', vaultId, clientId: getClientId(req) });
    res.json({
      path: relPath,
      name: stamped,
      url: `/api/vaults/${encodeURIComponent(vaultId)}/raw/${relPath}`,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/vaults/:vault/raw/*', (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const paramsMap = req.params as unknown as Record<string, unknown>;
    const rawRel = paramStr(paramsMap['0'] ?? paramsMap['']);
    const full = vaults.resolveSafePath(vaultId, rawRel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const ext = path.extname(full).toLowerCase();
    const inlineSafeMedia = new Set([
      '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp',
      '.mp3', '.wav', '.m4a', '.ogg', '.oga', '.opus', '.flac',
      '.mp4', '.webm', '.ogv', '.mov', '.mkv',
    ]);
    if (!inlineSafeMedia.has(ext)) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    }
    if (['.html', '.htm', '.xhtml', '.xml', '.js', '.mjs'].includes(ext)) {
      res.setHeader('Content-Disposition', 'attachment');
    }
    res.sendFile(full);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Import multiple files
app.post('/api/vaults/:vault/import', upload.array('files', 100), (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const uploadedFiles = (req.files || []) as Express.Multer.File[];
    const targetFolder = String((req.body as { folder?: string })?.folder || '').replace(/^\/+|\/+$/g, '');
    const imported: string[] = [];
    const textExts = new Set(['.md', '.canvas', '.base', '.txt', '.json', '.css', '.yaml', '.yml', '.csv']);
    for (const f of uploadedFiles) {
      const name = path.basename(decodeMulterFilename(f.originalname));
      const rel = targetFolder ? `${targetFolder}/${name}` : name;
      if (textExts.has(path.extname(name).toLowerCase())) {
        vaults.writeFile(vaultId, rel, f.buffer.toString('utf-8'));
      } else {
        const full = vaults.resolveSafePath(vaultId, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, f.buffer);
      }
      imported.push(rel);
    }
    wsHub.broadcast({ type: 'tree:changed', vaultId, clientId: getClientId(req) });
    res.json({ imported });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Export full vault ZIP backup
app.get('/api/vaults/:vault/export-zip', (req, res) => {
  try {
    const root = vaults.getVaultRoot(req.params.vault);
    const safeAscii = req.params.vault.replace(/[^a-zA-Z0-9_-]/g, '_') || 'vault';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeAscii}-backup.zip"; filename*=UTF-8''${encodeURIComponent(req.params.vault)}-backup.zip`
    );
    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (err) => {
      if (!res.headersSent) res.status(500).json({ error: err.message });
    });
    archive.pipe(res);
    archive.directory(root, false);
    void archive.finalize();
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

// Community plugins - list installed plugins
app.get('/api/vaults/:vault/community-plugins', (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const pluginsDir = path.join(vaults.getVaultRoot(vaultId), '.obsidian', 'plugins');
    if (!fs.existsSync(pluginsDir)) {
      res.json({ plugins: [] });
      return;
    }
    const plugins: Array<{ id: string; name: string; version: string; enabled: boolean }> = [];
    const enabledPlugins = new Set<string>();
    const communityPluginsPath = path.join(vaults.getVaultRoot(vaultId), '.obsidian', 'community-plugins.json');
    if (fs.existsSync(communityPluginsPath)) {
      try {
        const enabled = JSON.parse(fs.readFileSync(communityPluginsPath, 'utf-8'));
        if (Array.isArray(enabled)) enabled.forEach((id: string) => enabledPlugins.add(id));
      } catch {}
    }
    for (const dir of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const manifestPath = path.join(pluginsDir, dir.name, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        plugins.push({
          id: manifest.id || dir.name,
          name: manifest.name || dir.name,
          version: manifest.version || '0.0.0',
          enabled: enabledPlugins.has(manifest.id || dir.name),
        });
      } catch {}
    }
    res.json({ plugins });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Community plugins - toggle enable/disable
app.put('/api/vaults/:vault/community-plugins/:pluginId', express.json(), (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const pluginId = paramStr(req.params.pluginId);
    const { enabled } = req.body as { enabled?: boolean };
    const obsidianDir = path.join(vaults.getVaultRoot(vaultId), '.obsidian');
    const communityPluginsPath = path.join(obsidianDir, 'community-plugins.json');
    let enabledPlugins: string[] = [];
    if (fs.existsSync(communityPluginsPath)) {
      try {
        enabledPlugins = JSON.parse(fs.readFileSync(communityPluginsPath, 'utf-8'));
        if (!Array.isArray(enabledPlugins)) enabledPlugins = [];
      } catch {}
    }
    if (enabled && !enabledPlugins.includes(pluginId)) {
      enabledPlugins.push(pluginId);
    } else if (!enabled) {
      enabledPlugins = enabledPlugins.filter((id) => id !== pluginId);
    }
    fs.mkdirSync(obsidianDir, { recursive: true });
    fs.writeFileSync(communityPluginsPath, JSON.stringify(enabledPlugins, null, 2));
    res.json({ pluginId, enabled: enabledPlugins.includes(pluginId) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Community plugins - get plugin main.js script
app.get('/api/vaults/:vault/community-plugins/:pluginId/main.js', (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const pluginId = paramStr(req.params.pluginId);
    const mainPath = path.join(vaults.getVaultRoot(vaultId), '.obsidian', 'plugins', pluginId, 'main.js');
    if (!fs.existsSync(mainPath)) {
      res.status(404).send('Plugin not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.sendFile(mainPath);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Community plugins - get plugin styles.css
app.get('/api/vaults/:vault/community-plugins/:pluginId/styles.css', (req, res) => {
  try {
    const vaultId = paramStr(req.params.vault);
    const pluginId = paramStr(req.params.pluginId);
    const cssPath = path.join(vaults.getVaultRoot(vaultId), '.obsidian', 'plugins', pluginId, 'styles.css');
    if (!fs.existsSync(cssPath)) {
      res.status(404).send('');
      return;
    }
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.sendFile(cssPath);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Serve built client SPA in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

server.listen(PORT, HOST, () => {
  console.log(`[ObsidianWeb] Server running at http://${HOST}:${PORT} (vaults: ${VAULTS_DIR})`);
});
