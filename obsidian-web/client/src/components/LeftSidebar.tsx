import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpDown,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Database,
  ExternalLink,
  FilePlus2,
  FileText,
  Film,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  LayoutDashboard,
  Music,
  Pencil,
  Plus,
  Replace,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { haptic } from '../lib/mobileNative';
import { useAppStore } from '../store/useAppStore';
import type { BookmarkItem, FileTreeNode } from '../types';

interface LeftSidebarProps {
  embedded?: boolean;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({ embedded = false }) => {
  const leftSidebarOpen = useAppStore((s) => s.leftSidebarOpen);
  const leftTab = useAppStore((s) => s.leftTab);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const tree = useAppStore((s) => s.tree);
  const vaults = useAppStore((s) => s.vaults);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const openFile = useAppStore((s) => s.openFile);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const createNewCanvas = useAppStore((s) => s.createNewCanvas);
  const createNewBase = useAppStore((s) => s.createNewBase);
  const createFolder = useAppStore((s) => s.createFolder);
  const renameItem = useAppStore((s) => s.renameItem);
  const duplicateItem = useAppStore((s) => s.duplicateItem);
  const deleteItem = useAppStore((s) => s.deleteItem);
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);
  const saveBookmarksList = useAppStore((s) => s.saveBookmarksList);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const config = useAppStore((s) => s.config);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const setModal = useAppStore((s) => s.setModal);
  const toast = useAppStore((s) => s.toast);

