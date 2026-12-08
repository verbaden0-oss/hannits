import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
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
  const port = 14567;
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverEntry = path.resolve(import.meta.dirname, '../dist/index.js');

  const child = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      VAULTS_DIR: dir,
      APP_PASSWORD: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    // Wait until server responds
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${baseUrl}/api/auth/status`);
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(ready, 'Express server should become ready');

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
    child.kill();
    await new Promise((r) => setTimeout(r, 200));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
