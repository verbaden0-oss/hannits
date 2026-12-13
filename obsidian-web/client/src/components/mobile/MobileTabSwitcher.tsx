import React, { useMemo, useRef, useState } from 'react';
import { Database, FileText, GitGraph, Image as ImageIcon, LayoutDashboard, Pin, Plus, Search, X } from 'lucide-react';
import { haptic } from '../../lib/mobileNative';
import { usePresence } from '../../lib/usePresence';
import { useAppStore } from '../../store/useAppStore';
import type { WorkspaceTab } from '../../types';

interface MobileTabSwitcherProps {
  open: boolean;
  onClose: () => void;
}

function getTabSnippet(tab: WorkspaceTab, content?: string): string {
  if (tab.kind === 'graph') return 'Интерактивный граф связей и тегов хранилища';
  if (tab.kind === 'canvas') return 'Бесконечная визуальная доска JSON Canvas 1.0';
  if (tab.kind === 'base') return 'Таблица и карточки свойств базы знаний (.base)';
  if (tab.kind === 'image') return `Изображение: ${tab.path}`;
  if (!content) return 'Пустая заметка — нажмите, чтобы открыть';

  const stripped = content
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>#[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped ? stripped.slice(0, 180) : 'Нет текстового содержимого';
}

export const MobileTabSwitcher: React.FC<MobileTabSwitcherProps> = ({ open, onClose }) => {
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const fileCache = useAppStore((s) => s.fileCache);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const closeTab = useAppStore((s) => s.closeTab);
  const togglePinTab = useAppStore((s) => s.togglePinTab);
  const createNewNote = useAppStore((s) => s.createNewNote);

  const [query, setQuery] = useState('');
  const { mounted, visible } = usePresence(open, 240);

  const cardDragRef = useRef<{
    tabId: string;
    x: number;
    y: number;
    t0: number;
    locked: boolean;
    rejected: boolean;
    lastDx: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const tabs = activePane?.tabs ?? [];

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter(
      (t) => t.title.toLowerCase().includes(q) || t.path.toLowerCase().includes(q)
    );
  }, [tabs, query]);

  if (!mounted) return null;

  const resetCardStyles = (el: HTMLDivElement) => {
    el.style.transition = '';
    el.style.transform = '';
    el.style.opacity = '';
  };

  const renderIcon = (kind: WorkspaceTab['kind']) => {
    if (kind === 'graph') return <GitGraph className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
    if (kind === 'canvas') return <LayoutDashboard className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (kind === 'base') return <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    if (kind === 'image') return <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    return <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  };

  return (
    <div
      role="dialog"
      aria-label="Переключатель вкладок"
      className={`no-print fixed inset-0 z-50 bg-[var(--bg-primary)]/[0.98] flex flex-col safe-top safe-bottom transition-[transform,opacity] duration-250 ease-spring will-change-transform ${
        visible ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96]'
      }`}
    >
      {/* Top Search */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10 shrink-0">
        <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по вкладкам..."
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <span className="text-xs text-zinc-400 font-medium px-1 shrink-0">
          {tabs.length} шт.
        </span>
      </div>

      {/* Cards Grid */}
      <div className="flex-1 overflow-y-auto p-3 overscroll-contain">
        {filteredTabs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-zinc-500">
            Вкладки не найдены
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredTabs.map((tab, idx) => {
              const isActive = tab.id === activePane?.activeTabId;
              const snippet = getTabSnippet(tab, fileCache[tab.path]?.content);
              return (
                <div
                  key={tab.id}
                  style={{ '--i': idx } as React.CSSProperties}
                  onTouchStart={(e) => {
                    if (tab.pinned || e.touches.length !== 1) return;
                    if ((e.target as HTMLElement | null)?.closest('button')) return;
                    const t = e.touches[0];
                    suppressClickRef.current = false;
                    cardDragRef.current = {
                      tabId: tab.id,
                      x: t.clientX,
                      y: t.clientY,
                      t0: performance.now(),
                      locked: false,
                      rejected: false,
                      lastDx: 0,
                    };
                  }}
                  onTouchMove={(e) => {
                    const d = cardDragRef.current;
                    if (!d || d.tabId !== tab.id || d.rejected || e.touches.length !== 1) return;
                    const t = e.touches[0];
                    const dx = t.clientX - d.x;
                    const dy = t.clientY - d.y;
                    if (!d.locked) {
                      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                        d.rejected = true;
                        return;
                      }
                      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                        d.locked = true;
                        suppressClickRef.current = true;
                      } else {
                        return;
                      }
                    }
                    d.lastDx = dx;
                    const el = e.currentTarget;
                    el.style.transition = 'none';
                    const rot = Math.max(-8, Math.min(8, dx * 0.03));
                    el.style.transform = `translate3d(${dx}px, 0, 0) rotate(${rot}deg)`;
                    el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 220));
                  }}
                  onTouchEnd={(e) => {
                    const d = cardDragRef.current;
                    cardDragRef.current = null;
                    if (!d || d.tabId !== tab.id || !d.locked) return;
                    const dx = d.lastDx;
                    const velocity = Math.abs(dx) / Math.max(1, performance.now() - d.t0);
                    const el = e.currentTarget;
                    if (Math.abs(dx) > 90 || velocity > 0.55) {
                      el.style.transition = 'transform 160ms ease-out, opacity 160ms ease-out';
                      el.style.transform = `translate3d(${dx > 0 ? 120 : -120}%, 0, 0)`;
                      el.style.opacity = '0';
                      haptic('medium');
                      window.setTimeout(() => {
                        if (activePane) closeTab(activePane.id, tab.id);
                      }, 160);
                    } else {
                      resetCardStyles(el);
                    }
                  }}
                  onTouchCancel={(e) => {
                    const d = cardDragRef.current;
                    cardDragRef.current = null;
                    if (d && d.tabId === tab.id) resetCardStyles(e.currentTarget);
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    haptic('selection');
                    if (activePane) setActiveTab(activePane.id, tab.id);
                    onClose();
                  }}
                  className={`anim-tab-card-in relative rounded-2xl border p-3 flex flex-col justify-between min-h-[136px] cursor-pointer transition-[transform,border-color,background-color] duration-150 active:scale-[0.98] ${
                    isActive
                      ? 'bg-violet-500/15 border-violet-500 shadow-lg shadow-violet-950/30'
                      : 'bg-[var(--bg-secondary)] border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {renderIcon(tab.kind)}
                      <span className="text-xs font-semibold text-white truncate">
                        {tab.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        title={tab.pinned ? 'Открепить' : 'Закрепить'}
                        aria-label={tab.pinned ? 'Открепить' : 'Закрепить'}
                        onClick={(e) => {
                          e.stopPropagation();
                          haptic('light');
                          if (activePane) togglePinTab(activePane.id, tab.id);
                        }}
                        className={`p-1.5 rounded-lg hover:bg-white/10 cursor-pointer ${
                          tab.pinned ? 'text-violet-400' : 'text-zinc-500'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      {!tab.pinned && (
                        <button
                          type="button"
                          title="Закрыть вкладку"
                          aria-label="Закрыть вкладку"
                          onClick={(e) => {
                            e.stopPropagation();
                            haptic('light');
                            if (activePane) closeTab(activePane.id, tab.id);
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-white/10 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-zinc-400 line-clamp-4 break-words">
                    {snippet}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-white/10 bg-[var(--bg-secondary)]/95 shrink-0">
        <button
          type="button"
          onClick={() => {
            haptic('medium');
            void createNewNote();
            onClose();
          }}
          className="flex-1 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium cursor-pointer active:scale-[0.98] transition-transform duration-150"
        >
          <Plus className="w-4 h-4" />
          Новая вкладка
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-medium text-zinc-200 cursor-pointer active:scale-[0.98] transition-transform duration-150"
        >
          Готово
        </button>
      </div>
    </div>
  );
};
