import type {
  BacklinksResult,
  BaseConfig,
  BookmarkItem,
  CssSnippet,
  EvaluatedBaseResult,
  FileTreeNode,
  GraphConfigDocument,
  HotkeysMap,
  NoteMeta,
  PublicShareInfo,
  RecoverySnapshot,
  ReplaceInVaultResult,
  SearchFileResult,
  TrackedRecoveryFile,
  TrashItemInfo,
  VaultConfig,
  VaultIndex,
  VaultInfo,
  VaultPropertySummary,
  VaultTaskItem,
  VaultTheme,
  WorkspacesDocument,
} from '../types';

export const CLIENT_ID = `web-${Math.random().toString(36).slice(2, 10)}`;

function getAppBasePath(): string {
  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  const refUrl = manifestLink?.href || window.location.href;
  const basePath = new URL('.', refUrl).pathname;
  return basePath.endsWith('/') ? basePath : `${basePath}/`;
}

export function appUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getAppBasePath();
  return `${base}${path.replace(/^\/+/, '')}`;
}

let authTokenCache: string | null = localStorage.getItem('obsidian_web_token');

export function setAuthToken(token: string | null): void {
  authTokenCache = token;
  if (token) localStorage.setItem('obsidian_web_token', token);
  else localStorage.removeItem('obsidian_web_token');
}

export function getAuthToken(): string | null {
  return authTokenCache;
}