  const searchQuery = useAppStore((s) => s.searchQuery);
  const searchCaseSensitive = useAppStore((s) => s.searchCaseSensitive);
  const searchRegex = useAppStore((s) => s.searchRegex);
  const searchResults = useAppStore((s) => s.searchResults);
  const searching = useAppStore((s) => s.searching);
  const runSearch = useAppStore((s) => s.runSearch);
  const setSearchOptions = useAppStore((s) => s.setSearchOptions);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'Проекты': true,
    'Заметки': true,
    'Daily Notes': true,
  });
  const [sortMode, setSortMode] = useState<'name-asc' | 'name-desc' | 'mtime-desc' | 'mtime-asc'>('name-asc');
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceText, setReplaceText] = useState('');
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [newBmGroup, setNewBmGroup] = useState('');
  const [bmGroupExpanded, setBmGroupExpanded] = useState<Record<string, boolean>>({});
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [creatingType, setCreatingType] = useState<null | 'note' | 'folder'>(null);
  const [creatingName, setCreatingName] = useState('');
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [createTargetFolder, setCreateTargetFolder] = useState<string>('');
  const [searchInput, setSearchInput] = useState(searchQuery);
  const [moveNodePath, setMoveNodePath] = useState<string | null>(null);
  const [confirmDeleteNode, setConfirmDeleteNode] = useState<FileTreeNode | null>(null);
  const [confirmReplaceInfo, setConfirmReplaceInfo] = useState<{ count: number; files: number } | null>(null);
  const [menuNode, setMenuNode] = useState<{ node: FileTreeNode; x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const renameCommittedRef = useRef(false);
  const searchDebounceRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const activePane = panes.find((p) => p.id === activePaneId);
  const activePath = activePane?.tabs.find((t) => t.id === activePane.activeTabId)?.path;
  const activeVaultName = useMemo(
    () => vaults.find((v) => v.id === activeVaultId)?.name || activeVaultId,
    [vaults, activeVaultId]
  );

  // Sync local search input when global searchQuery changes externally (e.g. tag click)
  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  // Auto-switch away from bookmarks if bookmarks plugin is disabled
  useEffect(() => {
    if (leftTab === 'bookmarks' && config?.corePlugins?.bookmarks === false) {
      setLeftSidebar(leftSidebarOpen, 'files');
    }
  }, [leftTab, leftSidebarOpen, config?.corePlugins?.bookmarks, setLeftSidebar]);

  // Auto-reveal parent folders when active file changes
  useEffect(() => {
    if (!activePath || !activePath.includes('/')) return;
    const parts = activePath.split('/');
    parts.pop();
    setExpanded((prev) => {
      const next = { ...prev };
      let acc = '';
      let changed = false;
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        if (!next[acc]) {
          next[acc] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activePath]);

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!menuNode) return;
    const onWinClick = () => setMenuNode(null);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuNode(null);
    };
    window.addEventListener('click', onWinClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('click', onWinClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [menuNode]);

  const allFolders = useMemo(() => {
    const out: string[] = [''];
    const walk = (nodes: FileTreeNode[]) => {
      for (const n of nodes) {
        if (n.type === 'folder') {
          out.push(n.path);
          if (n.children) walk(n.children);
        }
      }
    };
    walk(tree);
    return out;
  }, [tree]);

  const activeContextFolder = useMemo(() => {
    if (selectedFolder) return selectedFolder;
    if (activePath && activePath.includes('/')) {
      return activePath.slice(0, activePath.lastIndexOf('/'));
    }
    return '';
  }, [selectedFolder, activePath]);

  const toggleFolder = (p: string) =>
    setExpanded((s) => ({ ...s, [p]: !(s[p] ?? false) }));

  const commitRename = async (node: FileTreeNode) => {
    if (renameCommittedRef.current) return;
    renameCommittedRef.current = true;
    let trimmed = renameValue.trim();
    setRenamingPath(null);
    if (!trimmed) return;
    // Preserve original extension if user omitted it when renaming a file
    if (node.type === 'file' && node.ext && !trimmed.includes('.')) {
      trimmed = `${trimmed}${node.ext}`;
    }
    if (trimmed === node.name) return;
    const parent = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : '';
    const nextPath = parent ? `${parent}/${trimmed}` : trimmed;
    try {
      await renameItem(node.path, nextPath);
    } catch (err) {
      toast(`Ошибка переименования: ${(err as Error).message}`, 'error');
    }
  };

  const commitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = creatingName.trim();
    const kind = creatingType;
    const folder = createTargetFolder;
    setCreatingType(null);
    setCreatingName('');
    setCreateTargetFolder('');
    if (!val) return;
    const targetPath = folder ? `${folder}/${val}` : val;
    if (kind === 'folder') {
      await createFolder(targetPath);
      setExpanded((s) => ({ ...s, [targetPath]: true }));
    } else if (kind === 'note') {
      await createNewNote(folder, val);
    }
  };

  const handleDropOnFolder = async (targetFolder: string) => {
    setDragOverFolder(null);
    if (!dragPath || dragPath === targetFolder || dragPath.startsWith(`${targetFolder}/`)) {
      setDragPath(null);
      return;
    }
    const base = dragPath.split('/').pop() || dragPath;
    const dest = targetFolder ? `${targetFolder}/${base}` : base;
    if (dest !== dragPath) {
      await renameItem(dragPath, dest);
    }
    setDragPath(null);
  };

  const fileIcon = (node: FileTreeNode) => {
    const ext = (node.ext || '').toLowerCase();
    if (ext === '.canvas') return <LayoutDashboard className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (ext === '.base') return <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    if (ext === '.pdf') return <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp', '.avif'].includes(ext)) {
      return <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    }
    if (['.mp3', '.wav', '.m4a', '.ogg', '.oga', '.opus', '.flac'].includes(ext)) {
      return <Music className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
    }
    if (['.mp4', '.webm', '.ogv', '.mov', '.mkv'].includes(ext)) {
      return <Film className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    }
    return <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  };

  const sortTreeNodes = (nodes: FileTreeNode[]): FileTreeNode[] => {
    const folders = nodes.filter((n) => n.type === 'folder');
    const files = nodes.filter((n) => n.type === 'file');
    const cmp = (a: FileTreeNode, b: FileTreeNode) => {
      if (sortMode === 'name-desc') return b.name.localeCompare(a.name, undefined, { numeric: true });
      if (sortMode === 'mtime-desc') return (b.mtime || 0) - (a.mtime || 0);
      if (sortMode === 'mtime-asc') return (a.mtime || 0) - (b.mtime || 0);
      return a.name.localeCompare(b.name, undefined, { numeric: true });
    };
    return [
      ...folders.sort(cmp).map((f) => ({ ...f, children: f.children ? sortTreeNodes(f.children) : undefined })),
      ...files.sort(cmp),
    ];
  };

  const sortedTree = useMemo(() => sortTreeNodes(tree), [tree, sortMode]);

  const setAllFoldersExpanded = (open: boolean) => {
    const next: Record<string, boolean> = {};
    const walk = (nodes: FileTreeNode[]) => {
      for (const n of nodes) {
        if (n.type === 'folder') {
          next[n.path] = open;
          if (n.children) walk(n.children);
        }
      }
    };
    walk(tree);
    setExpanded(next);
  };

  const cycleSortMode = () => {
    const order: Array<'name-asc' | 'name-desc' | 'mtime-desc' | 'mtime-asc'> = [
      'name-asc',
      'name-desc',
      'mtime-desc',
      'mtime-asc',
    ];
    const next = order[(order.indexOf(sortMode) + 1) % order.length];
    setSortMode(next);
    const labels: Record<typeof next, string> = {
      'name-asc': 'Сортировка: А → Я',
      'name-desc': 'Сортировка: Я → А',
      'mtime-desc': 'Сортировка: сначала новые',
      'mtime-asc': 'Сортировка: сначала старые',
    };
    toast(labels[next], 'info');
  };

  const handleGlobalReplace = async () => {
    if (!searchQuery.trim()) return;
    setReplaceBusy(true);
    try {
      const preview = await api.replaceInVault(activeVaultId, {
        query: searchQuery,
        replacement: replaceText,
        caseSensitive: searchCaseSensitive,
        regex: searchRegex,
        dryRun: true,
      });
      if (preview.totalReplacements === 0) {
        toast('Совпадений для замены не найдено', 'info');
        return;
      }
      setConfirmReplaceInfo({ count: preview.totalReplacements, files: preview.filesChanged });
    } catch (err) {
      toast(`Ошибка замены: ${(err as Error).message}`, 'error');
    } finally {
      setReplaceBusy(false);
    }
  };

  const executeConfirmedReplace = async () => {
    setConfirmReplaceInfo(null);
    setReplaceBusy(true);
    try {
      const res = await api.replaceInVault(activeVaultId, {
        query: searchQuery,
        replacement: replaceText,
        caseSensitive: searchCaseSensitive,
        regex: searchRegex,
        dryRun: false,
      });
      await refreshVaultData();
      await runSearch();
      toast(`Заменено ${res.totalReplacements} в ${res.filesChanged} файлах`, 'success');
    } catch (err) {
      toast(`Ошибка замены: ${(err as Error).message}`, 'error');
    } finally {
      setReplaceBusy(false);
    }
  };

  const renderTree = (nodes: FileTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const isFolder = node.type === 'folder';
      const isOpen = expanded[node.path] ?? false;
      const isSelected = activePath === node.path;
      const isRenaming = renamingPath === node.path;

      return (
        <div key={node.path}>
          <div
            draggable={!isRenaming}
            onDragStart={() => setDragPath(node.path)}
            onDragEnd={() => {
              setDragPath(null);
              setDragOverFolder(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              const target = isFolder
                ? node.path
                : node.path.includes('/')
                ? node.path.slice(0, node.path.lastIndexOf('/'))
                : '';
              setDragOverFolder(target);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const target = isFolder
                ? node.path
                : node.path.includes('/')
                ? node.path.slice(0, node.path.lastIndexOf('/'))
                : '';
              void handleDropOnFolder(target);
            }}
            onClick={(e) => {
              if (longPressTriggeredRef.current) {
                longPressTriggeredRef.current = false;
                return;
              }
              if (isRenaming) return;
              if (isFolder) {
                setSelectedFolder(node.path);
                toggleFolder(node.path);
              } else {
                const parent = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : '';
                setSelectedFolder(parent);
                void openFile(node.path, { newTab: e.ctrlKey || e.metaKey });
              }
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
              clearLongPress();
              longPressTriggeredRef.current = false;
              const cx = e.clientX;
              const cy = e.clientY;
              longPressOriginRef.current = { x: cx, y: cy };
              longPressTimerRef.current = window.setTimeout(() => {
                longPressTriggeredRef.current = true;
                haptic('medium');
                setMenuNode({ node, x: cx, y: cy });
              }, 500);
            }}
            onPointerMove={(e) => {
              if (!longPressOriginRef.current) return;
              const dx = Math.abs(e.clientX - longPressOriginRef.current.x);
              const dy = Math.abs(e.clientY - longPressOriginRef.current.y);
              if (dx > 10 || dy > 10) clearLongPress();
            }}
            onPointerUp={clearLongPress}
            onPointerCancel={clearLongPress}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenuNode({ node, x: e.clientX, y: e.clientY });
            }}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className={`group flex items-center gap-1.5 pr-2 rounded-lg cursor-pointer transition-colors select-none ${
              embedded ? 'py-2.5 text-sm min-h-[42px]' : 'py-1 text-[13px]'
            } ${
              isFolder && dragOverFolder === node.path
                ? 'bg-violet-500/30 ring-1 ring-violet-400 text-white'
                : isSelected
                ? 'bg-violet-500/20 text-violet-200 font-medium'
                : isFolder && selectedFolder === node.path
                ? 'bg-white/5 text-zinc-100'
                : 'text-zinc-300 hover:bg-white/5'
            }`}
          >
            {isFolder ? (
              <>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-zinc-500 shrink-0 transition-transform duration-150 ${
                    isOpen ? 'rotate-90' : ''
                  }`}
                />
                {isOpen ? (
                  <FolderOpen className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-violet-400/80 shrink-0" />
                )}
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                {fileIcon(node)}
              </>
            )}

            {isRenaming ? (
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => void commitRename(node)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitRename(node);
                  if (e.key === 'Escape') setRenamingPath(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 min-w-0 bg-black/60 border border-violet-500 rounded px-1.5 py-0.5 text-xs text-white outline-none"
              />
            ) : (
              <span className="truncate flex-1">{node.name.replace(/\.md$/i, '')}</span>
            )}

            {!isRenaming && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  renameCommittedRef.current = false;
                  setRenamingPath(node.path);
                  setRenameValue(node.name);
                }}
                title="Переименовать"
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-zinc-400"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}
          </div>
          {isFolder && isOpen && node.children && renderTree(node.children, depth + 1)}
        </div>
      );
    });

  // После всех хуков: ранний выход выше менял их число и ронял React (#300) при сворачивании панели.
  if (!embedded && !leftSidebarOpen) return null;

  return (
    <aside
      onClick={() => menuNode && setMenuNode(null)}
      className={
        embedded
          ? 'w-full flex-1 min-h-0 bg-[var(--bg-secondary)] flex flex-col'
          : 'no-print w-68 md:w-72 shrink-0 border-r border-white/10 bg-[var(--bg-secondary)] flex flex-col h-full z-20 max-md:fixed max-md:left-12 max-md:top-0 max-md:bottom-0 max-md:shadow-2xl'
      }
    >
      {/* Top tab switcher */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/10">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setLeftSidebar(true, 'files')}
            title="Файлы"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              leftTab === 'files' ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Folder className="w-3.5 h-3.5" />
            <span>Файлы</span>
          </button>
          <button
            onClick={() => setLeftSidebar(true, 'search')}
            title="Поиск"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              leftTab === 'search' ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Поиск</span>
          </button>
          {config?.corePlugins?.bookmarks !== false && <button
            onClick={() => setLeftSidebar(true, 'bookmarks')}
            title="Закладки"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              leftTab === 'bookmarks' ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>}
        </div>
        {!embedded && (
          <button
            onClick={() => setLeftSidebar(false)}
            className="md:hidden p-1 rounded hover:bg-white/10 text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* FILES TAB */}
      {leftTab === 'files' && (
        <>
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
            {!embedded ? (
              <button
                onClick={() => setModal('vaults')}
                className="text-xs font-semibold tracking-wide text-zinc-300 hover:text-white truncate cursor-pointer"
                title="Сменить хранилище"
              >
                {activeVaultName}
              </button>
            ) : (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Файлы
              </span>
            )}
            <div className="flex items-center gap-1">
              <button
                title={`Новая заметка${activeContextFolder ? ` в ${activeContextFolder}` : ''}`}
                onClick={() => {
                  setCreateTargetFolder(activeContextFolder);
                  setCreatingType('note');
                  setCreatingName('');
                }}
                className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
              <button
                title={`Новая папка${activeContextFolder ? ` в ${activeContextFolder}` : ''}`}
                onClick={() => {
                  setCreateTargetFolder(activeContextFolder);
                  setCreatingType('folder');
                  setCreatingName('');
                }}
                className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              {config?.corePlugins?.canvas !== false && (
                <button
                  title="Новый Canvas"
                  onClick={() => void createNewCanvas(activeContextFolder)}
                  className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                </button>
              )}
              {config?.corePlugins?.bases !== false && (
                <button
                  title="Новая База (.base)"
                  onClick={() => void createNewBase(activeContextFolder)}
                  className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                title="Изменить сортировку"
                onClick={cycleSortMode}
                className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
              <button
                title="Развернуть все папки"
                onClick={() => setAllFoldersExpanded(true)}
                className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
              </button>
              <button
                title="Свернуть все папки"
                onClick={() => setAllFoldersExpanded(false)}
                className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <ChevronsDownUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {creatingType && (
            <form onSubmit={commitCreate} className="px-2.5 py-2 border-b border-white/10 bg-black/20">
              <input
                autoFocus
                value={creatingName}
                onChange={(e) => setCreatingName(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setCreatingType(null)}
                placeholder={creatingType === 'folder' ? 'Имя папки...' : 'Имя заметки...'}
                className="w-full rounded-lg bg-black/50 border border-violet-500/60 px-2.5 py-1.5 text-xs text-white outline-none"
              />
            </form>
          )}

          <div
            className={`flex-1 overflow-y-auto px-1.5 py-2 space-y-0.5 ${
              dragOverFolder === '' ? 'ring-1 ring-inset ring-violet-500/40 bg-violet-500/5' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              if (e.target === e.currentTarget) setDragOverFolder('');
            }}
            onDragLeave={(e) => {
              if (e.target === e.currentTarget) setDragOverFolder(null);
            }}
            onDrop={(e) => {
              if (e.target === e.currentTarget) void handleDropOnFolder('');
            }}
          >
            {renderTree(sortedTree)}
          </div>
        </>
      )}

      {/* SEARCH TAB */}
      {leftTab === 'search' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b border-white/10 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchInput(val);
                  if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
                  searchDebounceRef.current = window.setTimeout(() => {
                    void runSearch(val);
                  }, 200);
                }}
                placeholder="Поиск (tag:#тег, path:папка, [prop:val], task:, -слово)..."
                className="w-full rounded-lg bg-black/40 border border-white/10 pl-8 pr-7 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
              />
              {searchInput && (
                <button
                  onClick={() => {
                    setSearchInput('');
                    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
                    void runSearch('');
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setSearchOptions({ caseSensitive: !searchCaseSensitive })}
                  className={`px-1.5 py-0.5 rounded border ${
                    searchCaseSensitive
                      ? 'border-violet-500 bg-violet-500/20 text-violet-300'
                      : 'border-white/10 hover:bg-white/5'
                  }`}
                >
                  Aa
                </button>
                <button
                  onClick={() => setSearchOptions({ regex: !searchRegex })}
                  className={`px-1.5 py-0.5 rounded border ${
                    searchRegex
                      ? 'border-violet-500 bg-violet-500/20 text-violet-300'
                      : 'border-white/10 hover:bg-white/5'
                  }`}
                >
                  .*
                </button>
                <button
                  title="Глобальная замена по хранилищу"
                  onClick={() => setReplaceOpen((v) => !v)}
                  className={`px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer ${
                    replaceOpen
                      ? 'border-violet-500 bg-violet-500/20 text-violet-300'
                      : 'border-white/10 hover:bg-white/5'
                  }`}
                >
                  <Replace className="w-3 h-3" />
                </button>
                {searchQuery.trim() && (
                  <button
                    title="Сохранить поиск в закладки"
                    onClick={() =>
                      void toggleBookmark({
                        type: 'search',
                        query: searchQuery.trim(),
                        title: `Поиск: ${searchQuery.trim()}`,
                      })
                    }
                    className="px-1.5 py-0.5 rounded border border-white/10 hover:bg-white/5 cursor-pointer"
                  >
                    <Bookmark className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span>{searching ? 'Поиск...' : `Найдено: ${searchResults.length}`}</span>
            </div>
            {replaceOpen && (
              <div className="flex gap-1.5 pt-1">
                <input
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Заменить на..."
                  className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
                />
                <button
                  disabled={replaceBusy || !searchQuery.trim()}
                  onClick={() => void handleGlobalReplace()}
                  className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-[11px] font-medium shrink-0 cursor-pointer"
                >
                  Заменить
                </button>
              </div>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {searchResults.map((res) => (
              <div
                key={res.path}
                className="rounded-xl border border-white/10 bg-black/20 p-2 space-y-1"
              >
                <button
                  onClick={() => void openFile(res.path, { line: res.matches[0]?.line })}
                  className="text-xs font-semibold text-violet-300 hover:underline text-left w-full truncate cursor-pointer"
                >
                  {res.title}
                </button>
                {res.matches.slice(0, 4).map((m, i) => (
                  <button
                    key={i}
                    onClick={() => void openFile(res.path, { line: m.line })}
                    className="block w-full text-left text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/5 rounded px-1.5 py-0.5 truncate cursor-pointer"
                  >
                    <span className="text-zinc-500 mr-1.5">L{m.line}:</span>
                    {m.text}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOOKMARKS TAB */}
      {leftTab === 'bookmarks' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2 border-b border-white/10 flex gap-1.5">
            <input
              value={newBmGroup}
              onChange={(e) => setNewBmGroup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newBmGroup.trim()) {
                  const title = newBmGroup.trim();
                  setNewBmGroup('');
                  void saveBookmarksList([...bookmarks, { type: 'group', title, items: [] }]);
                }
              }}
              placeholder="Новая группа закладок..."
              className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
            <button
              title="Создать группу"
              onClick={() => {
                if (!newBmGroup.trim()) return;
                const title = newBmGroup.trim();
                setNewBmGroup('');
                void saveBookmarksList([...bookmarks, { type: 'group', title, items: [] }]);
              }}
              className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {bookmarks.length === 0 && (
              <div className="text-xs text-zinc-500 p-4 text-center">
                Закладок пока нет. Нажмите правой кнопкой на файл или папку, чтобы добавить.
              </div>
            )}
            {bookmarks.map((b, idx) => {
              const handleOpenBm = (item: BookmarkItem) => {
                if (item.type === 'file' && item.path) void openFile(item.path);
                else if (item.type === 'folder' && item.path) {
                  setLeftSidebar(true, 'files');
                  setExpanded((s) => ({ ...s, [item.path!]: true }));
                } else if (item.type === 'search' && item.query) {
                  setLeftSidebar(true, 'search');
                  void runSearch(item.query);
                }
              };

              if (b.type === 'group') {
                const isOpen = bmGroupExpanded[b.title] ?? true;
                const children = b.items || [];
                return (
                  <div key={`grp-${b.title}-${idx}`} className="rounded-lg border border-white/5 bg-white/[0.02]">
                    <div
                      onClick={() => setBmGroupExpanded((s) => ({ ...s, [b.title]: !isOpen }))}
                      className="group flex items-center justify-between px-2 py-1.5 text-xs text-zinc-200 cursor-pointer hover:bg-white/5 rounded-lg"
                    >
                      <div className="flex items-center gap-1.5 truncate font-medium">
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        )}
                        <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">{b.title}</span>
                        <span className="text-[10px] text-zinc-500">({children.length})</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {activePath && activePath !== '__graph__' && (
                          <button
                            title="Добавить текущий файл в группу"
                            onClick={(e) => {
                              e.stopPropagation();
                              const added: BookmarkItem = {
                                type: 'file',
                                path: activePath,
                                title: activePath.split('/').pop()?.replace(/\.md$/i, '') || activePath,
                              };
                              const next = bookmarks.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      items: [...(item.items || []).filter((x) => x.path !== activePath), added],
                                    }
                                  : item
                              );
                              void saveBookmarksList(next);
                              toast(`Добавлено в группу «${b.title}»`, 'success');
                            }}
                            className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-violet-300 p-0.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          title="Удалить группу"
                          onClick={(e) => {
                            e.stopPropagation();
                            void saveBookmarksList(bookmarks.filter((_, i) => i !== idx));
                          }}
                          className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isOpen && (
                      <div className="pl-5 pr-1 pb-1 space-y-0.5">
                        {children.length === 0 ? (
                          <div className="text-[11px] text-zinc-500 px-2 py-1">Пусто (наведите и нажмите +)</div>
                        ) : (
                          children.map((child, cIdx) => (
                            <div
                              key={`${child.path || child.query}-${cIdx}`}
                              onClick={() => handleOpenBm(child)}
                              className="group flex items-center justify-between px-2 py-1 rounded-md hover:bg-white/5 text-xs text-zinc-300 cursor-pointer"
                            >
                              <span className="truncate">{child.title}</span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = bookmarks.map((item, i) =>
                                    i === idx
                                      ? { ...item, items: (item.items || []).filter((_, j) => j !== cIdx) }
                                      : item
                                  );
                                  void saveBookmarksList(next);
                                }}
                                className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 p-0.5 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={`${b.path || b.query}-${idx}`}
                  className="group flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/5 text-xs text-zinc-200 cursor-pointer"
                  onClick={() => handleOpenBm(b)}
                >
                  <div className="flex items-center gap-2 truncate">
                    {b.type === 'search' ? (
                      <Search className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : b.type === 'folder' ? (
                      <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    )}
                    <span className="truncate">{b.title}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleBookmark(b);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Context Menu (Mobile Action Sheet via Portal when embedded, floating menu on Desktop) */}
      {menuNode &&
        (() => {
          const itemCls = embedded
            ? 'w-full min-h-[48px] flex items-center gap-3 px-4 rounded-xl hover:bg-white/10 active:bg-white/15 text-sm text-zinc-100 text-left cursor-pointer'
            : 'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-left cursor-pointer';
          const dangerCls = embedded
            ? 'w-full min-h-[48px] flex items-center gap-3 px-4 rounded-xl hover:bg-red-500/20 text-red-400 text-sm text-left cursor-pointer'
            : 'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-red-500/20 text-red-400 text-left cursor-pointer';
          const iconCls = embedded ? 'w-4 h-4 shrink-0 text-zinc-400' : 'w-3.5 h-3.5';

          const menuButtons =
            menuNode.node.type === 'folder' ? (
              <>
                <button
                  onClick={() => {
                    haptic('selection');
                    const p = menuNode.node.path;
                    setExpanded((s) => ({ ...s, [p]: true }));
                    setMenuNode(null);
                    void createNewNote(p);
                  }}
                  className={itemCls}
                >
                  <FilePlus2 className={iconCls} /> Новая заметка здесь
                </button>
                <button
                  onClick={() => {
                    haptic('selection');
                    const p = menuNode.node.path;
                    setExpanded((s) => ({ ...s, [p]: true }));
                    setCreateTargetFolder(p);
                    setCreatingType('folder');
                    setCreatingName('');
                    setMenuNode(null);
                  }}
                  className={itemCls}
                >
                  <FolderPlus className={iconCls} /> Новая папка здесь
                </button>
                {config?.corePlugins?.canvas !== false && (
                  <button
                    onClick={() => {
                      haptic('selection');
                      const p = menuNode.node.path;
                      setExpanded((s) => ({ ...s, [p]: true }));
                      setMenuNode(null);
                      void createNewCanvas(p);
                    }}
                    className={itemCls}
                  >
                    <LayoutDashboard className={iconCls} /> Новый Canvas здесь
                  </button>
                )}
                {config?.corePlugins?.bases !== false && (
                  <button
                    onClick={() => {
                      haptic('selection');
                      const p = menuNode.node.path;
                      setExpanded((s) => ({ ...s, [p]: true }));
                      setMenuNode(null);
                      void createNewBase(p);
                    }}
                    className={itemCls}
                  >
                    <Database className={iconCls} /> Новая база (.base) здесь
                  </button>
                )}
                {config?.corePlugins?.bookmarks !== false && (
                  <button
                    onClick={() => {
                      haptic('selection');
                      const p = menuNode.node.path;
                      const name = menuNode.node.name;
                      setMenuNode(null);
                      void toggleBookmark({ type: 'folder', path: p, title: name });
                    }}
                    className={itemCls}
                  >
                    <Bookmark className={iconCls} /> Папку в закладки
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    haptic('selection');
                    const p = menuNode.node.path;
                    setMenuNode(null);
                    void openFile(p, { newTab: true });
                  }}
                  className={itemCls}
                >
                  <ExternalLink className={iconCls} /> Открыть в новой вкладке
                </button>
                {config?.corePlugins?.bookmarks !== false && (
                  <button
                    onClick={() => {
                      haptic('selection');
                      const p = menuNode.node.path;
                      setMenuNode(null);
                      void toggleBookmark({
                        type: 'file',
                        path: p,
                        title: p.split('/').pop()?.replace(/\.md$/i, '') || p,
                      });
                    }}
                    className={itemCls}
                  >
                    <Bookmark className={iconCls} /> В закладки / Убрать
                  </button>
                )}
                <button
                  onClick={() => {
                    haptic('selection');
                    const base = menuNode.node.name.replace(/\.md$/i, '');
                    void navigator.clipboard?.writeText(`[[${base}]]`);
                    toast(`Скопировано [[${base}]]`, 'success');
                    setMenuNode(null);
                  }}
                  className={itemCls}
                >
                  <Copy className={iconCls} /> Копировать [[ссылку]]
                </button>
                <button
                  onClick={() => {
                    haptic('selection');
                    const p = menuNode.node.path;
                    setMenuNode(null);
                    void duplicateItem(p);
                  }}
                  className={itemCls}
                >
                  <Copy className={iconCls} /> Дублировать
                </button>
              </>
            );

          const commonButtons = (
            <>
              <button
                onClick={() => {
                  haptic('selection');
                  setMoveNodePath(menuNode.node.path);
                  setMenuNode(null);
                }}
                className={itemCls}
              >
                <FolderInput className={iconCls} /> Переместить в папку…
              </button>
              <button
                onClick={() => {
                  haptic('selection');
                  renameCommittedRef.current = false;
                  setRenamingPath(menuNode.node.path);
                  setRenameValue(menuNode.node.name);
                  setMenuNode(null);
                }}
                className={itemCls}
              >
                <Pencil className={iconCls} /> Переименовать
              </button>
              <div className="h-px bg-white/10 my-1" />
              <button
                onClick={() => {
                  haptic('warning');
                  const targetNode = menuNode.node;
                  setMenuNode(null);
                  if (targetNode.type === 'folder') {
                    setConfirmDeleteNode(targetNode);
                  } else {
                    void deleteItem(targetNode.path);
                  }
                }}
                className={dangerCls}
              >
                <Trash2 className={embedded ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5'} /> Удалить
              </button>
            </>
          );

          if (embedded) {
            return createPortal(
              <div
                onClick={() => setMenuNode(null)}
                className="no-print fixed inset-0 z-50 bg-black/60 anim-backdrop-in flex flex-col justify-end"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-t-3xl border-t border-white/10 bg-[var(--bg-secondary)] shadow-2xl safe-bottom anim-modal-in overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                    <div className="flex items-center gap-2 min-w-0">
                      {menuNode.node.type === 'folder' ? (
                        <Folder className="w-4 h-4 text-violet-400 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span className="text-sm font-semibold text-white truncate">
                        {menuNode.node.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMenuNode(null)}
                      aria-label="Закрыть"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-2 max-h-[65dvh] overflow-y-auto space-y-0.5">
                    {menuButtons}
                    {commonButtons}
                  </div>
                </div>
              </div>,
              document.body
            );
          }

          return (
            <div
              style={{ left: Math.min(menuNode.x, window.innerWidth - 210), top: Math.min(menuNode.y, window.innerHeight - 300) }}
              className="fixed z-50 w-52 rounded-xl border border-white/10 bg-[#1a1c24]/95 backdrop-blur-xl shadow-2xl p-1 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              {menuButtons}
              {commonButtons}
            </div>
          );
        })()}

      {/* Move to Folder Modal */}
      {moveNodePath &&
        (() => {
          const el = (
            <div
              onClick={() => setMoveNodePath(null)}
              className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#181922] shadow-2xl overflow-hidden anim-modal-in"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                  <div className="text-xs font-semibold text-white truncate">
                    Переместить: {moveNodePath.split('/').pop()}
                  </div>
                  <button
                    onClick={() => setMoveNodePath(null)}
                    className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto p-2 space-y-1 text-xs">
                  {allFolders
                    .filter((f) => f !== moveNodePath && !f.startsWith(`${moveNodePath}/`))
                    .map((folder) => {
                      const base = moveNodePath.split('/').pop() || moveNodePath;
                      const dest = folder ? `${folder}/${base}` : base;
                      const isCurrent = dest === moveNodePath;
                      return (
                        <button
                          key={folder || '__root__'}
                          disabled={isCurrent}
                          onClick={() => {
                            const src = moveNodePath;
                            setMoveNodePath(null);
                            void renameItem(src, dest);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-violet-500/20 disabled:opacity-40 text-left text-zinc-200 cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                          <span className="truncate">{folder || 'Корень хранилища (/)'}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          );
          return embedded ? createPortal(el, document.body) : el;
        })()}

      {/* Confirm Folder Delete Modal */}
      {confirmDeleteNode &&
        (() => {
          const el = (
            <div
              onClick={() => setConfirmDeleteNode(null)}
              className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#181922] shadow-2xl p-4 space-y-3 text-xs anim-modal-in"
              >
                <div className="text-sm font-bold text-white">Удалить папку «{confirmDeleteNode.name}»?</div>
                <p className="text-zinc-400">
                  Папка и все вложенные заметки будут перемещены в Корзину (.trash).
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmDeleteNode(null)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 text-zinc-200 hover:bg-white/15 cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={() => {
                      const p = confirmDeleteNode.path;
                      setConfirmDeleteNode(null);
                      void deleteItem(p);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                  >
                    Удалить
                  </button>
                </div>
              </div>
            </div>
          );
          return embedded ? createPortal(el, document.body) : el;
        })()}

      {/* Confirm Global Replace Modal */}
      {confirmReplaceInfo &&
        (() => {
          const el = (
            <div
              onClick={() => setConfirmReplaceInfo(null)}
              className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#181922] shadow-2xl p-4 space-y-3 text-xs anim-modal-in"
              >
                <div className="text-sm font-bold text-white">Подтвердить глобальную замену</div>
                <p className="text-zinc-300">
                  Заменить <span className="font-semibold text-violet-300">{confirmReplaceInfo.count}</span> совпадений в{' '}
                  <span className="font-semibold text-violet-300">{confirmReplaceInfo.files}</span> файлах на «{replaceText}»?
                  Снапшоты File Recovery сохранятся автоматически.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmReplaceInfo(null)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 text-zinc-200 hover:bg-white/15 cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={() => void executeConfirmedReplace()}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 text-white hover:bg-amber-500 cursor-pointer"
                  >
                    Заменить всё
                  </button>
                </div>
              </div>
            </div>
          );
          return embedded ? createPortal(el, document.body) : el;
        })()}
    </aside>
  );
};
