import { create } from 'zustand';
import { api, connectSync, setAuthToken } from '../lib/api';
import { applyTemplateVariables, parseFrontmatter, resolveNoteTarget, serializeFrontmatter } from '../lib/markdown';
import {
  cacheFileOffline,
  enqueueOfflineSave,
  flushOfflineQueue,
  getCachedFileOffline,
  listOfflineQueue,
} from '../lib/offlineQueue';
import type {
  BacklinksResult,
  BookmarkItem,
  CssSnippet,
  FileTreeNode,
  HotkeysMap,
  NoteMeta,
  SavedWorkspace,
  SearchFileResult,
  TabKind,
  VaultConfig,
  VaultIndex,
  VaultInfo,
  VaultTheme,
  ViewMode,
  WorkspacePaneState,
  WorkspaceTab,
} from '../types';

export type LeftTab = 'files' | 'search' | 'bookmarks';
export type RightTab = 'backlinks' | 'outgoing' | 'outline' | 'tags' | 'properties' | 'local-graph';

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'error';
}

interface AppState {
  authLoading: boolean;
  authEnabled: boolean;
  envLocked: boolean;
  authenticated: boolean;
  connectedClients: number;
  wsConnected: boolean;

  vaults: VaultInfo[];
  activeVaultId: string;
  tree: FileTreeNode[];
  index: VaultIndex | null;
  config: VaultConfig | null;
  bookmarks: BookmarkItem[];
  snippets: CssSnippet[];
  themes: VaultTheme[];
  hotkeys: HotkeysMap;
  offlinePendingCount: number;

  fileCache: Record<string, { content: string; mtime: number }>;
  backlinksCache: Record<string, BacklinksResult>;

  panes: WorkspacePaneState[];
  activePaneId: string;

  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  leftTab: LeftTab;
  rightTab: RightTab;

  searchQuery: string;
  searchCaseSensitive: boolean;
  searchRegex: boolean;
  searchResults: SearchFileResult[];
  searching: boolean;

  modal:
    | null
    | 'command-palette'
    | 'quick-switcher'
    | 'settings'
    | 'vaults'
    | 'daily-calendar'
    | 'note-composer'
    | 'templates'
    | 'file-recovery'
    | 'workspaces'
    | 'slides'
    | 'audio-recorder';

  toasts: ToastMessage[];
  wsDisconnect: (() => void) | null;

  initApp: () => Promise<void>;
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  selectVault: (vaultId: string) => Promise<void>;
  refreshVaultData: () => Promise<void>;

  openFile: (
    path: string,
    opts?: { paneId?: string; newTab?: boolean; line?: number; viewMode?: ViewMode; skipHistory?: boolean }
  ) => Promise<void>;
  updateFileCache: (path: string, content: string, mtime: number) => void;
  openGraphTab: (paneId?: string) => void;
  closeTab: (paneId: string, tabId: string) => void;
  setActiveTab: (paneId: string, tabId: string) => void;
  togglePinTab: (paneId: string, tabId: string) => void;
  setTabViewMode: (paneId: string, tabId: string, mode: ViewMode) => void;
  navigateHistory: (paneId: string, dir: -1 | 1) => Promise<void>;
  splitPane: () => void;
  closeSplitPane: (paneId: string) => void;
  setActivePane: (paneId: string) => void;

  saveFileContent: (path: string, content: string, silent?: boolean) => Promise<void>;
  createNewNote: (folder?: string, title?: string, initialContent?: string) => Promise<string>;
  createUniqueNote: (folder?: string) => Promise<string>;
  createNewCanvas: (folder?: string, title?: string) => Promise<string>;
  createNewBase: (folder?: string, title?: string) => Promise<string>;
  applyWorkspaceLayout: (data: SavedWorkspace['data']) => Promise<void>;
  createFolder: (folderPath: string) => Promise<void>;
  renameItem: (oldPath: string, newPath: string) => Promise<void>;
  duplicateItem: (path: string) => Promise<void>;
  deleteItem: (path: string) => Promise<void>;

  openOrCreateByWikilink: (target: string, paneId?: string) => Promise<void>;
  openDailyNote: (dateStr?: string) => Promise<void>;
  openRandomNote: () => Promise<void>;
  insertTemplateIntoActiveNote: (templatePath: string) => Promise<void>;
  loadBacklinks: (path: string) => Promise<void>;
  linkUnlinkedMention: (sourcePath: string, targetName: string, line: number) => Promise<void>;

  runSearch: (q?: string) => Promise<void>;
  setSearchOptions: (opts: { caseSensitive?: boolean; regex?: boolean }) => void;

  toggleBookmark: (item: BookmarkItem) => Promise<void>;
  saveBookmarksList: (items: BookmarkItem[]) => Promise<void>;
  updateConfig: (patch: Partial<VaultConfig>) => Promise<void>;
  saveHotkeys: (hotkeys: HotkeysMap) => Promise<void>;
  saveSnippet: (name: string, content: string) => Promise<void>;
  deleteSnippet: (name: string) => Promise<void>;
  saveTheme: (name: string, content: string) => Promise<void>;
  deleteTheme: (name: string) => Promise<void>;

  setLeftSidebar: (open: boolean, tab?: LeftTab) => void;
  setRightSidebar: (open: boolean, tab?: RightTab) => void;
  setModal: (modal: AppState['modal']) => void;
  toast: (text: string, kind?: ToastMessage['kind']) => void;
}