async function req<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Client-Id': CLIENT_ID,
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authTokenCache) {
    headers['Authorization'] = `Bearer ${authTokenCache}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(appUrl(url), {
    ...options,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore
    }
    if (res.status === 401 && !url.startsWith('/api/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('obsidian:unauthorized'));
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  authStatus: () =>
    req<{ authEnabled: boolean; envLocked: boolean; authenticated: boolean; connectedClients: number }>('/api/auth/status'),
  login: (password: string) =>
    req<{ ok: boolean; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () => req<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  setPassword: (password: string | null) =>
    req<{ ok: boolean; authEnabled: boolean; token?: string }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  listVaults: () => req<{ vaults: VaultInfo[] }>('/api/vaults'),
  createVault: (name: string) =>
    req<{ vault: VaultInfo }>('/api/vaults', { method: 'POST', body: JSON.stringify({ name }) }),
  deleteVault: (vaultId: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}`, { method: 'DELETE' }),

  getTree: (vaultId: string) => req<{ tree: FileTreeNode[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/tree`),
  getIndex: (vaultId: string) => req<VaultIndex>(`/api/vaults/${encodeURIComponent(vaultId)}/index`),

  readFile: (vaultId: string, filePath: string) =>
    req<{ path: string; content: string; properties: Record<string, unknown>; body: string; mtime: number; size: number }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/file?path=${encodeURIComponent(filePath)}`
    ),
  writeFile: (
    vaultId: string,
    filePath: string,
    content: string,
    options?: { baseMtime?: number; onConflict?: 'copy' | 'error'; keepalive?: boolean }
  ) => {
    const body = JSON.stringify({
      path: filePath,
      content,
      baseMtime: options?.baseMtime,
      onConflict: options?.onConflict,
    });
    return req<{ path: string; mtime: number; size: number; conflictCopy?: boolean; originalPath?: string }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/file`,
      {
        method: 'PUT',
        body,
        keepalive: Boolean(options?.keepalive && body.length < 55000),
      }
    );
  },
  createFolder: (vaultId: string, folderPath: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/folder`, {
      method: 'POST',
      body: JSON.stringify({ path: folderPath }),
    }),
  renamePath: (vaultId: string, oldPath: string, newPath: string, updateLinks = true) =>
    req<{ ok: boolean; updatedFiles: string[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/rename`, {
      method: 'POST',
      body: JSON.stringify({ oldPath, newPath, updateLinks }),
    }),
  duplicateFile: (vaultId: string, filePath: string) =>
    req<{ ok: boolean; path: string }>(`/api/vaults/${encodeURIComponent(vaultId)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ path: filePath }),
    }),
  deletePath: (vaultId: string, filePath: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/file?path=${encodeURIComponent(filePath)}`, {
      method: 'DELETE',
    }),

  getBacklinks: (vaultId: string, filePath: string) =>
    req<BacklinksResult>(`/api/vaults/${encodeURIComponent(vaultId)}/backlinks?path=${encodeURIComponent(filePath)}`),
  search: (vaultId: string, query: string, caseSensitive = false, regex = false) =>
    req<{ results: SearchFileResult[] }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/search?q=${encodeURIComponent(query)}&case=${caseSensitive}&regex=${regex}`
    ),

  queryBase: (vaultId: string, cfg: BaseConfig) =>
    req<{ rows: NoteMeta[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/base-query`, {
      method: 'POST',
      body: JSON.stringify(cfg),
    }),
  evalBase: (vaultId: string, content: string, viewName?: string) =>
    req<EvaluatedBaseResult>(`/api/vaults/${encodeURIComponent(vaultId)}/base-eval`, {
      method: 'POST',
      body: JSON.stringify({ content, viewName }),
    }),
  patchProperty: (vaultId: string, filePath: string, key: string, value: unknown) =>
    req<{ content: string; mtime: number }>(`/api/vaults/${encodeURIComponent(vaultId)}/property`, {
      method: 'PATCH',
      body: JSON.stringify({ path: filePath, key, value }),
    }),

  listRecoveryFiles: (vaultId: string) =>
    req<{ files: TrackedRecoveryFile[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/recovery`),
  getRecoverySnapshots: (vaultId: string, filePath: string) =>
    req<{ path: string; snapshots: RecoverySnapshot[] }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/recovery?path=${encodeURIComponent(filePath)}`
    ),
  restoreRecoverySnapshot: (vaultId: string, filePath: string, snapshotId: string) =>
    req<{ ok: boolean; path: string; content: string; mtime: number }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/recovery/restore`,
      { method: 'POST', body: JSON.stringify({ path: filePath, snapshotId }) }
    ),

  listTrash: (vaultId: string) =>
    req<{ items: TrashItemInfo[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/trash`),
  restoreFromTrash: (vaultId: string, name: string, targetFolder = '') =>
    req<{ ok: boolean; restoredPath: string }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/trash/restore`,
      { method: 'POST', body: JSON.stringify({ name, targetFolder }) }
    ),
  emptyTrash: (vaultId: string) =>
    req<{ ok: boolean; removed: number }>(`/api/vaults/${encodeURIComponent(vaultId)}/trash`, {
      method: 'DELETE',
    }),

  getWorkspaces: (vaultId: string) =>
    req<WorkspacesDocument>(`/api/vaults/${encodeURIComponent(vaultId)}/workspaces`),
  saveWorkspaces: (vaultId: string, doc: WorkspacesDocument) =>
    req<WorkspacesDocument>(`/api/vaults/${encodeURIComponent(vaultId)}/workspaces`, {
      method: 'PUT',
      body: JSON.stringify(doc),
    }),

  mergeNotes: (vaultId: string, sourcePath: string, targetPath: string, deleteSource = true) =>
    req<{ ok: boolean; targetPath: string; content: string; mtime: number; updatedFiles: string[] }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/merge`,
      { method: 'POST', body: JSON.stringify({ sourcePath, targetPath, deleteSource }) }
    ),

  getConfig: (vaultId: string) =>
    req<{ config: VaultConfig }>(`/api/vaults/${encodeURIComponent(vaultId)}/config`),
  saveConfig: (vaultId: string, config: Partial<VaultConfig>) =>
    req<{ config: VaultConfig }>(`/api/vaults/${encodeURIComponent(vaultId)}/config`, {
      method: 'PUT',
      body: JSON.stringify(config),
    }),

  getBookmarks: (vaultId: string) =>
    req<{ bookmarks: BookmarkItem[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/bookmarks`),
  saveBookmarks: (vaultId: string, bookmarks: BookmarkItem[]) =>
    req<{ bookmarks: BookmarkItem[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/bookmarks`, {
      method: 'PUT',
      body: JSON.stringify({ bookmarks }),
    }),

  listSnippets: (vaultId: string) =>
    req<{ snippets: CssSnippet[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/snippets`),
  saveSnippet: (vaultId: string, name: string, content: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/snippets/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  deleteSnippet: (vaultId: string, name: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/snippets/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),

  getHotkeys: (vaultId: string) =>
    req<{ hotkeys: HotkeysMap }>(`/api/vaults/${encodeURIComponent(vaultId)}/hotkeys`),
  saveHotkeys: (vaultId: string, hotkeys: HotkeysMap) =>
    req<{ hotkeys: HotkeysMap }>(`/api/vaults/${encodeURIComponent(vaultId)}/hotkeys`, {
      method: 'PUT',
      body: JSON.stringify({ hotkeys }),
    }),

  getGraphConfig: (vaultId: string) =>
    req<{ graphConfig: GraphConfigDocument }>(`/api/vaults/${encodeURIComponent(vaultId)}/graph-config`),
  saveGraphConfig: (vaultId: string, graphConfig: GraphConfigDocument) =>
    req<{ graphConfig: GraphConfigDocument }>(`/api/vaults/${encodeURIComponent(vaultId)}/graph-config`, {
      method: 'PUT',
      body: JSON.stringify(graphConfig),
    }),

  listThemes: (vaultId: string) =>
    req<{ themes: VaultTheme[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/themes`),
  saveTheme: (vaultId: string, name: string, content: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/themes/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  deleteTheme: (vaultId: string, name: string) =>
    req<{ ok: boolean }>(`/api/vaults/${encodeURIComponent(vaultId)}/themes/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),

  // Community plugins
  listCommunityPlugins: (vaultId: string) =>
    req<{ plugins: Array<{ id: string; name: string; version: string; enabled: boolean }> }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/community-plugins`
    ),
  toggleCommunityPlugin: (vaultId: string, pluginId: string, enabled: boolean) =>
    req<{ pluginId: string; enabled: boolean }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/community-plugins/${encodeURIComponent(pluginId)}`,
      { method: 'PUT', body: JSON.stringify({ enabled }) }
    ),
  getCommunityPluginScript: (vaultId: string, pluginId: string) =>
    appUrl(`/api/vaults/${encodeURIComponent(vaultId)}/community-plugins/${encodeURIComponent(pluginId)}/main.js`),
  getCommunityPluginStyles: (vaultId: string, pluginId: string) =>
    appUrl(`/api/vaults/${encodeURIComponent(vaultId)}/community-plugins/${encodeURIComponent(pluginId)}/styles.css`),

  replaceInVault: (
    vaultId: string,
    payload: {
      query: string;
      replacement: string;
      caseSensitive?: boolean;
      regex?: boolean;
      paths?: string[];
      dryRun?: boolean;
    }
  ) =>
    req<ReplaceInVaultResult>(`/api/vaults/${encodeURIComponent(vaultId)}/replace`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listVaultProperties: (vaultId: string) =>
    req<{ properties: VaultPropertySummary[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/properties`),
  renameVaultProperty: (vaultId: string, oldKey: string, newKey: string) =>
    req<{ ok: boolean; updatedFiles: string[] }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/properties/rename`,
      { method: 'POST', body: JSON.stringify({ oldKey, newKey }) }
    ),

  uploadAttachment: (vaultId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return req<{ path: string; name: string; url: string }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/attachments`,
      { method: 'POST', body: form }
    );
  },

  importFiles: (vaultId: string, files: FileList | File[], folder = '') => {
    const form = new FormData();
    form.append('folder', folder);
    for (const f of Array.from(files)) {
      form.append('files', f);
    }
    return req<{ imported: string[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/import`, {
      method: 'POST',
      body: form,
    });
  },

  listTasks: (vaultId: string) =>
    req<{ tasks: VaultTaskItem[] }>(`/api/vaults/${encodeURIComponent(vaultId)}/tasks`),

  toggleTask: (vaultId: string, filePath: string, line: number) =>
    req<{ ok: boolean; path: string; line: number; done: boolean; mtime: number; content: string }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/tasks/toggle`,
      { method: 'POST', body: JSON.stringify({ path: filePath, line }) }
    ),

  listShares: (vaultId: string, notePath?: string) =>
    req<{ shares: PublicShareInfo[] }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/shares${
        notePath ? `?path=${encodeURIComponent(notePath)}` : ''
      }`
    ),

  createShare: (vaultId: string, filePath: string, options?: { password?: string; ttlHours?: number }) =>
    req<{ ok: boolean; share: PublicShareInfo }>(`/api/vaults/${encodeURIComponent(vaultId)}/shares`, {
      method: 'POST',
      body: JSON.stringify({ path: filePath, ...options }),
    }),

  revokeShare: (vaultId: string, token: string) =>
    req<{ ok: boolean; revoked: boolean }>(
      `/api/vaults/${encodeURIComponent(vaultId)}/shares/${encodeURIComponent(token)}`,
      { method: 'DELETE' }
    ),

  getPublicShare: async (
    token: string,
    password?: string
  ): Promise<
    | { ok: true; title: string; path: string; vaultId: string; content: string; updatedAt: number }
    | { passwordRequired: true; title: string; vaultId: string }
  > => {
    const headers: Record<string, string> = {};
    if (password) headers['X-Share-Password'] = password;
    const res = await fetch(appUrl(`/api/public/share/${encodeURIComponent(token)}`), { headers });
    const data = (await res.json()) as Record<string, unknown>;
    if (res.status === 401 && data.passwordRequired) {
      return data as { passwordRequired: true; title: string; vaultId: string };
    }
    if (!res.ok) {
      throw new Error(String(data.error || `HTTP ${res.status}`));
    }
    return data as { ok: true; title: string; path: string; vaultId: string; content: string; updatedAt: number };
  },
};

export interface WsSyncMessage {
  type: 'file:changed' | 'file:deleted' | 'file:renamed' | 'tree:changed' | 'config:changed' | 'vault:changed' | 'presence' | 'pong';
  vaultId?: string;
  path?: string;
  newPath?: string;
  mtime?: number;
  connectedClients?: number;
}

export function connectSync(
  vaultId: string,
  onMessage: (msg: WsSyncMessage) => void,
  onStatusChange: (connected: boolean) => void
): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;

  const open = () => {
    if (closed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const tokenPart = authTokenCache ? `&token=${encodeURIComponent(authTokenCache)}` : '';
    const url = `${proto}//${window.location.host}${appUrl('/ws')}?vaultId=${encodeURIComponent(vaultId)}&clientId=${encodeURIComponent(CLIENT_ID)}${tokenPart}`;
    ws = new WebSocket(url);

    ws.onopen = () => {
      onStatusChange(true);
      pingTimer = window.setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data as string) as WsSyncMessage;
        onMessage(parsed);
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      onStatusChange(false);
      if (pingTimer) clearInterval(pingTimer);
      if (!closed) {
        reconnectTimer = window.setTimeout(open, 2500);
      }
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  open();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (pingTimer) clearInterval(pingTimer);
    ws?.close();
  };
}
