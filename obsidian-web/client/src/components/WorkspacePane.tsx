import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Code2,
  Columns2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  GitMerge,
  History,
  Layers,
  MoreHorizontal,
  Music,
  PenLine,
  Pin,
  Plus,
  Printer,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { appUrl } from '../lib/api';
import { openSearchInEditor } from '../lib/editorBridge';
import type { ViewMode, WorkspacePaneState } from '../types';
import { getFrontmatterLineCount, parseFrontmatter } from '../lib/markdown';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';
import { PropertiesPanel } from './PropertiesPanel';

const GraphView = lazy(() => import('./GraphView').then((m) => ({ default: m.GraphView })));
const CanvasEditor = lazy(() => import('./CanvasEditor').then((m) => ({ default: m.CanvasEditor })));
const BasesView = lazy(() => import('./BasesView').then((m) => ({ default: m.BasesView })));

interface WorkspacePaneProps {
  pane: WorkspacePaneState;
  canClosePane: boolean;
  mobile?: boolean;
}

export const WorkspacePane: React.FC<WorkspacePaneProps> = ({ pane, canClosePane, mobile = false }) => {
  const activePaneId = useAppStore((s) => s.activePaneId);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const panesCount = useAppStore((s) => s.panes.length);
  const fileCache = useAppStore((s) => s.fileCache);
  const dirtyPaths = useAppStore((s) => s.dirtyPaths);
  const backlinksCache = useAppStore((s) => s.backlinksCache);
  const offlinePendingCount = useAppStore((s) => s.offlinePendingCount);
  const config = useAppStore((s) => s.config);
  const index = useAppStore((s) => s.index);

  const setActivePane = useAppStore((s) => s.setActivePane);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const closeTab = useAppStore((s) => s.closeTab);
  const closeOtherTabs = useAppStore((s) => s.closeOtherTabs);
  const closeAllTabs = useAppStore((s) => s.closeAllTabs);
  const togglePinTab = useAppStore((s) => s.togglePinTab);
  const setTabViewMode = useAppStore((s) => s.setTabViewMode);
  const navigateHistory = useAppStore((s) => s.navigateHistory);
  const splitPane = useAppStore((s) => s.splitPane);
  const closeSplitPane = useAppStore((s) => s.closeSplitPane);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const saveFileContent = useAppStore((s) => s.saveFileContent);
  const openOrCreateByWikilink = useAppStore((s) => s.openOrCreateByWikilink);
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);
  const deleteItem = useAppStore((s) => s.deleteItem);
  const setModal = useAppStore((s) => s.setModal);

  const [menuOpen, setMenuOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [readingFindOpen, setReadingFindOpen] = useState(false);
  const [readingFindQuery, setReadingFindQuery] = useState('');
  const [readingMatchCount, setReadingMatchCount] = useState(0);
  const [readingMatchIdx, setReadingMatchIdx] = useState(0);
  const readingFindInputRef = useRef<HTMLInputElement>(null);
  const scrollHostRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const chromeHiddenRef = useRef(false);

  const activeTab = pane.tabs.find((t) => t.id === pane.activeTabId) || null;

  // Reset reading search & mobile chrome when switching tabs or view mode
  useEffect(() => {
    setReadingFindOpen(false);
    setReadingFindQuery('');
    lastScrollTopRef.current = 0;
    if (chromeHiddenRef.current) {
      chromeHiddenRef.current = false;
      window.dispatchEvent(new CustomEvent('obsidian-mobile-chrome', { detail: { hidden: false } }));
    }
  }, [activeTab?.id, activeTab?.viewMode]);

  // Handle "Find in Note" dispatch (from mobile menu or shortcuts)
  useEffect(() => {
    const onFindInNote = () => {
      if (useAppStore.getState().activePaneId !== pane.id) return;
      if (!activeTab || activeTab.kind !== 'note') return;
      if (activeTab.viewMode === 'reading') {
        setReadingFindOpen(true);
        window.setTimeout(() => readingFindInputRef.current?.focus(), 20);
      } else {
        openSearchInEditor();
      }
    };
    window.addEventListener('obsidian-find-in-note', onFindInNote);
    return () => window.removeEventListener('obsidian-find-in-note', onFindInNote);
  }, [pane.id, activeTab]);

  // Highlight and track matches in Reading View DOM
  useEffect(() => {
    const host = scrollHostRef.current;
    const prose = host?.querySelector('.pz-prose') as HTMLElement | null;
    const clearHighlights = (root: HTMLElement | null) => {
      if (!root) return;
      const marks = root.querySelectorAll('mark.pz-find-match');
      marks.forEach((m) => {
        m.parentNode?.replaceChild(document.createTextNode(m.textContent || ''), m);
      });
      root.normalize();
    };

    clearHighlights(prose);
    const q = readingFindQuery.trim();
    if (!prose || !readingFindOpen || activeTab?.viewMode !== 'reading' || !q) {
      setReadingMatchCount(0);
      setReadingMatchIdx(0);
      return;
    }

    const qLower = q.toLowerCase();
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const parentEl = node.parentElement;
      if (!parentEl || parentEl.closest('.mermaid-container, script, style')) continue;
      if ((node.nodeValue || '').toLowerCase().includes(qLower)) {
        textNodes.push(node as Text);
      }
    }

    const createdMarks: HTMLElement[] = [];
    for (const tn of textNodes) {
      const val = tn.nodeValue || '';
      const lower = val.toLowerCase();
      let pos = 0;
      const frag = document.createDocumentFragment();
      while (pos < val.length) {
        const hit = lower.indexOf(qLower, pos);
        if (hit === -1) {
          frag.appendChild(document.createTextNode(val.slice(pos)));
          break;
        }
        if (hit > pos) {
          frag.appendChild(document.createTextNode(val.slice(pos, hit)));
        }
        const mark = document.createElement('mark');
        mark.className = 'pz-find-match';
        mark.textContent = val.slice(hit, hit + q.length);
        createdMarks.push(mark);
        frag.appendChild(mark);
        pos = hit + q.length;
      }
      tn.parentNode?.replaceChild(frag, tn);
    }

    setReadingMatchCount(createdMarks.length);
    setReadingMatchIdx(0);
    if (createdMarks[0]) {
      createdMarks[0].classList.add('pz-find-match-active');
      createdMarks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    return () => clearHighlights(prose);
  }, [readingFindOpen, readingFindQuery, activeTab?.id, activeTab?.viewMode, fileCache]);

  const stepReadingMatch = (delta: number) => {
    const prose = scrollHostRef.current?.querySelector('.pz-prose') as HTMLElement | null;
    if (!prose) return;
    const marks = Array.from(prose.querySelectorAll<HTMLElement>('mark.pz-find-match'));
    if (marks.length === 0) return;
    const nextIdx = (readingMatchIdx + delta + marks.length) % marks.length;
    marks.forEach((m, i) => m.classList.toggle('pz-find-match-active', i === nextIdx));
    marks[nextIdx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setReadingMatchIdx(nextIdx);
  };

  const handleMobileChromeScroll = (st: number) => {
    if (!mobile || !activeTab || activeTab.kind !== 'note' || activeTab.viewMode !== 'reading') return;
    const prev = lastScrollTopRef.current;
    lastScrollTopRef.current = st;
    if (st <= 32) {
      if (chromeHiddenRef.current) {
        chromeHiddenRef.current = false;
        window.dispatchEvent(new CustomEvent('obsidian-mobile-chrome', { detail: { hidden: false } }));
      }
      return;
    }
    const delta = st - prev;
    if (delta > 28 && st > 72 && !chromeHiddenRef.current) {
      chromeHiddenRef.current = true;
      window.dispatchEvent(new CustomEvent('obsidian-mobile-chrome', { detail: { hidden: true } }));
    } else if (delta < -16 && chromeHiddenRef.current) {
      chromeHiddenRef.current = false;
      window.dispatchEvent(new CustomEvent('obsidian-mobile-chrome', { detail: { hidden: false } }));
    }
  };

  // Proportional split-view scroll sync across panes showing the same note
  useEffect(() => {
    if (!activeTab || activeTab.kind !== 'note') return;
    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ paneId: string; path: string; ratio: number }>).detail;
      if (!detail || detail.paneId === pane.id || detail.path !== activeTab.path) return;
      const editorScroller = scrollHostRef.current?.querySelector('.cm-scroller') as HTMLElement | null;
      const el = editorScroller || scrollHostRef.current;
      if (!el) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0) return;
      syncingScrollRef.current = true;
      el.scrollTop = Math.round(detail.ratio * maxScroll);
      window.requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    };
    window.addEventListener('obsidian-scroll-sync', onSync);
    return () => window.removeEventListener('obsidian-scroll-sync', onSync);
  }, [pane.id, activeTab?.path, activeTab?.kind, activeTab?.viewMode]);
  const isBinaryTab =
    activeTab?.kind === 'graph' ||
    activeTab?.kind === 'image' ||
    activeTab?.kind === 'pdf' ||
    activeTab?.kind === 'audio' ||
    activeTab?.kind === 'video';
  const content = activeTab && !isBinaryTab ? fileCache[activeTab.path]?.content ?? '' : '';
  const activeMeta = useMemo(
    () => (activeTab ? index?.notes.find((n) => n.path === activeTab.path) : undefined),
    [index, activeTab]
  );
  const activeBacklinks = activeTab ? backlinksCache[activeTab.path] : undefined;
  const rawFileUrl = activeTab
    ? appUrl(
        `/api/vaults/${encodeURIComponent(activeVaultId)}/raw/${activeTab.path
          .split('/')
          .map((s) => encodeURIComponent(s))
          .join('/')}`
      )
    : '';

  const isActivePane = activePaneId === pane.id;

  const handleExportMd = () => {
    if (!activeTab) return;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTab.path.split('/').pop() || 'note.md';
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  return (
    <div
      onMouseDown={() => setActivePane(pane.id)}
      className={`flex-1 flex flex-col min-w-0 h-full bg-[var(--bg-primary)] ${
        panesCount > 1 && isActivePane ? 'ring-1 ring-inset ring-violet-500/30' : ''
      }`}
    >
      {/* Tabs Bar */}
      {!mobile && (
        <div className="no-print flex items-center gap-1 px-2 pt-1.5 border-b border-white/10 bg-[var(--bg-secondary)] overflow-x-auto shrink-0">
        {pane.tabs.map((tab) => {
          const active = tab.id === pane.activeTabId;
          const isDirty = Boolean(dirtyPaths[tab.path]);
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTab(pane.id, tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1 && !tab.pinned) {
                  e.preventDefault();
                  closeTab(pane.id, tab.id);
                }
              }}
              className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-xl text-xs max-w-48 shrink-0 cursor-pointer border-t border-x transition ${
                active
                  ? 'bg-[var(--bg-primary)] border-white/10 text-white font-medium'
                  : 'border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {tab.pinned && <Pin className="w-3 h-3 text-violet-400 shrink-0" />}
              {isDirty && <span title="Сохраняется..." className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
              <span className="truncate">{tab.title}</span>
              {!tab.pinned && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(pane.id, tab.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 hover:bg-white/10 rounded p-0.5 text-zinc-400 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={() => void createNewNote()}
          title="Новая вкладка / заметка"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 mb-0.5 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        {canClosePane && (
          <button
            onClick={() => closeSplitPane(pane.id)}
            title="Закрыть разделение"
            className="ml-auto p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-white/10 mb-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        </div>
      )}

      {/* Navigation & View Mode Header */}
      {!mobile && activeTab && (
        <div className="no-print flex items-center justify-between px-3 py-1.5 border-b border-white/5 text-xs text-zinc-400 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <button
              disabled={pane.historyIndex <= 0}
              onClick={() => void navigateHistory(pane.id, -1)}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Назад"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={pane.historyIndex >= pane.history.length - 1}
              onClick={() => void navigateHistory(pane.id, 1)}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Вперёд"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span className="ml-2 truncate text-zinc-300 font-medium">{activeTab.path}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            {activeTab.kind === 'note' && (
              <div className="flex items-center rounded-lg border border-white/10 bg-black/25 p-0.5 mr-1">
                {(
                  [
                    { id: 'live', label: 'Live', icon: PenLine, title: 'Live Preview' },
                    { id: 'source', label: 'Код', icon: Code2, title: 'Исходный Markdown' },
                    { id: 'reading', label: 'Чтение', icon: Eye, title: 'Режим чтения' },
                  ] as Array<{ id: ViewMode; label: string; icon: typeof Eye; title: string }>
                ).map((m) => {
                  const Icon = m.icon;
                  const active = activeTab.viewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      title={m.title}
                      onClick={() => setTabViewMode(pane.id, activeTab.id, m.id)}
                      className={`px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] transition cursor-pointer ${
                        active ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab.kind === 'note' && (
              <button
                onClick={() => setModal('share-note')}
                title="Поделиться заметкой (публичная ссылка)"
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-violet-300 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            )}

            {panesCount < 2 && (
              <button
                onClick={splitPane}
                title="Разделить экран"
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={() => setMenuOpen(!menuOpen)}
              title="Действия с файлом"
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {menuOpen && (
              <div
                onMouseLeave={() => setMenuOpen(false)}
                className="absolute right-0 top-8 z-40 w-48 rounded-xl border border-white/10 bg-[#1a1c24]/95 backdrop-blur-xl shadow-2xl p-1 text-xs text-zinc-200"
              >
                <button
                  onClick={() => {
                    togglePinTab(pane.id, activeTab.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5" /> {activeTab.pinned ? 'Открепить' : 'Закрепить вкладку'}
                </button>
                <button
                  onClick={() => {
                    closeOtherTabs(pane.id, activeTab.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Закрыть остальные
                </button>
                <button
                  onClick={() => {
                    closeAllTabs(pane.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Закрыть все вкладки
                </button>
                {activeTab.kind !== 'graph' && (
                  <>
                    {config?.corePlugins?.bookmarks !== false && (
                      <button
                        onClick={() => {
                          void toggleBookmark({
                            type: 'file',
                            path: activeTab.path,
                            title: activeTab.title,
                          });
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" /> В закладки
                      </button>
                    )}
                    <button
                      onClick={handleExportMd}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Скачать файл
                    </button>
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        window.print();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Печать / PDF
                    </button>
                    {activeTab.kind === 'note' && config?.corePlugins?.noteComposer !== false && (
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          setModal('note-composer');
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                      >
                        <GitMerge className="w-3.5 h-3.5" /> Note Composer
                      </button>
                    )}
                    {(activeTab.kind === 'note' || activeTab.kind === 'canvas' || activeTab.kind === 'base') &&
                      config?.corePlugins?.fileRecovery !== false && (
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            setModal('file-recovery');
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" /> История версий
                        </button>
                      )}
                    <div className="h-px bg-white/10 my-1" />
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        void deleteItem(activeTab.path);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-red-500/20 text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Удалить файл
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Body */}
      <div key={activeTab?.id || 'empty'} className="flex-1 min-h-0 overflow-hidden anim-note-enter">
        {!activeTab ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-400">
            <FileText className="w-12 h-12 text-violet-500/40 mb-3" />
            <h2 className="text-base font-semibold text-zinc-200 mb-1">Нет открытой вкладки</h2>
            <p className="text-xs text-zinc-500 mb-4 max-w-sm">
              Выберите заметку слева, нажмите Ctrl+O для быстрого поиска или создайте новую.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                onClick={() => void createNewNote()}
                className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium cursor-pointer"
              >
                Создать заметку (Ctrl+N)
              </button>
              <button
                onClick={() => setModal('quick-switcher')}
                className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-medium cursor-pointer"
              >
                Открыть файл (Ctrl+O)
              </button>
            </div>
          </div>
        ) : activeTab.kind === 'graph' ? (
          <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-zinc-400">Загрузка графа…</div>}>
            <GraphView />
          </Suspense>
        ) : activeTab.kind === 'canvas' ? (
          <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-zinc-400">Загрузка Canvas…</div>}>
            <CanvasEditor
              filePath={activeTab.path}
              content={content}
              onChange={(next) => void saveFileContent(activeTab.path, next)}
            />
          </Suspense>
        ) : activeTab.kind === 'base' ? (
          <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-zinc-400">Загрузка базы…</div>}>
            <BasesView
              filePath={activeTab.path}
              content={content}
              onChange={(next) => void saveFileContent(activeTab.path, next)}
            />
          </Suspense>
        ) : activeTab.kind === 'image' ? (
          <div className="h-full flex items-center justify-center p-6 overflow-auto">
            <img
              src={rawFileUrl}
              alt={activeTab.title}
              className="max-w-full max-h-full rounded-xl border border-white/10 shadow-2xl"
            />
          </div>
        ) : activeTab.kind === 'pdf' ? (
          <div className="h-full flex flex-col overflow-hidden bg-zinc-950">
            <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-[var(--bg-secondary)] text-xs text-zinc-300 shrink-0">
              <span className="truncate font-medium">{activeTab.title}</span>
              <a
                href={rawFileUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-violet-300 hover:text-violet-200"
              >
                Открыть отдельно <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <iframe
              src={rawFileUrl}
              title={activeTab.title}
              className="flex-1 w-full border-0 bg-zinc-900"
            />
          </div>
        ) : activeTab.kind === 'audio' ? (
          <div className="h-full flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[var(--bg-secondary)] p-6 shadow-2xl space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
                <Music className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-zinc-100 truncate">{activeTab.title}</div>
              <audio controls src={rawFileUrl} className="w-full" />
              <a
                href={rawFileUrl}
                download={activeTab.title}
                className="inline-flex items-center gap-1.5 text-xs text-violet-300 hover:underline"
              >
                <Download className="w-3.5 h-3.5" /> Скачать аудио
              </a>
            </div>
          </div>
        ) : activeTab.kind === 'video' ? (
          <div className="h-full flex flex-col items-center justify-center p-6 gap-3 bg-black/40">
            <video
              controls
              src={rawFileUrl}
              className="max-w-full max-h-[82%] rounded-xl border border-white/10 shadow-2xl bg-black"
            />
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Film className="w-3.5 h-3.5 text-violet-400" />
              <span>{activeTab.title}</span>
            </div>
          </div>
        ) : activeTab.kind === 'note' && fileCache[activeTab.path] === undefined ? (
          <div className="h-full p-6 md:p-10 max-w-4xl mx-auto space-y-4">
            <div className="h-7 w-48 rounded-lg anim-skeleton" />
            <div className="h-4 w-full rounded anim-skeleton" />
            <div className="h-4 w-5/6 rounded anim-skeleton" />
            <div className="h-4 w-4/6 rounded anim-skeleton" />
          </div>
        ) : (
          <div className="h-full flex flex-col overflow-hidden">
            {readingFindOpen && activeTab.viewMode === 'reading' && (
              <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 border-b border-white/10 bg-[var(--bg-secondary)] text-xs anim-modal-top-in">
                <input
                  ref={readingFindInputRef}
                  type="text"
                  value={readingFindQuery}
                  onChange={(e) => setReadingFindQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stepReadingMatch(e.shiftKey ? -1 : 1);
                    } else if (e.key === 'Escape') {
                      setReadingFindOpen(false);
                    }
                  }}
                  placeholder="Найти в заметке..."
                  className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-violet-500"
                />
                <span className="text-[11px] text-zinc-400 tabular-nums shrink-0 px-1">
                  {readingMatchCount > 0 ? `${readingMatchIdx + 1}/${readingMatchCount}` : '0'}
                </span>
                <button
                  type="button"
                  disabled={readingMatchCount === 0}
                  onClick={() => stepReadingMatch(-1)}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-30 text-zinc-200 cursor-pointer"
                  aria-label="Предыдущее совпадение"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={readingMatchCount === 0}
                  onClick={() => stepReadingMatch(1)}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-30 text-zinc-200 cursor-pointer"
                  aria-label="Следующее совпадение"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => setReadingFindOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Закрыть поиск"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {activeTab.viewMode === 'reading' ? (
              <div
                ref={scrollHostRef}
                onScroll={(e) => {
                  handleMobileChromeScroll(e.currentTarget.scrollTop);
                  if (syncingScrollRef.current || panesCount < 2 || !activeTab) return;
                  const el = e.currentTarget;
                  const maxScroll = el.scrollHeight - el.clientHeight;
                  if (maxScroll <= 0) return;
                  window.dispatchEvent(
                    new CustomEvent('obsidian-scroll-sync', {
                      detail: { paneId: pane.id, path: activeTab.path, ratio: el.scrollTop / maxScroll },
                    })
                  );
                }}
                className={`flex-1 min-h-0 overflow-y-auto px-4 md:px-8 pt-5 ${
                  config?.readableLineLength !== false ? 'max-w-4xl mx-auto w-full' : 'w-full'
                }`}
              >
                {config?.corePlugins?.properties !== false && (
                  <PropertiesPanel
                    content={content}
                    onChange={(next) => void saveFileContent(activeTab.path, next)}
                  />
                )}
                <MarkdownPreview
                  content={content}
                  activeFilePath={activeTab.path}
                  scrollToLine={activeTab.scrollToLine}
                  scrollNonce={activeTab.scrollNonce}
                  onChangeContent={(next) => void saveFileContent(activeTab.path, next)}
                  onOpenWikilink={(target) => void openOrCreateByWikilink(target, pane.id)}
                />
              </div>
            ) : (
              <div
                ref={scrollHostRef}
                className={`flex-1 min-h-0 flex flex-col overflow-hidden px-4 md:px-8 pt-2 md:pt-4 ${
                  config?.readableLineLength !== false ? 'max-w-4xl mx-auto w-full' : 'w-full'
                }`}
              >
                {config?.corePlugins?.properties !== false && (
                  <div className="shrink-0 max-h-28 md:max-h-48 overflow-y-auto">
                    <PropertiesPanel
                      content={content}
                      onChange={(next) => void saveFileContent(activeTab.path, next)}
                    />
                  </div>
                )}
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <MarkdownEditor
                    filePath={activeTab.path}
                    content={
                      activeTab.viewMode === 'live'
                        ? parseFrontmatter(content).body.replace(/^\r?\n/, '')
                        : content
                    }
                    livePreview={activeTab.viewMode === 'live'}
                    scrollToLine={
                      activeTab.scrollToLine
                        ? activeTab.viewMode === 'live'
                          ? Math.max(1, activeTab.scrollToLine - getFrontmatterLineCount(content))
                          : activeTab.scrollToLine
                        : undefined
                    }
                    scrollNonce={activeTab.scrollNonce}
                    onChange={(next) => {
                      if (activeTab.viewMode === 'live') {
                        const fmMatch = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(content);
                        if (fmMatch) {
                          const rawPrefix = fmMatch[0].endsWith('\n') ? fmMatch[0] : `${fmMatch[0]}\n`;
                          void saveFileContent(activeTab.path, `${rawPrefix}\n${next}`);
                        } else {
                          void saveFileContent(activeTab.path, next);
                        }
                      } else {
                        void saveFileContent(activeTab.path, next);
                      }
                    }}
                    onOpenWikilink={(target) => void openOrCreateByWikilink(target, pane.id)}
                    onCursorChange={setCursorPos}
                    onScrollRatio={(ratio) => {
                      if (syncingScrollRef.current || panesCount < 2 || !activeTab) return;
                      window.dispatchEvent(
                        new CustomEvent('obsidian-scroll-sync', {
                          detail: { paneId: pane.id, path: activeTab.path, ratio },
                        })
                      );
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      {!mobile && (
        <div className="no-print h-7 px-3 border-t border-white/10 bg-[var(--bg-secondary)] flex items-center justify-between text-[11px] text-zinc-500 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {activeTab?.kind === 'note' ? (
              <>
                <span className="tabular-nums">{activeMeta?.wordCount ?? 0} слов</span>
                <span className="tabular-nums hidden sm:inline">{content.length} симв.</span>
                {activeMeta?.tasks && activeMeta.tasks.total > 0 && (
                  <span className="tabular-nums text-emerald-400/90">
                    ☑ {activeMeta.tasks.completed}/{activeMeta.tasks.total}
                  </span>
                )}
                {activeBacklinks && (
                  <span className="tabular-nums hidden md:inline">
                    {activeBacklinks.linked.length} обр.
                  </span>
                )}
                {activeTab.viewMode !== 'reading' && (
                  <span className="tabular-nums font-mono text-zinc-400 hidden lg:inline">
                    Стр {cursorPos.line}, Кол {cursorPos.col}
                  </span>
                )}
              </>
            ) : (
              <span className="uppercase tracking-wider text-[10px]">{activeTab?.kind || 'Готово'}</span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {offlinePendingCount > 0 && (
              <span
                title="Ожидают синхронизации после восстановления связи"
                className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-medium"
              >
                Офлайн: {offlinePendingCount}
              </span>
            )}
            <button
              onClick={() => setModal('file-recovery')}
              title="Восстановление файлов и Корзина"
              className="hidden sm:inline-flex items-center gap-1 hover:text-zinc-200 cursor-pointer transition"
            >
              <History className="w-3 h-3" /> Снапшоты
            </button>
            <button
              onClick={() => setModal('workspaces')}
              title="Рабочие пространства"
              className="hidden md:inline-flex items-center gap-1 hover:text-zinc-200 cursor-pointer transition"
            >
              <Layers className="w-3 h-3" /> Пространства
            </button>
            <span>
              {activeTab?.kind === 'note'
                ? activeTab.viewMode === 'live'
                  ? 'Live Preview'
                  : activeTab.viewMode === 'source'
                  ? 'Markdown'
                  : 'Чтение'
                : 'UTF-8'}
            </span>
            <span className="hidden lg:inline">Ctrl+P — команды</span>
          </div>
        </div>
      )}
    </div>
  );
};
