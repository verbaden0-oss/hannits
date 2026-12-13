import { useAppStore } from '../store/useAppStore';
import { api } from './api';
import { flattenTreeFilePaths } from './markdown';

interface SourceLink {
  vaultId: string;
  path: string;
}

export function readSourceLink(params: URLSearchParams): SourceLink | null {
  // URLSearchParams already decoded these once. A literal %20 or + in a filename is significant.
  const [vaultId, ...otherVaults] = params.getAll('vault');
  const [path, ...otherFiles] = params.getAll('file');
  if (!vaultId || !path || otherVaults.length || otherFiles.length) return null;
  const invalid = /[\\\u0000-\u001f\u007f]|^[a-z]:/i;
  if (invalid.test(vaultId) || vaultId.includes('/') || vaultId.startsWith('.') || vaultId.includes('..')) return null;
  if (invalid.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) return null;
  return { vaultId, path };
}

const ready = (s: ReturnType<typeof useAppStore.getState>) => s.workspaceReady && (!s.authEnabled || s.authenticated);

export async function openSourceLink({ vaultId, path }: SourceLink): Promise<void> {
  const get = useAppStore.getState;
  const start = get();
  if (!ready(start)) return;
  const missing = () => get().toast('Источник не найден в хранилище.', 'error');
  if (!start.vaults.some(v => v.id === vaultId)) return missing();

  try {
    // Check the live tree, not a basename, a wikilink resolver or a stale offline snapshot.
    const { tree } = await api.getTree(vaultId);
    if (!ready(get()) || get().activeVaultId !== start.activeVaultId) return;
    if (!flattenTreeFilePaths(tree).includes(path)) return missing();
    if (start.activeVaultId !== vaultId) await get().selectVault(vaultId);

    const selected = get();
    if (!ready(selected) || selected.activeVaultId !== vaultId || selected.index?.vaultId !== vaultId) return;
    if (start.activeVaultId !== vaultId && !flattenTreeFilePaths(selected.tree).includes(path)) return missing();
    await selected.openFile(path);
  } catch {
    if (ready(get())) get().toast('Не удалось открыть источник.', 'error');
  }
}
