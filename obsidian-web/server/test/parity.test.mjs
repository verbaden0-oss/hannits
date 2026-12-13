import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { AuthManager } = require('../dist/auth.js');
const { ShareService } = require('../dist/shareService.js');
const { VaultService } = require('../dist/vaultService.js');
const { parseBaseContent, evaluateBaseDocument } = require('../dist/baseEngine.js');

function makeTempVaultsDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'obsidian-web-test-'));
}

test('worker.js metadata parity: BOM, ~~~ fences, inline code masking, frontmatterLinks, md links, blocks, footnotes, tasks', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    const md =
      '\uFEFF' +
      [
        '---',
        'status: active',
        'priority: 3',
        'related: "[[Target Note]]"',
        'tags: [work, project/alpha]',
        '---',
        '',
        '# Main Title ^hdr-block',
        '',
        'See [[Second Note|Alias]] and [Doc](Third Note.md) plus inline `[[FakeLink]] #faketag` and [^fn1].',
        '',
        '~~~js',
        'const x = "[[FenceLink]] #fencetag";',
        '~~~',
        '',
        'Paragraph with anchor ^para-1',
        '',
        '- [ ] Open task',
        '- [x] Done task',
        '- [X] Also done',
        '',
        '[^fn1]: Footnote body text',
        '',
      ].join('\n');

    svc.writeFile('main-vault', 'Parity.md', md);
    const read = svc.readFile('main-vault', 'Parity.md');
    assert.ok(!read.content.startsWith('\uFEFF'), 'BOM should be stripped on read');

    const idx = svc.getVaultIndex('main-vault');
    const note = idx.notes.find((n) => n.path === 'Parity.md');
    assert.ok(note, 'Parity.md should be indexed');

    // Links: includes frontmatterLinks, wikilink, markdown internal link, excludes inline/fenced code
    assert.ok(note.frontmatterLinks?.includes('Target Note'), 'frontmatterLinks extracted');
    assert.ok(note.links.includes('Second Note'), 'wikilink extracted');
    assert.ok(note.links.includes('Third Note.md') || note.links.includes('Third Note'), 'internal md link extracted');
    assert.ok(!note.links.includes('FakeLink'), 'inline code link ignored');
    assert.ok(!note.links.includes('FenceLink'), '~~~ fence link ignored');

    // Tags: excludes inline/fenced code
    assert.ok(note.tags.includes('work'));
    assert.ok(note.tags.includes('project/alpha'));
    assert.ok(!note.tags.includes('faketag'));
    assert.ok(!note.tags.includes('fencetag'));

    // Headings & blocks
    assert.equal(note.headings[0]?.text, 'Main Title', 'trailing ^block-id stripped from heading');
    const blockIds = (note.blocks || []).map((b) => b.id);
    assert.ok(blockIds.includes('hdr-block'));
    assert.ok(blockIds.includes('para-1'));

    // Footnotes & tasks
    assert.ok(note.footnotes?.includes('fn1'));
    assert.deepEqual(note.tasks, { total: 3, completed: 2 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('.trash collision numbering (name.ext, name 2.ext, name 3.ext), listTrash, restoreFromTrash, emptyTrash', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    for (let i = 1; i <= 3; i++) {
      svc.writeFile('main-vault', 'Dup.md', `# Version ${i}`);
      svc.deletePath('main-vault', 'Dup.md');
    }
    const items = svc.listTrash('main-vault').map((it) => it.name).sort();
    assert.deepEqual(items, ['Dup 2.md', 'Dup 3.md', 'Dup.md']);

    const restored = svc.restoreFromTrash('main-vault', 'Dup 2.md');
    assert.equal(restored.restoredPath, 'Dup 2.md');
    const content = svc.readFile('main-vault', 'Dup 2.md').content;
    assert.match(content, /Version 2/);

    const removed = svc.emptyTrash('main-vault');
    assert.equal(removed, 2);
    assert.equal(svc.listTrash('main-vault').length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('File Recovery snapshots on write & delete + restore', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile('main-vault', 'RecoverMe.md', '# First state\n');
    // Force snapshot via delete (delete forces snapshot even within min interval)
    svc.deletePath('main-vault', 'RecoverMe.md');

    const tracked = svc.listRecoveryFiles('main-vault');
    assert.ok(tracked.some((f) => f.path === 'RecoverMe.md'));
    const snaps = svc.getRecoverySnapshots('main-vault', 'RecoverMe.md');
    assert.ok(snaps.length >= 1);

    const restored = svc.restoreRecoverySnapshot('main-vault', 'RecoverMe.md', snaps[0].id);
    assert.equal(restored.path, 'RecoverMe.md');
    assert.match(restored.content, /First state/);
    assert.equal(svc.readFile('main-vault', 'RecoverMe.md').content, restored.content);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Workspaces persistence (.obsidian/workspaces.json) and Note Composer mergeNotes', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    const savedWs = svc.saveWorkspaces('main-vault', {
      active: 'Focus',
      workspaces: {
        Focus: {
          name: 'Focus',
          updatedAt: 1700000000000,
          data: { panes: [], activePaneId: 'pane-1', leftSidebarOpen: true, rightSidebarOpen: false },
        },
      },
    });
    assert.equal(savedWs.active, 'Focus');
    assert.equal(svc.getWorkspaces('main-vault').workspaces.Focus.name, 'Focus');

    // Note Composer merge
    svc.writeFile('main-vault', 'Source.md', '---\ntags: [alpha]\n---\nSource body text.\n');
    svc.writeFile('main-vault', 'Target.md', '---\ntags: [beta]\n---\nTarget body text.\n');
    svc.writeFile('main-vault', 'Referrer.md', 'Points to [[Source]] and `[[Source]]`.\n');

    const merged = svc.mergeNotes('main-vault', 'Source.md', 'Target.md', true);
    assert.equal(merged.targetPath, 'Target.md');
    assert.match(merged.content, /Target body text/);
    assert.match(merged.content, /## Source/);
    assert.match(merged.content, /Source body text/);
    assert.ok(merged.updatedFiles.includes('Referrer.md'));

    const refContent = svc.readFile('main-vault', 'Referrer.md').content;
    assert.match(refContent, /Points to \[\[Target\]\]/);
    assert.ok(svc.listTrash('main-vault').some((t) => t.name === 'Source.md'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Extended Search operators: [prop:val], task:, task-todo:, task-done:, -exclude', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile(
      'main-vault',
      'TaskAlpha.md',
      '---\nstatus: active\nowner: alice\n---\n- [ ] Ship feature\n- [x] Write spec\n'
    );
    svc.writeFile(
      'main-vault',
      'TaskBeta.md',
      '---\nstatus: archived\nowner: bob\n---\n- [x] Old done task\n'
    );

    const byProp = svc.searchVault('main-vault', '[status:active]');
    assert.ok(byProp.some((r) => r.path === 'TaskAlpha.md'));
    assert.ok(!byProp.some((r) => r.path === 'TaskBeta.md'));

    const todoRes = svc.searchVault('main-vault', 'task-todo:Ship');
    assert.deepEqual(
      todoRes.map((r) => r.path),
      ['TaskAlpha.md']
    );

    const doneRes = svc.searchVault('main-vault', 'task-done:Old');
    assert.deepEqual(
      doneRes.map((r) => r.path),
      ['TaskBeta.md']
    );

    const negRes = svc.searchVault('main-vault', 'task: -archived');
    assert.ok(negRes.some((r) => r.path === 'TaskAlpha.md'));
    assert.ok(!negRes.some((r) => r.path === 'TaskBeta.md'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Obsidian 1.15.1 YAML .base engine (filters, formulas, groupBy, summaries) + legacy JSON compatibility', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile('main-vault', 'P1.md', '---\nstatus: active\nscore: 10\ntags: [proj]\n---\nOne two three four.\n');
    svc.writeFile('main-vault', 'P2.md', '---\nstatus: active\nscore: 30\ntags: [proj]\n---\nOne two.\n');
    svc.writeFile('main-vault', 'P3.md', '---\nstatus: done\nscore: 50\ntags: [proj]\n---\nDone item.\n');

    const yamlBase = [
      'name: Projects YAML',
      'filters:',
      '  and:',
      '    - \'file.hasTag("proj")\'',
      '    - \'status != "archived"\'',
      'formulas:',
      '  doubled: \'score * 2\'',
      '  label: \'concat(file.name, " (", status, ")")\'',
      'views:',
      '  - type: table',
      '    name: All',
      '    order:',
      '      - file.name',
      '      - status',
      '      - score',
      '      - formula.doubled',
      '    sort:',
      '      - property: score',
      '        direction: DESC',
      '    groupBy:',
      '      property: status',
      '      direction: ASC',
      '    summaries:',
      '      file.name: Count',
      '      score: Sum',
      '      formula.doubled: Avg',
    ].join('\n');

    const res = svc.evaluateBase('main-vault', yamlBase, 'All');
    assert.equal(res.document.format, 'yaml');
    assert.equal(res.rows.length, 3);
    assert.equal(res.rows[0].note.path, 'P3.md');
    assert.equal(res.rows[0].formulas.doubled, 100);
    assert.equal(res.summaries['file.name'], 3);
    assert.equal(res.summaries['score'], 90);
    assert.equal(res.summaries['formula.doubled'], 60);
    assert.equal(res.groups?.length, 2);

    // Legacy JSON .base compatibility
    const legacyJson = JSON.stringify({
      name: 'Legacy Base',
      sourceTag: 'proj',
      viewMode: 'table',
      columns: ['title', 'status', 'score'],
      sortBy: 'score',
      sortDir: 'asc',
      filters: [{ property: 'status', operator: 'eq', value: 'active' }],
    });
    const doc = parseBaseContent(legacyJson);
    assert.equal(doc.format, 'json');
    const legacyRes = evaluateBaseDocument(doc, svc.getVaultIndex('main-vault').notes);
    assert.equal(legacyRes.rows.length, 2);
    assert.equal(legacyRes.rows[0].note.path, 'P1.md');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Live HTTP API end-to-end verification (SPA + REST routes)', async () => {
  const dir = makeTempVaultsDir();
  const serverEntry = path.resolve(import.meta.dirname, '../dist/index.js');
  const child = spawn(process.execPath, [serverEntry], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', VAULTS_DIR: dir,
      LIBRARY_DIR: path.join(dir, '.test-library'), APP_PASSWORD: '', SERVICE_TOKENS: '', AUTH_SECRET: crypto.randomBytes(32).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = new Promise(resolve => child.once('close', resolve));
  const output = createInterface({ input: child.stdout });
  child.stderr.resume();
  try {
    const baseUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Test server did not announce its listener within 30s')), 30_000);
      child.once('error', err => { clearTimeout(timer); reject(err); });
      child.once('close', code => { clearTimeout(timer); reject(new Error(`Test server exited: ${code}`)); });
      output.on('line', line => {
        const m = /^\[ObsidianWeb\] Server running at (http:\/\/127\.0\.0\.1:[1-9]\d*) \(vaults: (.+)\)$/.exec(line);
        if (m && path.resolve(m[2]) === path.resolve(dir)) { clearTimeout(timer); resolve(m[1]); }
      });
    });
    assert.equal((await fetch(`${baseUrl}/api/auth/status`)).status, 200);
    const empty = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(empty.status, 400, 'an absent password field must not change authentication');

    // 1. Built client SPA served at /
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /<div id="root"/i);

    // 2. Write note & inspect /index
    const putRes = await fetch(`${baseUrl}/api/vaults/main-vault/file`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: 'LiveTest.md',
        content: '---\nstatus: live\nscore: 42\n---\n# Live ^blk1\n- [ ] Check API\n',
      }),
    });
    assert.equal(putRes.status, 200);

    const idxRes = await fetch(`${baseUrl}/api/vaults/main-vault/index`);
    const idxData = await idxRes.json();
    const liveNote = idxData.notes.find((n) => n.path === 'LiveTest.md');
    assert.ok(liveNote);
    assert.equal(liveNote.blocks[0]?.id, 'blk1');
    assert.deepEqual(liveNote.tasks, { total: 1, completed: 0 });

    // 3. Evaluate YAML .base via POST /base-eval
    const evalRes = await fetch(`${baseUrl}/api/vaults/main-vault/base-eval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'name: Live\nfilters:\n  and:\n    - \'status == "live"\'\nformulas:\n  plus8: \'score + 8\'\nviews:\n  - type: table\n    name: Main\n    order: [file.name, formula.plus8]\n',
      }),
    });
    assert.equal(evalRes.status, 200);
    const evalData = await evalRes.json();
    assert.equal(evalData.rows.length, 1);
    assert.equal(evalData.rows[0].formulas.plus8, 50);

    // 3b. Search with extended operators via GET /search
    const searchRes = await fetch(
      `${baseUrl}/api/vaults/main-vault/search?q=${encodeURIComponent('[status:live] task-todo:Check')}`
    );
    assert.equal(searchRes.status, 200);
    const searchData = await searchRes.json();
    assert.equal(searchData.results.length, 1);
    assert.equal(searchData.results[0].path, 'LiveTest.md');

    // 4. Workspaces roundtrip
    const wsPut = await fetch(`${baseUrl}/api/vaults/main-vault/workspaces`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: 'Main', workspaces: { Main: { name: 'Main', updatedAt: Date.now(), data: { panes: [], activePaneId: 'p1', leftSidebarOpen: true, rightSidebarOpen: true } } } }),
    });
    assert.equal(wsPut.status, 200);
    const wsGet = await (await fetch(`${baseUrl}/api/vaults/main-vault/workspaces`)).json();
    assert.equal(wsGet.active, 'Main');

    // 5. Delete -> Trash -> Restore & Recovery check
    const delRes = await fetch(`${baseUrl}/api/vaults/main-vault/file?path=LiveTest.md`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const trashData = await (await fetch(`${baseUrl}/api/vaults/main-vault/trash`)).json();
    assert.ok(trashData.items.some((it) => it.name === 'LiveTest.md'));
    const recData = await (await fetch(`${baseUrl}/api/vaults/main-vault/recovery`)).json();
    assert.ok(recData.files.some((f) => f.path === 'LiveTest.md'));
    const restRes = await fetch(`${baseUrl}/api/vaults/main-vault/trash/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'LiveTest.md' }),
    });
    assert.equal(restRes.status, 200);
  } finally {
    output.close();
    child.kill();
    const force = setTimeout(() => child.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(force);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 1 Security: AuthManager rejects forged token missing pwv even with placeholder secret', () => {
  const dir = makeTempVaultsDir();
  try {
    const auth = new AuthManager(dir, 'obsidian-web-local-secret-change-in-prod', 'SuperStrongPass123!');
    assert.equal(auth.isAuthEnabled(), true);

    const validToken = auth.issueToken();
    assert.equal(auth.verifyToken(validToken), true);

    // Forged token without pwv signed with known placeholder secret must be rejected
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 60000 })).toString('base64url');
    const sig = crypto
      .createHmac('sha256', 'obsidian-web-local-secret-change-in-prod')
      .update(payload)
      .digest('base64url');
    assert.equal(auth.verifyToken(`${payload}.${sig}`), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 1 Link Integrity: renamePath preserves colliding basename links and inline code', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile('main-vault', 'Work/Plan.md', '# Work Plan\n');
    svc.writeFile('main-vault', 'Personal/Plan.md', '# Personal Plan\n');
    svc.writeFile(
      'main-vault',
      'Personal/Notes.md',
      'Same folder [[Plan]] stays personal, explicit [[Work/Plan]] updates, and inline `[[Work/Plan]]` is untouched.\n'
    );

    const res = svc.renamePath('main-vault', 'Work/Plan.md', 'Work/Roadmap.md', true);
    assert.ok(res.updatedFiles.includes('Personal/Notes.md'));

    const updated = svc.readFile('main-vault', 'Personal/Notes.md').content;
    assert.match(updated, /Same folder \[\[Plan\]\] stays personal/);
    assert.match(updated, /explicit \[\[Work\/Roadmap\]\] updates/);
    assert.match(updated, /inline `\[\[Work\/Plan\]\]` is untouched/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 1 Conflict Safety: stale baseMtime + onConflict=copy writes conflict copy and force-snapshots original', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    const first = svc.writeFile('main-vault', 'Shared.md', 'Desktop v1\n');
    const second = svc.writeFile('main-vault', 'Shared.md', 'Desktop v2\n');
    // Force disk mtime forward so it is > first.mtime + 1500
    const full = svc.resolveSafePath('main-vault', 'Shared.md');
    const futureDate = new Date(second.mtime + 5000);
    fs.utimesSync(full, futureDate, futureDate);

    const conflictSave = svc.writeFile('main-vault', 'Shared.md', 'Phone offline edit\n', {
      baseMtime: first.mtime,
      onConflict: 'copy',
    });
    assert.equal(conflictSave.conflictCopy, true);
    assert.match(conflictSave.path, /^Shared \(conflict .+\)\.md$/);
    assert.equal(svc.readFile('main-vault', 'Shared.md').content, 'Desktop v2\n');
    assert.equal(svc.readFile('main-vault', conflictSave.path).content, 'Phone offline edit\n');

    const snaps = svc.getRecoverySnapshots('main-vault', 'Shared.md');
    assert.ok(snaps.some((s) => s.content === 'Desktop v2\n'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 4 Performance: incremental getVaultIndex cache updates cleanly on write & delete', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile('main-vault', 'Alpha.md', '# Alpha\nLinks to [[Beta]].\n');
    svc.writeFile('main-vault', 'Beta.md', '# Beta\nBody\n');

    const idx1 = svc.getVaultIndex('main-vault');
    assert.ok(idx1.notes.some((n) => n.path === 'Alpha.md'));
    assert.ok(idx1.edges.some((e) => e.source === 'Alpha.md' && e.target === 'Beta.md'));

    // Second call hits cache cleanly
    const idx2 = svc.getVaultIndex('main-vault');
    assert.equal(idx2.notes.length, idx1.notes.length);

    // Update Alpha and delete Beta -> cache invalidates and updates edges
    const alphaFull = svc.resolveSafePath('main-vault', 'Alpha.md');
    svc.writeFile('main-vault', 'Alpha.md', '# Alpha Updated\nNo links now.\n');
    const future = new Date(Date.now() + 5000);
    fs.utimesSync(alphaFull, future, future);
    svc.deletePath('main-vault', 'Beta.md');

    const idx3 = svc.getVaultIndex('main-vault');
    assert.ok(!idx3.notes.some((n) => n.path === 'Beta.md'));
    const alphaMeta = idx3.notes.find((n) => n.path === 'Alpha.md');
    assert.equal(alphaMeta?.headings[0]?.text, 'Alpha Updated');
    assert.equal(alphaMeta?.links.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 5 Tasks Hub: listTasks skips frontmatter/code and toggleTask flips exact line', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile(
      'main-vault',
      'Todo.md',
      [
        '---',
        'title: My Tasks',
        '---',
        '```md',
        '- [ ] Fake task in code fence',
        '```',
        '- [ ] Real task #work 2026-12-10',
        '- [x] Already done',
      ].join('\n')
    );

    const tasks = svc.listTasks('main-vault').filter((t) => t.path === 'Todo.md');
    assert.equal(tasks.length, 2);
    assert.equal(tasks[0].text, 'Real task #work 2026-12-10');
    assert.equal(tasks[0].done, false);
    assert.deepEqual(tasks[0].tags, ['work']);
    assert.equal(tasks[0].dueDate, '2026-12-10');

    const toggled = svc.toggleTask('main-vault', 'Todo.md', tasks[0].line);
    assert.equal(toggled.done, true);

    const after = svc.listTasks('main-vault').filter((t) => t.path === 'Todo.md');
    assert.equal(after[0].done, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 5 Mini-Publish: ShareService create, password gate, public read, and revoke', () => {
  const dir = makeTempVaultsDir();
  try {
    const svc = new VaultService(dir);
    svc.writeFile('main-vault', 'PublicDoc.md', '# Hello World\nSecret content.\n');
    const root = svc.getVaultRoot('main-vault');
    const shareSvc = new ShareService(dir);

    const share = shareSvc.createShare('main-vault', root, 'PublicDoc.md', { password: 'pass-123', ttlHours: 24 });
    assert.equal(share.hasPassword, true);
    assert.equal(shareSvc.listShares(root).length, 1);

    const locked = shareSvc.resolvePublicShare(share.token);
    assert.equal(locked.status, 'password_required');

    const wrong = shareSvc.resolvePublicShare(share.token, 'wrong');
    assert.equal(wrong.status, 'password_required');

    const ok = shareSvc.resolvePublicShare(share.token, 'pass-123');
    assert.equal(ok.status, 'ok');
    if (ok.status === 'ok') {
      assert.match(ok.content, /Secret content/);
    }

    assert.equal(shareSvc.revokeShare(root, share.token), true);
    assert.equal(shareSvc.resolvePublicShare(share.token, 'pass-123').status, 'not_found');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
