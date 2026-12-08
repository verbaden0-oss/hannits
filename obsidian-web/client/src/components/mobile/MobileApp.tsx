import React, { useEffect, useRef, useState } from 'react';
import { Code2, Eye, PanelLeft, PanelRight, PenLine } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { ViewMode } from '../../types';
import { WorkspacePane } from '../WorkspacePane';
import { MobileDrawer } from './MobileDrawer';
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

  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const setTabViewMode = useAppStore((s) => s.setTabViewMode);
  const setModal = useAppStore((s) => s.setModal);

  const [tabSwitcherOpen, setTabSwitcherOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [editorFocused, setEditorFocused] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      setKeyboardInset(inset);
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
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

  const cycleViewMode = () => {
    if (!activePane || !activeTab || activeTab.kind !== 'note') return;
    const order: ViewMode[] = ['live', 'source', 'reading'];
    const idx = order.indexOf(activeTab.viewMode);
    const next = order[(idx + 1) % order.length];
    setTabViewMode(activePane.id, activeTab.id, next);
  };

  const openLeftDrawer = () => {
    setRightSidebar(false);
    setLeftSidebar(true);
  };

  const openRightDrawer = () => {
    setLeftSidebar(false);
    setRightSidebar(true);
  };

  // Edge swipe to open drawers & top pull-down to open Command Palette
  const gestureRef = useRef<{
    x: number;
    y: number;
    ignoreSwipe: boolean;
    canPull: boolean;
  } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const targetEl = e.target as HTMLElement | null;
    const ignoreSwipe = !!targetEl?.closest('[data-ignore-swipe]');
    const overlayOpen =
      leftSidebarOpen || rightSidebarOpen || !!modal || tabSwitcherOpen || menuSheetOpen;
    const canPull =
      !overlayOpen &&
      !ignoreSwipe &&
      t.clientY < 80 &&
      !hasScrolledAncestor(targetEl);

    gestureRef.current = {
      x: t.clientX,
      y: t.clientY,
      ignoreSwipe,
      canPull,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = gestureRef.current;
    gestureRef.current = null;
    if (!start || e.changedTouches.length === 0) return;

    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.ignoreSwipe && Math.abs(dy) < 40) {
      if (start.x < 24 && dx > 60) {
        openLeftDrawer();
        return;
      }
      if (start.x > window.innerWidth - 24 && dx < -60) {
        openRightDrawer();
        return;
      }
    }

    if (start.canPull && dy > 110 && Math.abs(dx) < 40) {
      setModal('command-palette');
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
      onTouchEnd={handleTouchEnd}
      className="mobile-root h-[100dvh] w-screen flex flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]"
    >
      {/* Mobile Header */}
      <header className="no-print shrink-0 safe-top border-b border-white/10 bg-[var(--bg-secondary)]/90 backdrop-blur-xl z-20">
        <div className="h-12 px-1.5 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={openLeftDrawer}
            aria-label="Открыть левую панель"
            title="Файлы и навигация"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 transition cursor-pointer shrink-0"
          >
            <PanelLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setModal('quick-switcher')}
            title="Быстрый переход"
            className="flex-1 min-w-0 h-11 px-2 flex items-center justify-center rounded-xl hover:bg-white/5 cursor-pointer"
          >
            <span className="truncate text-sm font-semibold text-zinc-100">
              {activeTab?.title || 'ObsidianWeb'}
            </span>
          </button>

          <div className="flex items-center shrink-0">
            {activeTab?.kind === 'note' && (
              <button
                type="button"
                onClick={cycleViewMode}
                aria-label={viewModeMeta.label}
                title={viewModeMeta.label}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-violet-300 hover:bg-white/10 active:scale-95 transition cursor-pointer"
              >
                <ViewModeIcon className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={openRightDrawer}
              aria-label="Открыть правую панель"
              title="Связи и структура"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 transition cursor-pointer"
            >
              <PanelRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        style={showToolbar ? { paddingBottom: `${keyboardInset + 48}px` } : undefined}
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          showToolbar ? '' : 'pb-[calc(56px+env(safe-area-inset-bottom))]'
        }`}
      >
        {activePane && <WorkspacePane pane={activePane} canClosePane={false} mobile />}
      </main>

      {/* Bottom Navbar OR Floating Mobile Toolbar */}
      {showToolbar ? (
        <MobileToolbar />
      ) : (
        <MobileNavbar
          onOpenTabs={() => setTabSwitcherOpen(true)}
          onOpenMenu={() => setMenuSheetOpen(true)}
        />
      )}

      {/* Drawers & Sheets */}
      <MobileDrawer side="left" open={leftSidebarOpen} onClose={() => setLeftSidebar(false)} />
      <MobileDrawer side="right" open={rightSidebarOpen} onClose={() => setRightSidebar(false)} />
      <MobileTabSwitcher open={tabSwitcherOpen} onClose={() => setTabSwitcherOpen(false)} />
      <MobileMenuSheet open={menuSheetOpen} onClose={() => setMenuSheetOpen(false)} />
    </div>
  );
};
