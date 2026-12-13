import React, { useEffect, useRef, useState } from 'react';
import { Check, CloudOff, Code2, Eye, PanelLeft, PanelRight, PenLine, Terminal, X } from 'lucide-react';
import { haptic } from '../../lib/mobileNative';
import { useAppStore } from '../../store/useAppStore';
import type { ViewMode } from '../../types';
import { WorkspacePane } from '../WorkspacePane';
import { MobileDrawer, type MobileDrawerHandle } from './MobileDrawer';
import { MobileMenuSheet } from './MobileMenuSheet';
import { MobileNavbar } from './MobileNavbar';
import { MobileTabSwitcher } from './MobileTabSwitcher';
import { MobileToolbar } from './MobileToolbar';

function hasScrolledAncestor(el: HTMLElement | null): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body) {
    if (cur.scrollTop > 0) return true;
    cur = cur.parentElement;
  }
  return false;
}

export const MobileApp: React.FC = () => {
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const leftSidebarOpen = useAppStore((s) => s.leftSidebarOpen);
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen);
  const modal = useAppStore((s) => s.modal);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const offlinePendingCount = useAppStore((s) => s.offlinePendingCount);
  const dirtyPaths = useAppStore((s) => s.dirtyPaths);

  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const setTabViewMode = useAppStore((s) => s.setTabViewMode);
  const setModal = useAppStore((s) => s.setModal);
  const renameItem = useAppStore((s) => s.renameItem);
  const toast = useAppStore((s) => s.toast);

  const [tabSwitcherOpen, setTabSwitcherOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [editorFocused, setEditorFocused] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [renamingHeader, setRenamingHeader] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const titlePressTimerRef = useRef<number | null>(null);
  const titlePressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressTitleClickRef = useRef(false);

  const [viewportRect, setViewportRect] = useState<{ top: number; height: number } | null>(null);
  const leftDrawerRef = useRef<MobileDrawerHandle>(null);
  const rightDrawerRef = useRef<MobileDrawerHandle>(null);
  const pullPillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let rafId = 0;
    let prevInset = -1;
    let prevTop = -1;
    let prevHeight = -1;

    const sync = () => {
      rafId = 0;
      const appH = parseInt(document.documentElement.style.getPropertyValue('--app-h') || '0', 10);
      const refH = Math.max(window.innerHeight, appH);
      const rawInset = Math.max(0, Math.round(refH - vv.height));
      const inset = rawInset > 80 ? rawInset : 0;
      const top = Math.round(vv.offsetTop);
      const height = Math.round(vv.height);
      if (inset !== prevInset) {
        prevInset = inset;
        setKeyboardInset(inset);
      }
      if (top !== prevTop || height !== prevHeight) {
        prevTop = top;
        prevHeight = height;
        setViewportRect({ top, height });
      }
    };

    const schedule = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(sync);
    };

    sync();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
    };
  }, []);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId) || null;
  const activePath = activeTab?.path;

  // Close left drawer automatically when active tab path changes (e.g. opened a note from tree)
  const prevPathRef = useRef<string | undefined>(activePath);
  useEffect(() => {
    if (prevPathRef.current !== activePath) {
      prevPathRef.current = activePath;
      if (useAppStore.getState().leftSidebarOpen) {
        setLeftSidebar(false);
      }
    }
  }, [activePath, setLeftSidebar]);

  // Track CodeMirror editor focus to swap MobileNavbar <-> MobileToolbar
  useEffect(() => {
    let blurTimer: number | null = null;

    const updateFocus = () => {
      const active = document.activeElement;
      const inEditor = !!active && !!active.closest('.cm-editor');
      setEditorFocused(inEditor);
    };

    const onFocusIn = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      updateFocus();
    };

    const onFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(updateFocus, 16);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    updateFocus();
    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const showToolbar =
    editorFocused && !!activeTab && activeTab.kind === 'note' && activeTab.viewMode !== 'reading';

  useEffect(() => {
    const onChrome = (ev: Event) => {
      const hidden = !!(ev as CustomEvent<{ hidden?: boolean }>).detail?.hidden;
      setChromeHidden(hidden);
    };
    window.addEventListener('obsidian-mobile-chrome', onChrome);
    return () => window.removeEventListener('obsidian-mobile-chrome', onChrome);
  }, []);

  useEffect(() => {
    setChromeHidden(false);
    setRenamingHeader(false);
  }, [activePath]);

  const effectiveChromeHidden =
    chromeHidden &&
    !showToolbar &&
    activeTab?.kind === 'note' &&
    activeTab.viewMode === 'reading' &&
    !leftSidebarOpen &&
    !rightSidebarOpen &&
    !modal &&
    !tabSwitcherOpen &&
    !menuSheetOpen &&
    !renamingHeader;

  const isDirty = !!activePath && !!dirtyPaths[activePath];

  const clearTitlePress = () => {
    if (titlePressTimerRef.current !== null) {
      window.clearTimeout(titlePressTimerRef.current);
      titlePressTimerRef.current = null;
    }
    titlePressOriginRef.current = null;
  };

  const handleHeaderRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) {
      setRenamingHeader(false);
      return;
    }
    let trimmed = renameDraft.trim();
    const oldName = activeTab.path.split('/').pop() || activeTab.path;
    const dotIdx = oldName.lastIndexOf('.');
    const oldExt = dotIdx > 0 ? oldName.slice(dotIdx) : '';
    if (trimmed && oldExt && !trimmed.includes('.')) {
      trimmed = `${trimmed}${oldExt}`;
    }
    if (!trimmed || trimmed === oldName) {
      setRenamingHeader(false);
      return;
    }
    const parent = activeTab.path.includes('/')
      ? activeTab.path.slice(0, activeTab.path.lastIndexOf('/'))
      : '';
    const nextPath = parent ? `${parent}/${trimmed}` : trimmed;
    setRenamingHeader(false);
    await renameItem(activeTab.path, nextPath);
  };

  const cycleViewMode = () => {
    if (!activePane || !activeTab || activeTab.kind !== 'note') return;
    haptic('selection');
    const order: ViewMode[] = ['live', 'source', 'reading'];
    const idx = order.indexOf(activeTab.viewMode);
    const next = order[(idx + 1) % order.length];
    setTabViewMode(activePane.id, activeTab.id, next);
  };

  const openLeftDrawer = () => {
    haptic('selection');
    setRightSidebar(false);
    setLeftSidebar(true);
  };

  const openRightDrawer = () => {
    haptic('selection');
    setLeftSidebar(false);
    setRightSidebar(true);
  };

  // Interactive 1:1 edge swipe for drawers & visual pull-down indicator for Command Palette
  const gestureRef = useRef<{
    x: number;
    y: number;
    t0: number;
    edgeSide: 'left' | 'right' | null;
    canPull: boolean;
    lockedEdge: boolean;
    lockedPull: boolean;
    rejected: boolean;
    crossedEdgeHaptic: boolean;
    armedPull: boolean;
    lastProgress: number;
  } | null>(null);

  const resetPullPill = () => {
    const pill = pullPillRef.current;
    if (!pill) return;
    pill.style.transition = 'transform 200ms var(--ease-spring), opacity 180ms ease-out';
    pill.style.opacity = '0';
    pill.style.transform = 'translate3d(-50%, -32px, 0) scale(0.75)';
    pill.dataset.armed = 'false';
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const overlayOpen =
      leftSidebarOpen || rightSidebarOpen || !!modal || tabSwitcherOpen || menuSheetOpen;
    if (overlayOpen) {
      gestureRef.current = null;
      return;
    }

    const t = e.touches[0];
    const targetEl = e.target as HTMLElement | null;
    const blockedEl = !!targetEl?.closest('[data-ignore-swipe], pre, table, input, textarea');
    const edgeSide: 'left' | 'right' | null =
      !blockedEl && t.clientX < 28
        ? 'left'
        : !blockedEl && t.clientX > window.innerWidth - 28
        ? 'right'
        : null;
    const canPull =
      !blockedEl &&
      !edgeSide &&
      !targetEl?.closest('.cm-scroller') &&
      t.clientY < 88 &&
      !hasScrolledAncestor(targetEl);

    if (!edgeSide && !canPull) {
      gestureRef.current = null;
      return;
    }

    gestureRef.current = {
      x: t.clientX,
      y: t.clientY,
      t0: performance.now(),
      edgeSide,
      canPull,
      lockedEdge: false,
      lockedPull: false,
      rejected: false,
      crossedEdgeHaptic: false,
      armedPull: false,
      lastProgress: 0,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || g.rejected || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x;
    const dy = t.clientY - g.y;

    if (g.edgeSide) {
      if (!g.lockedEdge) {
        if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx)) {
          g.rejected = true;
          return;
        }
        const inward = g.edgeSide === 'left' ? dx > 10 : dx < -10;
        if (inward && Math.abs(dx) > Math.abs(dy) * 1.2) {
          g.lockedEdge = true;
        } else if (Math.abs(dx) > 16 && !inward) {
          g.rejected = true;
          return;
        } else {
          return;
        }
      }

      const ref = g.edgeSide === 'left' ? leftDrawerRef.current : rightDrawerRef.current;
      const width = ref?.getWidth() || Math.min(window.innerWidth * 0.86, 340);
      const progress = Math.max(0, Math.min(1, Math.abs(dx) / width));
      g.lastProgress = progress;
      ref?.setDragProgress(progress);
      if (progress >= 0.35 && !g.crossedEdgeHaptic) {
        g.crossedEdgeHaptic = true;
        haptic('selection');
      }
    } else if (g.canPull) {
      if (!g.lockedPull) {
        if ((Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) || dy < -6) {
          g.rejected = true;
          return;
        }
        if (dy > 10 && dy > Math.abs(dx) * 1.3) {
          g.lockedPull = true;
        } else {
          return;
        }
      }

      const rawPull = Math.min(140, dy);
      const progress = Math.max(0, Math.min(1, (dy - 10) / 100));
      const pill = pullPillRef.current;
      if (pill) {
        pill.style.transition = 'none';
        pill.style.opacity = String(progress);
        pill.style.transform = `translate3d(-50%, ${Math.round(rawPull * 0.45 - 32)}px, 0) scale(${(0.75 + progress * 0.25).toFixed(3)})`;
        const armed = progress >= 1;
        if (armed !== g.armedPull) {
          g.armedPull = armed;
          pill.dataset.armed = armed ? 'true' : 'false';
          if (armed) haptic('medium');
        }
      }
    }
  };

  const finishTouch = (e: React.TouchEvent, cancelled: boolean) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;

    if (g.lockedPull) {
      resetPullPill();
      if (!cancelled && g.armedPull) {
        setModal('command-palette');
      }
      return;
    }

    if (g.lockedEdge && g.edgeSide) {
      const ref = g.edgeSide === 'left' ? leftDrawerRef.current : rightDrawerRef.current;
      const t = e.changedTouches[0];
      const dx = t ? t.clientX - g.x : 0;
      const velocity = Math.abs(dx) / Math.max(1, performance.now() - g.t0);
      ref?.setDragProgress(null);
      if (!cancelled && (g.lastProgress > 0.35 || velocity > 0.45)) {
        if (g.edgeSide === 'left') {
          setRightSidebar(false);
          setLeftSidebar(true);
        } else {
          setLeftSidebar(false);
          setRightSidebar(true);
        }
      }
    }
  };

  const viewModeMeta = (() => {
    const mode = activeTab?.viewMode || 'live';
    if (mode === 'source') return { Icon: Code2, label: 'Режим: Исходный код (нажмите для Чтения)' };
    if (mode === 'reading') return { Icon: Eye, label: 'Режим: Чтение (нажмите для Live)' };
    return { Icon: PenLine, label: 'Режим: Live Preview (нажмите для Кода)' };
  })();
  const ViewModeIcon = viewModeMeta.Icon;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={(e) => finishTouch(e, false)}
      onTouchCancel={(e) => finishTouch(e, true)}
      style={
        viewportRect && (showToolbar || keyboardInset > 0)
          ? { height: `${viewportRect.height}px`, top: `${viewportRect.top}px` }
          : undefined
      }
      className="mobile-root h-[100dvh] w-screen flex flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)] relative"
    >
      {/* Pull-down Command Palette Indicator */}
      <div
        ref={pullPillRef}
        data-armed="false"
        style={{ opacity: 0, transform: 'translate3d(-50%, -32px, 0) scale(0.75)' }}
        className="no-print pointer-events-none fixed top-14 left-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/15 bg-[var(--bg-elevated)] text-zinc-300 shadow-lg text-xs font-medium will-change-transform data-[armed=true]:bg-violet-600 data-[armed=true]:text-white data-[armed=true]:border-violet-400"
      >
        <Terminal className="w-3.5 h-3.5" />
        <span>Команды</span>
      </div>

      {/* Mobile Header (auto-hides on long-note reading scroll) */}
      <header
        aria-hidden={effectiveChromeHidden}
        className={`no-print shrink-0 safe-top border-b border-white/10 bg-[var(--bg-secondary)]/95 md:backdrop-blur-xl z-20 transition-[transform,opacity,max-height] duration-250 ease-spring will-change-transform ${
          effectiveChromeHidden
            ? 'max-h-0 -translate-y-full opacity-0 overflow-hidden pointer-events-none border-b-0'
            : 'max-h-24 translate-y-0 opacity-100'
        }`}
      >
        <div className="h-12 px-1.5 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={openLeftDrawer}
            aria-label="Открыть левую панель"
            title="Файлы и навигация"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer shrink-0"
          >
            <PanelLeft className="w-5 h-5" />
          </button>

          {renamingHeader && activeTab ? (
            <form onSubmit={(e) => void handleHeaderRenameSubmit(e)} className="flex-1 min-w-0 flex items-center gap-1 px-1">
              <input
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenamingHeader(false);
                }}
                placeholder="Имя заметки..."
                className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bg-black/40 border border-violet-500 text-sm text-white outline-none"
              />
              <button
                type="submit"
                aria-label="Сохранить имя"
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-violet-600 text-white shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRenamingHeader(false)}
                aria-label="Отменить переименование"
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 text-zinc-300 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => {
                if (!activeTab || activeTab.kind === 'graph') return;
                clearTitlePress();
                suppressTitleClickRef.current = false;
                titlePressOriginRef.current = { x: e.clientX, y: e.clientY };
                titlePressTimerRef.current = window.setTimeout(() => {
                  suppressTitleClickRef.current = true;
                  haptic('medium');
                  setRenameDraft(activeTab.title);
                  setRenamingHeader(true);
                }, 450);
              }}
              onPointerMove={(e) => {
                if (!titlePressOriginRef.current) return;
                if (
                  Math.abs(e.clientX - titlePressOriginRef.current.x) > 10 ||
                  Math.abs(e.clientY - titlePressOriginRef.current.y) > 10
                ) {
                  clearTitlePress();
                }
              }}
              onPointerUp={clearTitlePress}
              onPointerCancel={clearTitlePress}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (suppressTitleClickRef.current) {
                  suppressTitleClickRef.current = false;
                  return;
                }
                setModal('quick-switcher');
              }}
              title="Нажмите для перехода · Удерживайте для переименования"
              className="flex-1 min-w-0 h-11 px-2 flex items-center justify-center gap-1.5 rounded-xl hover:bg-white/5 cursor-pointer select-none"
            >
              <span className="truncate text-sm font-semibold text-zinc-100">
                {activeTab?.title || 'ObsidianWeb'}
              </span>
              {isDirty && (
                <span
                  title="Есть несохранённые изменения"
                  className="w-2 h-2 rounded-full bg-violet-400 animate-pulse shrink-0"
                />
              )}
            </button>
          )}

          <div className="flex items-center shrink-0">
            {offlinePendingCount > 0 ? (
              <button
                type="button"
                onClick={() =>
                  toast(`Офлайн-очередь: ${offlinePendingCount} файл(ов) ждут синхронизации`, 'info')
                }
                aria-label={`Офлайн-очередь: ${offlinePendingCount}`}
                title="Офлайн-очередь"
                className="px-2 h-8 mr-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                <CloudOff className="w-3.5 h-3.5" />
                <span>{offlinePendingCount}</span>
              </button>
            ) : !wsConnected ? (
              <button
                type="button"
                onClick={() => toast('Нет подключения к серверу (офлайн-режим)', 'info')}
                aria-label="Офлайн-режим"
                title="Нет связи с сервером"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-amber-400 cursor-pointer"
              >
                <CloudOff className="w-4 h-4" />
              </button>
            ) : null}

            {activeTab?.kind === 'note' && !renamingHeader && (
              <button
                type="button"
                onClick={cycleViewMode}
                aria-label={viewModeMeta.label}
                title={viewModeMeta.label}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-violet-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <ViewModeIcon key={activeTab.viewMode} className="w-5 h-5 anim-icon-pop" />
              </button>
            )}

            <button
              type="button"
              onClick={openRightDrawer}
              aria-label="Открыть правую панель"
              title="Связи и структура"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
            >
              <PanelRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        style={showToolbar ? { paddingBottom: '48px' } : undefined}
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          showToolbar || effectiveChromeHidden ? 'pb-0' : 'pb-[calc(56px+env(safe-area-inset-bottom))]'
        }`}
      >
        {activePane && <WorkspacePane pane={activePane} canClosePane={false} mobile />}
      </main>

      {/* Cross-sliding Bottom Navbar & Floating Mobile Toolbar */}
      <MobileNavbar
        hidden={showToolbar || effectiveChromeHidden}
        onOpenTabs={() => setTabSwitcherOpen(true)}
        onOpenMenu={() => setMenuSheetOpen(true)}
      />
      <MobileToolbar visible={showToolbar} />

      {/* Drawers & Sheets */}
      <MobileDrawer ref={leftDrawerRef} side="left" open={leftSidebarOpen} onClose={() => setLeftSidebar(false)} />
      <MobileDrawer ref={rightDrawerRef} side="right" open={rightSidebarOpen} onClose={() => setRightSidebar(false)} />
      <MobileTabSwitcher open={tabSwitcherOpen} onClose={() => setTabSwitcherOpen(false)} />
      <MobileMenuSheet open={menuSheetOpen} onClose={() => setMenuSheetOpen(false)} />
    </div>
  );
};