const DEFAULT_CONFIG: VaultConfig = {
  vaultName: 'Main Vault',
  theme: 'dark',
  accentColor: '#8b5cf6',
  fontSize: 16,
  readableLineLength: true,
  defaultViewMode: 'live',
  showLineNumbers: false,
  autoPairBrackets: true,
  useTrash: true,
  autoUpdateLinks: true,
  dailyNotesFolder: 'Daily Notes',
  dailyNotesFormat: 'YYYY-MM-DD',
  dailyNotesTemplate: 'Templates/Ежедневная заметка.md',
  templatesFolder: 'Templates',
  attachmentsFolder: 'attachments',
  enabledSnippets: [],
  corePlugins: {
    backlinks: true,
    outgoingLinks: true,
    outline: true,
    tags: true,
    graph: true,
    canvas: true,
    bases: true,
    dailyNotes: true,
    templates: true,
    bookmarks: true,
    properties: true,
    commandPalette: true,
    quickSwitcher: true,
  },
};

function kindFromPath(p: string): TabKind {
  if (p === '__graph__') return 'graph';
  const low = p.toLowerCase();
  if (low.endsWith('.canvas')) return 'canvas';
  if (low.endsWith('.base')) return 'base';
  if (low.endsWith('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(low)) return 'image';
  if (/\.(mp3|wav|m4a|ogg|oga|opus|flac)$/i.test(low)) return 'audio';
  if (/\.(mp4|webm|ogv|mov|mkv)$/i.test(low)) return 'video';
  return 'note';
}

function isBinaryTabKind(kind: TabKind): boolean {
  return kind === 'graph' || kind === 'image' || kind === 'pdf' || kind === 'audio' || kind === 'video';
}

function titleFromPath(p: string): string {
  if (p === '__graph__') return 'Граф связей';
  const base = p.split('/').pop() || p;
  return base.replace(/\.md$/i, '');
}

function makeInitialPane(): WorkspacePaneState {
  return {
    id: 'pane-1',
    tabs: [],
    activeTabId: null,
    history: [],
    historyIndex: -1,
  };
}

function formatLocalDate(format = 'YYYY-MM-DD', d = new Date()): string {
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return format.replace(/YYYY/g, yyyy).replace(/MM/g, mm).replace(/DD/g, dd);
}

interface PendingSave {
  vaultId: string;
  filePath: string;
  content: string;
  timer: number;
  version: number;
}

const pendingSaves: Record<string, PendingSave> = {};
const saveVersions: Record<string, number> = {};
let searchSeq = 0;

function cancelPendingSavesForPath(vaultId: string, targetPath: string): void {
  const prefix = `${vaultId}:${targetPath}`;
  for (const key of Object.keys(pendingSaves)) {
    if (key === prefix || key.startsWith(`${prefix}/`)) {
      window.clearTimeout(pendingSaves[key].timer);
      delete pendingSaves[key];
    }
  }
}

function cancelAllPendingSaves(): void {
  for (const key of Object.keys(pendingSaves)) {
    window.clearTimeout(pendingSaves[key].timer);
    delete pendingSaves[key];
  }
}

function flushAllPendingSaves(): void {
  for (const key of Object.keys(pendingSaves)) {
    const entry = pendingSaves[key];
    window.clearTimeout(entry.timer);
    delete pendingSaves[key];
    void api.writeFile(entry.vaultId, entry.filePath, entry.content).catch(() => {});
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushAllPendingSaves);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAllPendingSaves();
  });
}

