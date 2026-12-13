import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { FileTreeNode, VaultIndex } from '../src/types';

// The real store and API are loaded only after installing browser shims.
Object.assign(globalThis, {
  localStorage: { getItem: () => null, setItem() {} },
  window: { location: new URL('http://fixture.test/'), addEventListener() {} },
  document: { compatMode: 'CSS1Compat', addEventListener() {}, querySelector: () => null },
  WebSocket: class {}, // No connection is made by the fake socket.
});
const { api } = await import('../src/lib/api.ts');
const { useAppStore: store } = await import('../src/store/useAppStore.ts');
const { readSourceLink, openSourceLink } = await import('../src/lib/sourceLink.ts');
const file = 'Папка/План%20 + 50% #1.md';
const tree: FileTreeNode[] = [{ name: 'Папка', path: 'Папка', type: 'folder', children: [
  { name: file.split('/')[1], path: file, type: 'file' },
] }];
const index = (vaultId: string): VaultIndex => ({ vaultId, notes: [], nodes: [], edges: [], tags: [], propertiesSchema: {} });
const actions: string[] = [];
const target = { vaultId: 'second', path: file };

beforeEach(() => {
  actions.length = 0;
  store.setState({
    workspaceReady: true, authEnabled: true, authenticated: true,
    activeVaultId: 'first', index: index('first'), tree,
    vaults: ['first','second'].map(id => ({ id, name: id, mtime: 1, noteCount: 1 })),
    selectVault: async id => { actions.push(`select:${id}`); store.setState({ activeVaultId: id, index: index(id), tree }); },
    openFile: async path => { actions.push(`open:${store.getState().activeVaultId}/${path}`); },
    toast: () => { actions.push('toast'); },
  });
});

test('source URL: decode exactly once; preserve Cyrillic, spaces, +, %, #', () => {
  const params = new URLSearchParams({vault: 'мой-vault', file});
  assert.deepEqual(readSourceLink(new URLSearchParams(params.toString())), {vaultId: 'мой-vault', path: file});
});

test('source URL: require one vault id and one relative forward-slash file path', () => {
  for (const search of ['', 'vault=one', 'file=one.md', 'vault=&file=f', 'vault=v&file=',
    'vault=v&vault=v&file=f', 'vault=v&file=f&file=f', 'vault=a/b&file=f']) {
    assert.equal(readSourceLink(new URLSearchParams(search)), null, search);
  }
  for (const path of ['/Folder/f.md', 'C:/Folder/f.md', 'Folder\\f.md', './f.md', '../f.md', 'Folder//f.md', 'Folder/', 'a\u0000b']) {
    assert.equal(readSourceLink(new URLSearchParams({vault:'v',file:path})), null, path);
  }
});

test('source opens an existing nested file in the requested vault after selection', async t => {
  t.mock.method(api, 'getTree', async id => { actions.push(`tree:${id}`); return {tree}; });
  await openSourceLink(target);
  assert.deepEqual(actions, ['tree:second', 'select:second', `open:second/${file}`]);
  actions.length = 0;
  await openSourceLink(target);
  assert.deepEqual(actions, ['tree:second', `open:second/${file}`]);
});

test('missing vault/file, folder and wrong-case path never select a vault or open a file', async t => {
  const lookup = t.mock.method(api, 'getTree', async () => ({ tree }));
  await openSourceLink({ vaultId:'unknown', path:file });
  assert.equal(lookup.mock.callCount(), 0);
  for (const path of ['Папка/Нет.md', 'Папка', file.toUpperCase(), file.split('/')[1]]) {
    await openSourceLink({ ...target, path });
  }
  assert.deepEqual(actions, Array(5).fill('toast'));
});

test('online init marks workspace ready only after restoring tabs; an auth gate never marks it ready', async t => {
  let signedIn = false;
  const vaults = store.getState().vaults;
  t.mock.method(api, 'authStatus', async () => ({ authEnabled: true, authenticated: signedIn, envLocked: true, connectedClients: 1 }));
  const list = t.mock.method(api, 'listVaults', async () => ({ vaults }));
  const started = Promise.withResolvers<void>();
  const restored = Promise.withResolvers<void>();
  store.setState({ selectVault: async () => { started.resolve(); await restored.promise; } });
  await store.getState().initApp();
  assert.equal(store.getState().workspaceReady, false);
  assert.equal(list.mock.callCount(), 0);
  signedIn = true;
  const init = store.getState().initApp();
  await started.promise;
  assert.equal(store.getState().workspaceReady, false);
  restored.resolve(); await init;
  assert.equal(store.getState().workspaceReady, true);
});

test('no source lookup before workspace init, while logged out, or after logout during lookup', async t => {
  const lookup = t.mock.method(api, 'getTree', async () => { store.setState({authenticated:false}); return {tree}; });
  store.setState({workspaceReady:false}); await openSourceLink(target);
  store.setState({workspaceReady:true, authenticated:false}); await openSourceLink(target);
  assert.equal(lookup.mock.callCount(), 0);
  store.setState({authenticated:true}); await openSourceLink(target);
  assert.equal(lookup.mock.callCount(), 1); assert.deepEqual(actions, []);
});

test('late response from an abandoned vault cannot replace the active tree, index or sync connection', async t => {
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<{ tree: FileTreeNode[] }>();
  t.mock.method(api, 'getTree', () => { started.resolve(); return response.promise; });
  t.mock.method(api, 'getIndex', async () => index('second'));
  t.mock.method(api, 'getConfig', async () => ({ config: {} }));
  t.mock.method(api, 'getBookmarks', async () => ({ bookmarks: [] }));
  t.mock.method(api, 'listSnippets', async () => ({ snippets: [] }));
  t.mock.method(api, 'getHotkeys', async () => ({ hotkeys: {} }));
  t.mock.method(api, 'listThemes', async () => ({ themes: [] }));
  const selection = store.getInitialState().selectVault('second');
  await started.promise;
  store.setState({ activeVaultId: 'first', index: index('first'), tree: [], wsDisconnect: null });
  response.resolve({ tree }); await selection;
  assert.equal(store.getState().index?.vaultId, 'first');
  assert.deepEqual(store.getState().tree, []);
  assert.equal(store.getState().wsDisconnect, null);
});

test('failed lookup and changes of vault while waiting never open the source', async t => {
  const lookup = t.mock.method(api, 'getTree', async (): Promise<{ tree: FileTreeNode[] }> => { throw Error('offline'); });
  await openSourceLink(target);
  assert.deepEqual(actions, ['toast']); actions.length = 0;
  lookup.mock.mockImplementation(async () => { store.setState({activeVaultId:'other'}); return {tree}; });
  await openSourceLink(target);
  assert.deepEqual(actions, []);
});
