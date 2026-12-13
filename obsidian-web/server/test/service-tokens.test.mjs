import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { AuthManager } = require('../dist/auth.js');
const { parseServiceTokens, isServiceRequestAllowed } = require('../dist/serviceTokens.js');

const BRIDGE = 'b'.repeat(40);
const COACH = 'c'.repeat(40);
const RAW = JSON.stringify([
  { name: 'bridge', token: BRIDGE, vaults: ['stride'], access: 'write' },
  { name: 'coach', token: COACH, vaults: ['*'], exclude: ['stride'], access: 'read' },
]);

function makeAuth(raw = RAW) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-svc-'));
  return new AuthManager(dir, 'x'.repeat(64), 'secret-password', raw);
}
const req = (method, p, vaultId = null, body = undefined) => ({ method, path: p, vaultId, body });

test('read scope: GET search/index/tree/file allowed in notes vault, hidden files & PUT denied', () => {
  const scope = makeAuth().resolveServiceScope(COACH);
  assert.equal(scope.name, 'coach');
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/notes/search', 'notes')), true);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/notes/index', 'notes')), true);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/notes/tree', 'notes')), true);
  assert.equal(isServiceRequestAllowed(scope, { ...req('GET', '/vaults/notes/file', 'notes'), filePath: 'Дневник/Мысли.md' }), true);
  assert.equal(isServiceRequestAllowed(scope, { ...req('GET', '/vaults/notes/file', 'notes'), filePath: '.obsidian/app.json' }), false);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/notes/file', 'notes')), false);
  assert.equal(isServiceRequestAllowed(scope, req('PUT', '/vaults/notes/file', 'notes')), false);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults')), true);
});

test('read scope: excluded vault stride denied', () => {
  const scope = makeAuth().resolveServiceScope(COACH);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/stride/search', 'stride')), false);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/stride/index', 'stride')), false);
  assert.equal(isServiceRequestAllowed(scope, { ...req('GET', '/vaults/stride/file', 'stride'), filePath: 'README.md' }), false);
});

test('write scope: PUT/DELETE in stride allowed, in other vault denied', () => {
  const scope = makeAuth().resolveServiceScope(BRIDGE);
  assert.equal(isServiceRequestAllowed(scope, req('PUT', '/vaults/stride/file', 'stride', {path:'Дни/Дата.md'})), true);
  assert.equal(isServiceRequestAllowed(scope, {...req('DELETE', '/vaults/stride/file', 'stride'), filePath:'Дни/Дата.md'}), true);
  assert.equal(isServiceRequestAllowed(scope, req('PUT', '/vaults/notes/file', 'notes')), false);
});

test('write scope: POST /api/vaults allowed only for name "Stride"', () => {
  const scope = makeAuth().resolveServiceScope(BRIDGE);
  assert.equal(isServiceRequestAllowed(scope, req('POST', '/vaults', null, { name: 'Stride', mirror: true })), true);
  assert.equal(isServiceRequestAllowed(scope, req('POST', '/vaults', null, { name: 'Other' })), false);
});

test('service tokens never reach non-vault routes', () => {
  const scope = makeAuth().resolveServiceScope(BRIDGE);
  assert.equal(isServiceRequestAllowed(scope, req('POST', '/auth/password')), false);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/library/themes')), false);
});

test('unknown token resolves to null; malformed SERVICE_TOKENS does not crash and yields no scopes', () => {
  assert.equal(makeAuth().resolveServiceScope('z'.repeat(40)), null);
  assert.equal(makeAuth().resolveServiceScope(undefined), null);
  assert.deepEqual(parseServiceTokens('not json'), []);
  assert.deepEqual(parseServiceTokens(JSON.stringify([{ name: 'x', token: 'short', vaults: ['a'], access: 'write' }])), []);
  assert.equal(makeAuth('{broken').resolveServiceScope(BRIDGE), null);
});