export const useAppStore = create<AppState>((set, get) => ({
  authLoading: true,
  authEnabled: false,
  envLocked: false,
  authenticated: false,
  connectedClients: 1,
  wsConnected: false,

  vaults: [],
  activeVaultId: localStorage.getItem('obsidian_active_vault') || 'main-vault',
  tree: [],
  index: null,
  config: DEFAULT_CONFIG,
  bookmarks: [],
  snippets: [],
  themes: [],
  hotkeys: {},
  offlinePendingCount: 0,

  fileCache: {},
  backlinksCache: {},

  panes: [makeInitialPane()],
  activePaneId: 'pane-1',

  leftSidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  rightSidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  leftTab: 'files',
  rightTab: 'backlinks',

  searchQuery: '',
  searchCaseSensitive: false,
  searchRegex: false,
  searchResults: [],
  searching: false,

  modal: null,
  toasts: [],
  wsDisconnect: null,

  toast: (text, kind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },

  initApp: async () => {
    try {
      const st = await api.authStatus();
      set({
        authLoading: false,
        authEnabled: st.authEnabled,
        envLocked: st.envLocked,
        authenticated: st.authenticated,
        connectedClients: st.connectedClients || 1,
      });
      if (st.authEnabled && !st.authenticated) return;

      const { vaults } = await api.listVaults();
      const savedVault = get().activeVaultId;
      const targetVault = vaults.find((v) => v.id === savedVault)?.id || vaults[0]?.id || 'main-vault';
      set({ vaults });
      await get().selectVault(targetVault);
    } catch (err) {
      set({ authLoading: false });
      get().toast(`Ошибка подключения: ${(err as Error).message}`, 'error');
    }
  },

  login: async (password) => {
    const res = await api.login(password);
    setAuthToken(res.token);
    set({ authenticated: true });
    await get().initApp();
  },

  logout: async () => {
    await api.logout();
    setAuthToken(null);
    get().wsDisconnect?.();
    set({ authenticated: false, wsDisconnect: null });
  },

  selectVault: async (vaultId) => {
    flushAllPendingSaves();
    cancelAllPendingSaves();
    localStorage.setItem('obsidian_active_vault', vaultId);
    get().wsDisconnect?.();
    set({
      activeVaultId: vaultId,
      panes: [makeInitialPane()],
      activePaneId: 'pane-1',
      fileCache: {},
      backlinksCache: {},
    });

    await get().refreshVaultData();

    const disconnect = connectSync(
      vaultId,
      async (msg) => {
        if (msg.type === 'presence' && typeof msg.connectedClients === 'number') {
          set({ connectedClients: msg.connectedClients });
          return;
        }
        if (msg.type === 'file:changed' && msg.path) {
          const saveKey = `${vaultId}:${msg.path}`;
          if (pendingSaves[saveKey]) return;
          try {
            const fresh = await api.readFile(vaultId, msg.path);
            if (pendingSaves[saveKey]) return;
            set((s) => ({
              fileCache: {
                ...s.fileCache,
                [msg.path!]: { content: fresh.content, mtime: fresh.mtime },
              },
            }));
            const indexRes = await api.getIndex(vaultId);
            set({ index: indexRes });
          } catch {
            // ignore
          }
        } else if (msg.type === 'file:renamed' && msg.path && msg.newPath) {
          const oldP = msg.path;
          const newP = msg.newPath;
          set((s) => {
            const nextCache = { ...s.fileCache };
            for (const k of Object.keys(nextCache)) {
              if (k === oldP) {
                nextCache[newP] = nextCache[k];
                delete nextCache[k];
              } else if (k.startsWith(`${oldP}/`)) {
                nextCache[`${newP}${k.slice(oldP.length)}`] = nextCache[k];
                delete nextCache[k];
              }
            }
            const nextPanes = s.panes.map((p) => ({
              ...p,
              tabs: p.tabs.map((t) => {
                if (t.path === oldP) return { ...t, path: newP, title: titleFromPath(newP) };
                if (t.path.startsWith(`${oldP}/`)) {
                  const np = `${newP}${t.path.slice(oldP.length)}`;
                  return { ...t, path: np, title: titleFromPath(np) };
                }
                return t;
              }),
            }));
            return { fileCache: nextCache, panes: nextPanes };
          });
          await get().refreshVaultData();
        } else if (msg.type === 'file:deleted' && msg.path) {
          const delP = msg.path;
          set((s) => {
            const nextCache = { ...s.fileCache };
            for (const k of Object.keys(nextCache)) {
              if (k === delP || k.startsWith(`${delP}/`)) delete nextCache[k];
            }
            const nextPanes = s.panes.map((p) => {
              const remaining = p.tabs.filter((t) => t.path !== delP && !t.path.startsWith(`${delP}/`));
              const activeStillExists = remaining.some((t) => t.id === p.activeTabId);
              return {
                ...p,
                tabs: remaining,
                activeTabId: activeStillExists ? p.activeTabId : remaining[0]?.id || null,
              };
            });
            return { fileCache: nextCache, panes: nextPanes };
          });
          await get().refreshVaultData();
        } else if (msg.type === 'tree:changed' || msg.type === 'config:changed') {
          await get().refreshVaultData();
        } else if (msg.type === 'vault:changed') {
          const { vaults } = await api.listVaults();
          set({ vaults });
        }
      },
      (connected) => {
        set({ wsConnected: connected });
        if (connected) {
          void flushOfflineQueue(vaultId, (p, c) => api.writeFile(vaultId, p, c)).then(
            async ({ flushed, remaining }) => {
              set({ offlinePendingCount: remaining });
              if (flushed > 0) {
                get().toast(`Синхронизировано офлайн-правок: ${flushed}`, 'success');
                await get().refreshVaultData();
              }
            }
          );
        }
      }
    );
    set({ wsDisconnect: disconnect });

    const notes = get().index?.notes || [];
    const welcome =
      notes.find((n) => n.path === 'Добро пожаловать.md') ||
      notes.find((n) => n.ext === '.md') ||
      notes[0];
    if (welcome) {
      await get().openFile(welcome.path);
    }
  },

  refreshVaultData: async () => {
    const vaultId = get().activeVaultId;
    const [treeRes, indexRes, cfgRes, bmRes, snipRes, hkRes, themeRes, offlineList] = await Promise.all([
      api.getTree(vaultId),
      api.getIndex(vaultId),
      api.getConfig(vaultId),
      api.getBookmarks(vaultId),
      api.listSnippets(vaultId),
      api.getHotkeys(vaultId).catch(() => ({ hotkeys: {} })),
      api.listThemes(vaultId).catch(() => ({ themes: [] })),
      listOfflineQueue(vaultId).catch(() => []),
    ]);
    set({
      tree: treeRes.tree,
      index: indexRes,
      config: { ...DEFAULT_CONFIG, ...cfgRes.config },
      bookmarks: bmRes.bookmarks,
      snippets: snipRes.snippets,
      hotkeys: hkRes.hotkeys,
      themes: themeRes.themes,
      offlinePendingCount: offlineList.length,
    });
  },

  updateFileCache: (filePath, content, mtime) => {
    set((s) => ({
      fileCache: { ...s.fileCache, [filePath]: { content, mtime } },
    }));
  },

  openFile: async (filePath, opts = {}) => {
    const state = get();
    const vaultId = state.activeVaultId;
    const paneId = opts.paneId || state.activePaneId || 'pane-1';
    const kind = kindFromPath(filePath);

    if (!isBinaryTabKind(kind)) {
      const cached = state.fileCache[filePath];
      if (!cached) {
        try {
          const res = await api.readFile(vaultId, filePath);
          void cacheFileOffline(vaultId, filePath, res.content, res.mtime);
          set((s) => ({
            fileCache: { ...s.fileCache, [filePath]: { content: res.content, mtime: res.mtime } },
          }));
        } catch (err) {
          const offline = await getCachedFileOffline(vaultId, filePath);
          if (offline) {
            set((s) => ({
              fileCache: { ...s.fileCache, [filePath]: { content: offline.content, mtime: offline.mtime } },
            }));
            get().toast('Открыто из офлайн-кэша (IndexedDB)', 'info');
          } else {
            get().toast(`Не удалось открыть файл: ${(err as Error).message}`, 'error');
            return;
          }
        }
      }
    }

    const defaultMode: ViewMode = state.config?.defaultViewMode || 'live';
    set((s) => {
      const panes = s.panes.map((pane) => {
        if (pane.id !== paneId) return pane;
        const existing = pane.tabs.find((t) => t.path === filePath);
        if (existing && !opts.newTab) {
          const updatedTabs = pane.tabs.map((t) =>
            t.id === existing.id
              ? {
                  ...t,
                  scrollToLine: opts.line,
                  viewMode: opts.viewMode || t.viewMode,
                }
              : t
          );
          if (opts.skipHistory) {
            return { ...pane, tabs: updatedTabs, activeTabId: existing.id };
          }
          const nextHist = [...pane.history.slice(0, pane.historyIndex + 1)];
          if (nextHist[nextHist.length - 1] !== filePath) nextHist.push(filePath);
          return {
            ...pane,
            tabs: updatedTabs,
            activeTabId: existing.id,
            history: nextHist,
            historyIndex: nextHist.length - 1,
          };
        }
        const newTab: WorkspaceTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind,
          path: filePath,
          title: titleFromPath(filePath),
          viewMode: opts.viewMode || defaultMode,
          scrollToLine: opts.line,
        };
        if (opts.skipHistory) {
          return { ...pane, tabs: [...pane.tabs, newTab], activeTabId: newTab.id };
        }
        const nextHist = [...pane.history.slice(0, pane.historyIndex + 1), filePath];
        return {
          ...pane,
          tabs: [...pane.tabs, newTab],
          activeTabId: newTab.id,
          history: nextHist,
          historyIndex: nextHist.length - 1,
        };
      });
      return { panes, activePaneId: paneId };
    });

    if (kind === 'note') {
      void get().loadBacklinks(filePath);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      set({ leftSidebarOpen: false });
    }
  },

  openGraphTab: (paneId) => {
    const pid = paneId || get().activePaneId || 'pane-1';
    set((s) => ({
      panes: s.panes.map((p) => {
        if (p.id !== pid) return p;
        const existing = p.tabs.find((t) => t.kind === 'graph');
        if (existing) return { ...p, activeTabId: existing.id };
        const tab: WorkspaceTab = {
          id: `tab-graph-${Date.now()}`,
          kind: 'graph',
          path: '__graph__',
          title: 'Граф связей',
          viewMode: 'reading',
        };
        return { ...p, tabs: [...p.tabs, tab], activeTabId: tab.id };
      }),
      activePaneId: pid,
    }));
  },

  closeTab: (paneId, tabId) => {
    set((s) => ({
      panes: s.panes.map((p) => {
        if (p.id !== paneId) return p;
        const idx = p.tabs.findIndex((t) => t.id === tabId);
        if (idx === -1) return p;
        const nextTabs = p.tabs.filter((t) => t.id !== tabId);
        let nextActive = p.activeTabId;
        if (p.activeTabId === tabId) {
          nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)]?.id || null;
        }
        return { ...p, tabs: nextTabs, activeTabId: nextActive };
      }),
    }));
  },

  setActiveTab: (paneId, tabId) => {
    const pane = get().panes.find((p) => p.id === paneId);
    const tab = pane?.tabs.find((t) => t.id === tabId);
    set((s) => ({
      panes: s.panes.map((p) => (p.id === paneId ? { ...p, activeTabId: tabId } : p)),
      activePaneId: paneId,
    }));
    if (tab && tab.kind === 'note') {
      void get().loadBacklinks(tab.path);
    }
  },

  togglePinTab: (paneId, tabId) => {
    set((s) => ({
      panes: s.panes.map((p) =>
        p.id === paneId
          ? { ...p, tabs: p.tabs.map((t) => (t.id === tabId ? { ...t, pinned: !t.pinned } : t)) }
          : p
      ),
    }));
  },

  setTabViewMode: (paneId, tabId, mode) => {
    set((s) => ({
      panes: s.panes.map((p) =>
        p.id === paneId
          ? { ...p, tabs: p.tabs.map((t) => (t.id === tabId ? { ...t, viewMode: mode } : t)) }
          : p
      ),
    }));
  },

  navigateHistory: async (paneId, dir) => {
    const pane = get().panes.find((p) => p.id === paneId);
    if (!pane) return;
    const nextIdx = pane.historyIndex + dir;
    if (nextIdx < 0 || nextIdx >= pane.history.length) return;
    const targetPath = pane.history[nextIdx];
    await get().openFile(targetPath, { paneId, skipHistory: true });
    set((s) => ({
      panes: s.panes.map((p) => (p.id === paneId ? { ...p, historyIndex: nextIdx } : p)),
    }));
  },

  splitPane: () => {
    const state = get();
    if (state.panes.length >= 2) return;
    const first = state.panes[0];
    const activeTab = first.tabs.find((t) => t.id === first.activeTabId);
    const newPaneId = 'pane-2';
    const clonedTab: WorkspaceTab | null = activeTab
      ? { ...activeTab, id: `tab-${Date.now()}-split` }
      : null;
    set({
      panes: [
        ...state.panes,
        {
          id: newPaneId,
          tabs: clonedTab ? [clonedTab] : [],
          activeTabId: clonedTab ? clonedTab.id : null,
          history: clonedTab ? [clonedTab.path] : [],
          historyIndex: clonedTab ? 0 : -1,
        },
      ],
      activePaneId: newPaneId,
    });
  },

  closeSplitPane: (paneId) => {
    const state = get();
    if (state.panes.length <= 1) return;
    const remaining = state.panes.filter((p) => p.id !== paneId);
    set({
      panes: remaining,
      activePaneId: remaining[0].id,
    });
  },

  setActivePane: (paneId) => set({ activePaneId: paneId }),

  saveFileContent: async (filePath, content, silent = false) => {
    const vaultId = get().activeVaultId;
    const saveKey = `${vaultId}:${filePath}`;
    const version = (saveVersions[saveKey] || 0) + 1;
    saveVersions[saveKey] = version;

    set((s) => ({
      fileCache: {
        ...s.fileCache,
        [filePath]: { content, mtime: Date.now() },
      },
    }));

    if (pendingSaves[saveKey]) {
      window.clearTimeout(pendingSaves[saveKey].timer);
    }
    const timer = window.setTimeout(async () => {
      delete pendingSaves[saveKey];
      try {
        const res = await api.writeFile(vaultId, filePath, content);
        void cacheFileOffline(vaultId, filePath, content, res.mtime);
        // Only update mtime if user has not typed newer content while PUT was in flight
        if (saveVersions[saveKey] === version && get().activeVaultId === vaultId) {
          set((s) => {
            const cur = s.fileCache[filePath];
            if (!cur) return s;
            return {
              fileCache: {
                ...s.fileCache,
                [filePath]: { content: cur.content, mtime: res.mtime },
              },
            };
          });
          const indexRes = await api.getIndex(vaultId);
          if (get().activeVaultId === vaultId) {
            set({ index: indexRes });
          }
          if (filePath.endsWith('.md')) {
            void get().loadBacklinks(filePath);
          }
        }
      } catch (err) {
        void cacheFileOffline(vaultId, filePath, content, Date.now());
        const pending = await enqueueOfflineSave(vaultId, filePath, content);
        set({ offlinePendingCount: pending });
        if (!silent) {
          get().toast(`Офлайн-сохранение в очередь (${pending}): ${(err as Error).message}`, 'info');
        }
      }
    }, 350);

    pendingSaves[saveKey] = { vaultId, filePath, content, timer, version };
  },

  createNewNote: async (folder = '', title, initialContent) => {
    const vaultId = get().activeVaultId;
    const notes = get().index?.notes || [];
    const baseName = (title || 'Без названия').replace(/\.md$/i, '');
    let candidate = folder ? `${folder}/${baseName}.md` : `${baseName}.md`;
    let idx = 1;
    while (notes.some((n) => n.path.toLowerCase() === candidate.toLowerCase())) {
      candidate = folder ? `${folder}/${baseName} ${idx}.md` : `${baseName} ${idx}.md`;
      idx++;
    }
    const displayTitle = candidate.split('/').pop()?.replace(/\.md$/i, '') || baseName;
    const body =
      initialContent ??
      `---\ncreated: ${formatLocalDate()}\ntags: []\n---\n\n# ${displayTitle}\n\n`;
    await api.writeFile(vaultId, candidate, body);
    await get().refreshVaultData();
    await get().openFile(candidate);
    return candidate;
  },

  createUniqueNote: async (folder) => {
    const cfg = get().config;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = cfg?.uniqueNoteFormat || 'YYYYMMDDHHmm';
    const zkId = fmt
      .replace(/YYYY/g, String(now.getFullYear()))
      .replace(/MM/g, pad(now.getMonth() + 1))
      .replace(/DD/g, pad(now.getDate()))
      .replace(/HH/g, pad(now.getHours()))
      .replace(/mm/g, pad(now.getMinutes()))
      .replace(/ss/g, pad(now.getSeconds()));
    const targetFolder = folder !== undefined ? folder : cfg?.uniqueNoteFolder || '';
    const body = `---\nid: "${zkId}"\ncreated: ${formatLocalDate()}\ntags: [zettelkasten]\n---\n\n# ${zkId}\n\n`;
    return get().createNewNote(targetFolder, zkId, body);
  },

  createNewCanvas: async (folder = '', title = 'Новая доска') => {
    const vaultId = get().activeVaultId;
    const notes = get().index?.notes || [];
    const baseName = title.replace(/\.canvas$/i, '');
    let candidate = folder ? `${folder}/${baseName}.canvas` : `${baseName}.canvas`;
    let idx = 1;
    while (notes.some((n) => n.path.toLowerCase() === candidate.toLowerCase())) {
      candidate = folder ? `${folder}/${baseName} ${idx}.canvas` : `${baseName} ${idx}.canvas`;
      idx++;
    }
    const emptyCanvas = JSON.stringify(
      {
        nodes: [
          {
            id: `node-${Date.now()}`,
            type: 'text',
            text: `### ${baseName}\nДвойной клик для редактирования`,
            x: 120,
            y: 120,
            width: 260,
            height: 140,
            color: '5',
          },
        ],
        edges: [],
      },
      null,
      2
    );
    await api.writeFile(vaultId, candidate, emptyCanvas);
    await get().refreshVaultData();
    await get().openFile(candidate);
    return candidate;
  },

  createNewBase: async (folder = '', title = 'Новая база') => {
    const vaultId = get().activeVaultId;
    const notes = get().index?.notes || [];
    const baseName = title.replace(/\.base$/i, '');
    let candidate = folder ? `${folder}/${baseName}.base` : `${baseName}.base`;
    let idx = 1;
    while (notes.some((n) => n.path.toLowerCase() === candidate.toLowerCase())) {
      candidate = folder ? `${folder}/${baseName} ${idx}.base` : `${baseName} ${idx}.base`;
      idx++;
    }
    const yamlContent = [
      `name: ${baseName}`,
      `filters:`,
      `  and:`,
      `    - 'file.ext == "md"'`,
      `formulas:`,
      `  words_label: 'concat(file.words, " слов")'`,
      `views:`,
      `  - type: table`,
      `    name: Таблица`,
      `    order:`,
      `      - file.name`,
      `      - status`,
      `      - priority`,
      `      - tags`,
      `      - formula.words_label`,
      `    sort:`,
      `      - property: file.mtime`,
      `        direction: DESC`,
      `    summaries:`,
      `      file.name: Count`,
      `  - type: cards`,
      `    name: Карточки`,
      `    order:`,
      `      - file.name`,
      `      - status`,
      `      - tags`,
      ``,
    ].join('\n');
    await api.writeFile(vaultId, candidate, yamlContent);
    await get().refreshVaultData();
    await get().openFile(candidate);
    return candidate;
  },

  applyWorkspaceLayout: async (data) => {
    const vaultId = get().activeVaultId;
    const panes = Array.isArray(data.panes) && data.panes.length > 0 ? data.panes : [makeInitialPane()];
    const activePaneId = data.activePaneId || panes[0].id;
    const toLoad = new Set<string>();
    for (const p of panes) {
      for (const t of p.tabs) {
        if (!isBinaryTabKind(t.kind)) toLoad.add(t.path);
      }
    }
    const cachePatch: Record<string, { content: string; mtime: number }> = {};
    await Promise.all(
      Array.from(toLoad).map(async (p) => {
        try {
          const res = await api.readFile(vaultId, p);
          cachePatch[p] = { content: res.content, mtime: res.mtime };
        } catch {
          // file may have been deleted since workspace was saved
        }
      })
    );
    set((s) => ({
      fileCache: { ...s.fileCache, ...cachePatch },
      panes,
      activePaneId,
      leftSidebarOpen: data.leftSidebarOpen ?? s.leftSidebarOpen,
      rightSidebarOpen: data.rightSidebarOpen ?? s.rightSidebarOpen,
    }));
  },

  createFolder: async (folderPath) => {
    await api.createFolder(get().activeVaultId, folderPath);
    await get().refreshVaultData();
  },

  renameItem: async (oldPath, newPath) => {
    const vaultId = get().activeVaultId;
    // Flush any pending edit before renaming, then cancel timer for oldPath
    const oldKey = `${vaultId}:${oldPath}`;
    if (pendingSaves[oldKey]) {
      const entry = pendingSaves[oldKey];
      window.clearTimeout(entry.timer);
      delete pendingSaves[oldKey];
      await api.writeFile(entry.vaultId, entry.filePath, entry.content).catch(() => {});
    }
    cancelPendingSavesForPath(vaultId, oldPath);

    const updateLinks = get().config?.autoUpdateLinks !== false;
    const res = await api.renamePath(vaultId, oldPath, newPath, updateLinks);
    set((s) => {
      const nextCache = { ...s.fileCache };
      for (const k of Object.keys(nextCache)) {
        if (k === oldPath) {
          nextCache[newPath] = nextCache[k];
          delete nextCache[k];
        } else if (k.startsWith(`${oldPath}/`)) {
          nextCache[`${newPath}${k.slice(oldPath.length)}`] = nextCache[k];
          delete nextCache[k];
        }
      }
      // Invalidate cache for files whose wikilinks were updated on disk
      for (const updatedFile of res.updatedFiles) {
        delete nextCache[updatedFile];
      }
      const nextPanes = s.panes.map((p) => ({
        ...p,
        tabs: p.tabs.map((t) => {
          if (t.path === oldPath) return { ...t, path: newPath, title: titleFromPath(newPath) };
          if (t.path.startsWith(`${oldPath}/`)) {
            const np = `${newPath}${t.path.slice(oldPath.length)}`;
            return { ...t, path: np, title: titleFromPath(np) };
          }
          return t;
        }),
      }));
      return { fileCache: nextCache, panes: nextPanes };
    });
    // Reload any currently open tabs whose links were updated on disk
    const openPaths = new Set(get().panes.flatMap((p) => p.tabs.map((t) => t.path)));
    for (const updatedFile of res.updatedFiles) {
      if (openPaths.has(updatedFile)) {
        void api.readFile(vaultId, updatedFile).then((fresh) => {
          get().updateFileCache(updatedFile, fresh.content, fresh.mtime);
        }).catch(() => {});
      }
    }
    await get().refreshVaultData();
    if (res.updatedFiles.length > 0) {
      get().toast(`Переименовано и обновлено ссылок в ${res.updatedFiles.length} заметках`, 'success');
    }
  },

  duplicateItem: async (filePath) => {
    const res = await api.duplicateFile(get().activeVaultId, filePath);
    await get().refreshVaultData();
    await get().openFile(res.path);
  },

  deleteItem: async (filePath) => {
    const vaultId = get().activeVaultId;
    cancelPendingSavesForPath(vaultId, filePath);
    await api.deletePath(vaultId, filePath);
    set((s) => {
      const nextCache = { ...s.fileCache };
      for (const k of Object.keys(nextCache)) {
        if (k === filePath || k.startsWith(`${filePath}/`)) delete nextCache[k];
      }
      return {
        fileCache: nextCache,
        panes: s.panes.map((p) => {
          const remaining = p.tabs.filter((t) => t.path !== filePath && !t.path.startsWith(`${filePath}/`));
          const activeStillExists = remaining.some((t) => t.id === p.activeTabId);
          return {
            ...p,
            tabs: remaining,
            activeTabId: activeStillExists ? p.activeTabId : remaining[0]?.id || null,
          };
        }),
      };
    });
    await get().refreshVaultData();
    get().toast(`Удалено: ${filePath}`, 'info');
  },

  openOrCreateByWikilink: async (target, paneId) => {
    const state = get();
    const notes = state.index?.notes || [];
    const noAlias = target.split('|')[0];
    const hashIdx = noAlias.indexOf('#');
    const clean = (hashIdx >= 0 ? noAlias.slice(0, hashIdx) : noAlias).trim();
    const subpath = hashIdx >= 0 ? noAlias.slice(hashIdx + 1).trim() : undefined;

    let resolved: NoteMeta | null = null;
    if (!clean && subpath) {
      // Same-file anchor [[#Heading]] or [[#^block-id]]
      const activePane = state.panes.find((p) => p.id === (paneId || state.activePaneId));
      const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId);
      if (activeTab) {
        resolved = notes.find((n) => n.path === activeTab.path) || null;
      }
    } else {
      resolved = resolveNoteTarget(notes, clean);
    }

    if (resolved) {
      let line: number | undefined;
      if (subpath) {
        if (subpath.startsWith('^')) {
          const blkId = subpath.slice(1).toLowerCase();
          const blk = (resolved.blocks || []).find((b) => b.id.toLowerCase() === blkId);
          if (blk) line = blk.line;
        } else {
          const hLow = subpath.toLowerCase();
          const hd = resolved.headings.find((h) => h.text.toLowerCase() === hLow);
          if (hd) line = hd.line;
        }
      }
      await get().openFile(resolved.path, { paneId, line });
    } else if (clean) {
      const path = clean.endsWith('.md') || clean.endsWith('.canvas') || clean.endsWith('.base') ? clean : `${clean}.md`;
      if (path.endsWith('.canvas')) {
        await get().createNewCanvas('', clean);
      } else if (path.endsWith('.base')) {
        await get().createNewBase('', clean);
      } else {
        await get().createNewNote('', clean);
      }
    }
  },

  openDailyNote: async (dateStr) => {
    const cfg = get().config || DEFAULT_CONFIG;
    const today = dateStr || formatLocalDate(cfg.dailyNotesFormat || 'YYYY-MM-DD');
    const folder = cfg.dailyNotesFolder || 'Daily Notes';
    const targetPath = `${folder}/${today}.md`;
    const exists = get().index?.notes.some((n) => n.path.toLowerCase() === targetPath.toLowerCase());
    if (exists) {
      await get().openFile(targetPath);
      return;
    }

    let content = `---\ntags: [daily]\ncreated: ${formatLocalDate()}\n---\n\n# ${today}\n\n## Задачи дня\n- [ ] \n\n## Заметки\n`;
    if (cfg.dailyNotesTemplate) {
      try {
        const tpl = await api.readFile(get().activeVaultId, cfg.dailyNotesTemplate);
        content = applyTemplateVariables(tpl.content, today);
      } catch {
        // fallback to default daily note content
      }
    }
    await api.writeFile(get().activeVaultId, targetPath, content);
    await get().refreshVaultData();
    await get().openFile(targetPath);
  },

  openRandomNote: async () => {
    const notes = (get().index?.notes || []).filter((n) => n.ext === '.md');
    if (notes.length === 0) return;
    const pick = notes[Math.floor(Math.random() * notes.length)];
    await get().openFile(pick.path);
  },

  insertTemplateIntoActiveNote: async (templatePath) => {
    const state = get();
    const pane = state.panes.find((p) => p.id === state.activePaneId);
    const tab = pane?.tabs.find((t) => t.id === pane.activeTabId);
    if (!tab || tab.kind !== 'note') {
      state.toast('Откройте Markdown-заметку для вставки шаблона', 'error');
      return;
    }
    const tpl = await api.readFile(state.activeVaultId, templatePath);
    const expanded = applyTemplateVariables(tpl.content, tab.title);
    const current = state.fileCache[tab.path]?.content || '';
    const curParsed = parseFrontmatter(current);
    const tplParsed = parseFrontmatter(expanded);
    const mergedProps = { ...curParsed.properties, ...tplParsed.properties };
    const curBody = curParsed.body.trimEnd();
    const tplBody = tplParsed.body.trimStart();
    const mergedBody = curBody ? `${curBody}\n\n${tplBody}` : tplBody;
    const next = serializeFrontmatter(mergedProps, mergedBody);
    await state.saveFileContent(tab.path, next);
    set({ modal: null });
    state.toast(`Шаблон вставлен: ${titleFromPath(templatePath)}`, 'success');
  },

  loadBacklinks: async (filePath) => {
    try {
      const res = await api.getBacklinks(get().activeVaultId, filePath);
      set((s) => ({ backlinksCache: { ...s.backlinksCache, [filePath]: res } }));
    } catch {
      // ignore
    }
  },

  linkUnlinkedMention: async (sourcePath, targetName, lineNum) => {
    const vaultId = get().activeVaultId;
    const file = await api.readFile(vaultId, sourcePath);
    const lines = file.content.split(/\r?\n/);
    const idx = lineNum - 1;
    if (idx < 0 || idx >= lines.length) return;
    const esc = targetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_\\[])(${esc})([^\\p{L}\\p{N}_\\]]|$)`, 'iu');
    lines[idx] = lines[idx].replace(re, `$1[[${targetName}]]$3`);
    await get().saveFileContent(sourcePath, lines.join('\n'));
    get().toast(`Упоминание связано с [[${targetName}]]`, 'success');
  },

  runSearch: async (q) => {
    const query = q !== undefined ? q : get().searchQuery;
    const seq = ++searchSeq;
    set({ searchQuery: query });
    if (!query.trim()) {
      set({ searchResults: [], searching: false });
      return;
    }
    set({ searching: true });
    try {
      const res = await api.search(
        get().activeVaultId,
        query,
        get().searchCaseSensitive,
        get().searchRegex
      );
      if (seq === searchSeq) {
        set({ searchResults: res.results, searching: false });
      }
    } catch {
      if (seq === searchSeq) {
        set({ searching: false });
      }
    }
  },

  setSearchOptions: (opts) => {
    set((s) => ({
      searchCaseSensitive: opts.caseSensitive ?? s.searchCaseSensitive,
      searchRegex: opts.regex ?? s.searchRegex,
    }));
    void get().runSearch();
  },

  toggleBookmark: async (item) => {
    const curr = get().bookmarks;
    const exists = curr.some(
      (b) => b.type === item.type && b.path === item.path && b.query === item.query && b.title === item.title
    );
    const next = exists
      ? curr.filter(
          (b) => !(b.type === item.type && b.path === item.path && b.query === item.query && b.title === item.title)
        )
      : [...curr, item];
    const res = await api.saveBookmarks(get().activeVaultId, next);
    set({ bookmarks: res.bookmarks });
    get().toast(exists ? 'Удалено из закладок' : 'Добавлено в закладки', 'info');
  },

  saveBookmarksList: async (items) => {
    const res = await api.saveBookmarks(get().activeVaultId, items);
    set({ bookmarks: res.bookmarks });
  },

  updateConfig: async (patch) => {
    const res = await api.saveConfig(get().activeVaultId, patch);
    set({ config: { ...DEFAULT_CONFIG, ...res.config } });
  },

  saveHotkeys: async (hotkeys) => {
    const res = await api.saveHotkeys(get().activeVaultId, hotkeys);
    set({ hotkeys: res.hotkeys });
    get().toast('Горячие клавиши сохранены (.obsidian/hotkeys.json)', 'success');
  },

  saveSnippet: async (name, content) => {
    await api.saveSnippet(get().activeVaultId, name, content);
    await get().refreshVaultData();
  },

  deleteSnippet: async (name) => {
    await api.deleteSnippet(get().activeVaultId, name);
    await get().refreshVaultData();
  },

  saveTheme: async (name, content) => {
    await api.saveTheme(get().activeVaultId, name, content);
    await get().refreshVaultData();
  },

  deleteTheme: async (name) => {
    await api.deleteTheme(get().activeVaultId, name);
    await get().refreshVaultData();
  },

  setLeftSidebar: (open, tab) =>
    set((s) => ({ leftSidebarOpen: open, leftTab: tab ?? s.leftTab })),

  setRightSidebar: (open, tab) =>
    set((s) => ({ rightSidebarOpen: open, rightTab: tab ?? s.rightTab })),

  setModal: (modal) => set({ modal }),
}));
