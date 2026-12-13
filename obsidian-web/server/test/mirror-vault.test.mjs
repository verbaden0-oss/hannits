import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { VaultService } = require('../dist/vaultService.js');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-mirror-'));
  const svc = new VaultService(dir);
  const mirror = svc.createVault('Stride', { mirror: true });
  const normal = svc.createVault('Notes');
  return { dir, svc, mirror, normal };
}

test('mirror vault: write creates no recovery snapshot', () => {
  const { svc, mirror } = setup();
  assert.equal(mirror.id, 'stride');
  assert.equal(mirror.mirror, true);
  svc.writeFile('stride', 'Дни/2026-12-10.md', 'one');
  svc.writeFile('stride', 'Дни/2026-12-10.md', 'two');
  assert.deepEqual(svc.getRecoverySnapshots('stride', 'Дни/2026-12-10.md'), []);
});

test('mirror vault: delete leaves nothing in .trash', () => {
  const { dir, svc } = setup();
  svc.writeFile('stride', 'a.md', 'x');
  svc.deletePath('stride', 'a.md');
  assert.equal(fs.existsSync(path.join(dir, 'stride', 'a.md')), false);
  const trash = path.join(dir, 'stride', '.trash');
  assert.equal(fs.existsSync(trash) ? fs.readdirSync(trash).length : 0, 0);
});

test('mirror vault has no welcome note', () => {
  const { dir } = setup();
  assert.equal(fs.existsSync(path.join(dir, 'stride', 'Начало.md')), false);
});

test('normal vault keeps snapshots and trash', () => {
  const { dir, svc, normal } = setup();
  assert.equal(normal.mirror, false);
  svc.writeFile('notes', 'a.md', 'one');
  svc.writeFile('notes', 'a.md', 'two');
  assert.ok(svc.getRecoverySnapshots('notes', 'a.md').length >= 1);
  svc.deletePath('notes', 'a.md');
  assert.ok(fs.readdirSync(path.join(dir, 'notes', '.trash')).length >= 1);
});

test('createVault mirror flag survives service restart', () => {
  const { dir } = setup();
  const again = new VaultService(dir);
  assert.equal(again.isMirrorVault('stride'), true);
  assert.equal(again.isMirrorVault('notes'), false);
  const listed = again.listVaults().find((v) => v.id === 'stride');
  assert.equal(listed.mirror, true);
});
