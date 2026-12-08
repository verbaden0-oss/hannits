import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { appUrl } from '../lib/api';
import type { ViewMode, WorkspacePaneState } from '../types';
import { getFrontmatterLineCount, parseFrontmatter, serializeFrontmatter } from '../lib/markdown';
import { BasesView } from './BasesView';
import { CanvasEditor } from './CanvasEditor';
import { GraphView } from './GraphView';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';
import { PropertiesPanel } from './PropertiesPanel';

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
  const backlinksCache = useAppStore((s) => s.backlinksCache);
  const offlinePendingCount = useAppStore((s) => s.offlinePendingCount);
  const config = useAppStore((s) => s.config);
  const index = useAppStore((s) => s.index);

  const setActivePane = useAppStore((s) => s.setActivePane);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const closeTab = useAppStore((s) => s.closeTab);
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
  const scrollHostRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);

  const activeTab = pane.tabs.find((t) => t.id === pane.activeTabId) || null;

  // Proportional split-view scroll sync across panes showing the same note
  useEffect(() => {
    if (!activeTab || activeTab.kind !== 'note') return;
    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ paneId: string; path: string; ratio: number }>).detail;
      if (!detail || detail.paneId === pane.id || detail.path !== activeTab.path) return;
      const el = scrollHostRef.current;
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
  }, [pane.id, activeTab?.path, activeTab?.kind]);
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
    ? appUrl(`/api/vaults/${encodeURIComponent(activeVaultId)}/raw/${activeTab.path}`)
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
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTab(pane.id, tab.id)}
              className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-xl text-xs max-w-48 shrink-0 cursor-pointer border-t border-x transition ${
                active
                  ? 'bg-[var(--bg-primary)] border-white/10 text-white font-medium'
                  : 'border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {tab.pinned && <Pin className="w-3 h-3 text-violet-400 shrink-0" />}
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
                {activeTab.kind !== 'graph' && (
                  <>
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
                    {activeTab.kind === 'note' && (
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
                    {(activeTab.kind === 'note' || activeTab.kind === 'canvas' || activeTab.kind === 'base') && (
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
      <div className="flex-1 min-h-0 overflow-hidden">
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
          <GraphView />
        ) : activeTab.kind === 'canvas' ? (
          <CanvasEditor
            filePath={activeTab.path}
            content={content}
            onChange={(next) => void saveFileContent(activeTab.path, next)}
          />
        ) : activeTab.kind === 'base' ? (
          <BasesView
            filePath={activeTab.path}
            content={content}
            onChange={(next) => void saveFileContent(activeTab.path, next)}
          />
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
        ) : (
          <div className="h-full flex flex-col overflow-hidden">
            <div
              ref={scrollHostRef}
              onScroll={(e) => {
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
              className={`flex-1 overflow-y-auto px-4 md:px-8 pt-5 ${
                config?.readableLineLength !== false ? 'max-w-4xl mx-auto w-full' : 'w-full'
              }`}
            >
              {config?.corePlugins?.properties !== false && (
                <PropertiesPanel
                  content={content}
                  onChange={(next) => void saveFileContent(activeTab.path, next)}
                />
              )}
              {activeTab.viewMode === 'reading' ? (
                <MarkdownPreview
                  content={content}
                  onChangeContent={(next) => void saveFileContent(activeTab.path, next)}
                  onOpenWikilink={(target) => void openOrCreateByWikilink(target, pane.id)}
                />
              ) : (
                <div className="h-[calc(100%-3rem)] min-h-[360px]">
                  <MarkdownEditor
                    filePath={`${activeTab.path}:${activeTab.viewMode}`}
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
                    onChange={(next) => {
                      if (activeTab.viewMode === 'live') {
                        const { properties } = parseFrontmatter(content);
                        void saveFileContent(activeTab.path, serializeFrontmatter(properties, next));
                      } else {
                        void saveFileContent(activeTab.path, next);
                      }
                    }}
                    onOpenWikilink={(target) => void openOrCreateByWikilink(target, pane.id)}
                    onCursorChange={setCursorPos}
                  />
                </div>
              )}
            </div>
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