test('integration requires APP_PASSWORD; without integration local passwordless mode stays optional', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-auth-policy-'));
  try {
    for (const config of [RAW, 'invalid']) assert.throws(() => new AuthManager(dir, 'x'.repeat(64), '', config), /APP_PASSWORD/);
    assert.equal(new AuthManager(dir, 'x'.repeat(64), '', '').isAuthEnabled(), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('service operations are restricted to search and mirror content, not shared administration', () => {
  const auth = makeAuth();
  const w = auth.resolveServiceScope(BRIDGE), r = auth.resolveServiceScope(COACH);
  assert.equal(isServiceRequestAllowed(w, req('POST', '/vaults', null, { name: 'Stride' })), false);
  assert.equal(isServiceRequestAllowed(w, req('PUT', '/vaults/stride/themes/theme', 'stride')), false);
  assert.equal(isServiceRequestAllowed(w, req('DELETE', '/vaults/stride', 'stride')), false);
  assert.equal(isServiceRequestAllowed(r, req('GET', '/vaults/notes/export-zip', 'notes')), false);
  assert.equal(isServiceRequestAllowed(w, req('PUT', '/vaults/stride/file', 'stride', {path: '.obsidian/app.json'})), false);
});

test('regular session tokens are not service scopes', () => {
  const auth = makeAuth();
  assert.equal(auth.resolveServiceScope(auth.issueToken()), null);
});

function runRequireAuth(auth, { method, url, token, body }) {
  const req = { method, originalUrl: url, path: url.replace(/^\/api/, '').split('?')[0], headers: { authorization: `Bearer ${token}` }, cookies: {}, query: {}, body };
  const res = { locals: {}, statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  let passed = false;
  auth.requireAuth(req, res, () => { passed = true; });
  return { passed, status: res.statusCode };
}

test('requireAuth itself enforces service scope (routes mounted before the /api middleware)', () => {
  const auth = makeAuth();
  assert.deepEqual(runRequireAuth(auth, { method: 'POST', url: '/api/auth/password', token: BRIDGE, body: {} }), { passed: false, status: 403 });
  assert.deepEqual(runRequireAuth(auth, { method: 'PUT', url: '/api/vaults/stride/file', token: BRIDGE, body: {path:'Дни/Дата.md'} }), { passed: true, status: 200 });
  assert.deepEqual(runRequireAuth(auth, { method: 'GET', url: '/api/vaults/stride/search?q=x', token: COACH }), { passed: false, status: 403 });
});

test('write scope may set only graph color groups of its own vault', () => {
  const [scope] = parseServiceTokens(JSON.stringify([{ name: 'persona', token: 'p'.repeat(40), vaults: ['личность'], access: 'write' }]));
  const put = (body, vault = 'личность') => isServiceRequestAllowed(scope, req('PUT', `/vaults/${vault}/graph-config`, vault, body));
  const group = { query: 'path:Утверждения/Что меня выбивает', color: '#e11d48' };
  assert.equal(put({ colorGroups: [group] }), true);
  assert.equal(put({ colorGroups: [] }), true);
  assert.equal(put({ colorGroups: [group] }, 'notes'), false);
  assert.equal(put({ colorGroups: [group], showOrphans: true }), false);
  assert.equal(put({ colorGroups: [{ ...group, color: 'red' }] }), false);
  assert.equal(put({ colorGroups: [{ ...group, extra: 1 }] }), false);
  assert.equal(put({ colorGroups: [{ ...group, query: 'x'.repeat(201) }] }), false);
  assert.equal(put({ colorGroups: Array.from({ length: 21 }, () => group) }), false);
  assert.equal(put(undefined), false);
  assert.equal(isServiceRequestAllowed(scope, req('GET', '/vaults/личность/graph-config', 'личность')), false);
});

test('read scope may not set graph config', () => {
  const [, coach] = parseServiceTokens(RAW);
  assert.equal(isServiceRequestAllowed(coach, req('PUT', '/vaults/notes/graph-config', 'notes', { colorGroups: [] })), false);
});
