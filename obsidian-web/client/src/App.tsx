import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { CommandPaletteAndModals } from './components/CommandPalette';
import { LeftSidebar } from './components/LeftSidebar';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { Ribbon } from './components/Ribbon';
import { RightSidebar } from './components/RightSidebar';
import { WorkspacePane } from './components/WorkspacePane';
import { MobileApp } from './components/mobile/MobileApp';

const AudioRecorderModal = lazy(() => import('./components/AudioRecorderModal').then((m) => ({ default: m.AudioRecorderModal })));
const DailyCalendarModal = lazy(() => import('./components/DailyCalendarModal').then((m) => ({ default: m.DailyCalendarModal })));
const FileRecoveryModal = lazy(() => import('./components/FileRecoveryModal').then((m) => ({ default: m.FileRecoveryModal })));
const NoteComposerModal = lazy(() => import('./components/NoteComposerModal').then((m) => ({ default: m.NoteComposerModal })));
const PublicShareView = lazy(() => import('./components/PublicShareView').then((m) => ({ default: m.PublicShareView })));
const SettingsAndVaultModals = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsAndVaultModals })));
const ShareNoteModal = lazy(() => import('./components/ShareNoteModal').then((m) => ({ default: m.ShareNoteModal })));
const SlidesModal = lazy(() => import('./components/SlidesModal').then((m) => ({ default: m.SlidesModal })));
const TasksHubModal = lazy(() => import('./components/TasksHubModal').then((m) => ({ default: m.TasksHubModal })));
const WorkspacesModal = lazy(() => import('./components/WorkspacesModal').then((m) => ({ default: m.WorkspacesModal })));
import { matchesHotkey, resolveCommandBindings } from './lib/hotkeys';
import { readSourceLink, openSourceLink } from './lib/sourceLink';
import { useIsPhone } from './lib/useIsPhone';
import { useAppStore } from './store/useAppStore';

export function App() {
  const shareToken = (() => {
    const pMatch = /\/s\/([a-zA-Z0-9_-]+)\/?$/.exec(window.location.pathname);
    if (pMatch) return pMatch[1];
    const hMatch = /#\/s\/([a-zA-Z0-9_-]+)\/?$/.exec(window.location.hash);
    return hMatch ? hMatch[1] : null;
  })();

  const initApp = useAppStore((s) => s.initApp);
  const authLoading = useAppStore((s) => s.authLoading);
  const workspaceReady = useAppStore((s) => s.workspaceReady);
  const initStartedRef = useRef(false);
  const authEnabled = useAppStore((s) => s.authEnabled);
  const authenticated = useAppStore((s) => s.authenticated);
  const panes = useAppStore((s) => s.panes);
  const config = useAppStore((s) => s.config);
  const snippets = useAppStore((s) => s.snippets);
  const themes = useAppStore((s) => s.themes);
  const hotkeys = useAppStore((s) => s.hotkeys);
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const setModal = useAppStore((s) => s.setModal);
  const modal = useAppStore((s) => s.modal);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const setQuickCapturePrefill = useAppStore((s) => s.setQuickCapturePrefill);
  const navigateHistory = useAppStore((s) => s.navigateHistory);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const createUniqueNote = useAppStore((s) => s.createUniqueNote);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const isPhone = useIsPhone();
  const actionHandledRef = useRef(false);
  const [swUpdateWorker, setSwUpdateWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ worker?: ServiceWorker }>).detail;
      if (detail?.worker) setSwUpdateWorker(detail.worker);
    };
    window.addEventListener('obsidian:sw-update', onSwUpdate);
    return () => window.removeEventListener('obsidian:sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    if (shareToken || initStartedRef.current) return;
    initStartedRef.current = true; // StrictMode must not start a second, competing tab restoration.
    void initApp();
  }, [initApp, shareToken]);

  useEffect(() => {
    document.body.classList.toggle('is-mobile', isPhone);
    document.body.classList.toggle('is-phone', isPhone);
  }, [isPhone]);

  useEffect(() => {
    if (shareToken || actionHandledRef.current || authLoading || (authEnabled && !authenticated)) return;
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const action = params.get('action');
    const sharedTitle = params.get('title') || undefined;
    const sharedText = params.get('text') || undefined;
    const sharedUrl = params.get('url') || undefined;
    if (sharedTitle || sharedText || sharedUrl || action === 'capture') {
      setQuickCapturePrefill({ title: sharedTitle, text: sharedText, url: sharedUrl });
      setModal('quick-capture');
    } else if (action === 'new-note') {
      void createNewNote();
    } else if (action === 'daily') {
      void openDailyNote();
    } else if (action === 'search') {
      setLeftSidebar(true, 'search');
    } else if (!action) {
      const source = readSourceLink(params);
      if (!source || !workspaceReady) return;
      actionHandledRef.current = true;
      params.delete('vault');
      params.delete('file');
      window.history.replaceState(window.history.state, '', url);
      void openSourceLink(source);
      return;
    }
    actionHandledRef.current = true;
    window.history.replaceState(null, '', window.location.pathname);
  }, [shareToken, authEnabled, authLoading, authenticated, workspaceReady, createNewNote, openDailyNote, setLeftSidebar, setModal, setQuickCapturePrefill]);

  // Browser History (popstate) integration so Android/desktop Back closes overlays or walks pane history instead of exiting PWA
  const backGuardInitialized = useRef(false);
  useEffect(() => {
    if (authLoading || (authEnabled && !authenticated)) return;
    if (!backGuardInitialized.current) {
      backGuardInitialized.current = true;
      window.history.replaceState({ obsidianGuard: 1 }, '');
      window.history.pushState({ obsidianGuard: 2 }, '');
    }
    const onPopState = () => {
      const st = useAppStore.getState();
      if (st.modal) {
        st.setModal(null);
        window.history.pushState({ obsidianGuard: 2 }, '');
        return;
      }
      if (window.innerWidth < 768 && (st.leftSidebarOpen || st.rightSidebarOpen)) {
        st.setLeftSidebar(false);
        st.setRightSidebar(false);
        window.history.pushState({ obsidianGuard: 2 }, '');
        return;
      }
      const activePane = st.panes.find((p) => p.id === st.activePaneId) ?? st.panes[0];
      if (activePane && activePane.historyIndex > 0) {
        void st.navigateHistory(activePane.id, -1);
        window.history.pushState({ obsidianGuard: 2 }, '');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [authEnabled, authLoading, authenticated]);

  // Global Escape to close open modals (when not recording hotkeys)
  useEffect(() => {
    if (!modal) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if ((e.target as HTMLElement | null)?.dataset?.hotkeyCapture === 'true') return;
      if (modal === 'command-palette' || modal === 'quick-switcher') return; // handled inside CommandPalette
      e.preventDefault();
      setModal(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [modal, setModal]);

  // Apply theme, cssTheme (.obsidian/themes/), accent, font size, and enabled CSS snippets dynamically
  useEffect(() => {
    if (!config) return;
    const html = document.documentElement;
    html.classList.toggle('dark', config.theme !== 'light');
    html.classList.toggle('light', config.theme === 'light');
    html.classList.toggle('theme-dark', config.theme !== 'light');
    html.classList.toggle('theme-light', config.theme === 'light');
    html.style.setProperty('--accent-color', config.accentColor || '#8b5cf6');
    html.style.setProperty('--editor-font-size', `${config.fontSize || 16}px`);

    const activeThemeCss = config.cssTheme
      ? themes.find((t) => t.name === config.cssTheme)?.content || ''
      : '';
    let themeEl = document.getElementById('obsidian-web-theme') as HTMLStyleElement | null;
    if (!themeEl) {
      themeEl = document.createElement('style');
      themeEl.id = 'obsidian-web-theme';
      document.head.appendChild(themeEl);
    }
    themeEl.textContent = activeThemeCss;

    const enabled = new Set(config.enabledSnippets || []);
    const cssText = snippets
      .filter((s) => enabled.has(s.name))
      .map((s) => s.content)
      .join('\n\n');
    let styleEl = document.getElementById('obsidian-web-snippets') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'obsidian-web-snippets';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = cssText;
  }, [config, snippets, themes]);

  // Global keyboard shortcuts driven by .obsidian/hotkeys.json
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Do not intercept while user is recording a hotkey inside Settings
      if ((e.target as HTMLElement | null)?.dataset?.hotkeyCapture === 'true') return;
      const plugins = useAppStore.getState().config?.corePlugins || {};
      const hk = useAppStore.getState().hotkeys;

      const actions: Array<{ id: string; enabled?: boolean; run: () => void }> = [
        { id: 'command-palette:open', enabled: plugins.commandPalette !== false, run: () => setModal('command-palette') },
        { id: 'switcher:open', enabled: plugins.quickSwitcher !== false, run: () => setModal('quick-switcher') },
        { id: 'file-explorer:new-file', run: () => void createNewNote() },
        { id: 'graph:open', enabled: plugins.graph !== false, run: () => openGraphTab() },
        { id: 'app:open-settings', run: () => setModal('settings') },
        { id: 'global-search:open', run: () => setLeftSidebar(true, 'search') },
        {
          id: 'app:toggle-left-sidebar',
          run: () => setLeftSidebar(!useAppStore.getState().leftSidebarOpen),
        },
        { id: 'daily-notes', enabled: plugins.dailyNotes !== false, run: () => void openDailyNote() },
        { id: 'daily-notes:calendar', enabled: plugins.dailyNotes !== false, run: () => setModal('daily-calendar') },
        { id: 'zk-prefixer', enabled: plugins.zkPrefixer !== false, run: () => void createUniqueNote() },
        { id: 'quick-capture:open', run: () => setModal('quick-capture') },
        { id: 'tasks-hub:open', run: () => setModal('tasks-hub') },
        { id: 'workspaces:open', enabled: plugins.workspaces !== false, run: () => setModal('workspaces') },
        { id: 'file-recovery:open', enabled: plugins.fileRecovery !== false, run: () => setModal('file-recovery') },
        { id: 'note-composer:open', enabled: plugins.noteComposer !== false, run: () => setModal('note-composer') },
        { id: 'slides:start', enabled: plugins.slides !== false, run: () => setModal('slides') },
        { id: 'audio-recorder:open', enabled: plugins.audioRecorder !== false, run: () => setModal('audio-recorder') },
      ];

      for (const act of actions) {
        if (act.enabled === false) continue;
        const bindings = resolveCommandBindings(act.id, hk);
        if (bindings.some((b) => matchesHotkey(e, b))) {
          e.preventDefault();
          act.run();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createNewNote, createUniqueNote, hotkeys, openDailyNote, openGraphTab, setLeftSidebar, setModal]);

  if (shareToken) {
    return (
      <Suspense fallback={<div className="h-[100dvh] w-screen flex items-center justify-center bg-[#111216] text-zinc-400 text-sm">Загрузка…</div>}>
        <PublicShareView token={shareToken} />
      </Suspense>
    );
  }

  if (authLoading) {
    return (
      <div className="h-[100dvh] w-screen flex items-center justify-center bg-[#111216] text-zinc-400 text-sm">
        Загрузка ObsidianWeb...
      </div>
    );
  }

  if (authEnabled && !authenticated) {
    return <AuthGate />;
  }

  return (
    <div className="h-[100dvh] w-screen flex overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {isPhone ? (
        <MobileApp />
      ) : (
        <>
          <Ribbon />
          <LeftSidebar />
          <main className="flex-1 flex min-w-0 h-full divide-x divide-white/10">
            {panes.map((pane) => (
              <WorkspacePane key={pane.id} pane={pane} canClosePane={panes.length > 1} />
            ))}
          </main>
          <RightSidebar />
        </>
      )}

      <CommandPaletteAndModals />
      <QuickCaptureModal />
      <Suspense fallback={null}>
        <SettingsAndVaultModals />
        <DailyCalendarModal />
        <FileRecoveryModal />
        <WorkspacesModal />
        <NoteComposerModal />
        <SlidesModal />
        <AudioRecorderModal />
        <TasksHubModal />
        <ShareNoteModal />
      </Suspense>

      {swUpdateWorker && (
        <div
          className={`no-print fixed z-50 left-1/2 -translate-x-1/2 flex items-center gap-3 px-3.5 py-2 rounded-2xl border border-violet-500/40 bg-[#181922]/95 shadow-2xl text-xs text-zinc-100 anim-toast-in ${
            isPhone ? 'bottom-[calc(70px+env(safe-area-inset-bottom))]' : 'bottom-10'
          }`}
        >
          <span>Доступна новая версия</span>
          <button
            type="button"
            onClick={() => swUpdateWorker.postMessage({ type: 'SKIP_WAITING' })}
            className="px-2.5 py-1 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium cursor-pointer"
          >
            Обновить
          </button>
          <button
            type="button"
            onClick={() => setSwUpdateWorker(null)}
            className="text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Скрыть уведомление"
          >
            ×
          </button>
        </div>
      )}

      {/* Toasts */}
      <div
        className={`no-print fixed z-50 flex flex-col gap-2 pointer-events-none ${
          isPhone ? 'top-[calc(54px+env(safe-area-inset-top))] right-2.5 left-2.5' : 'bottom-10 right-4'
        }`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                e.currentTarget.dataset.touchStartX = String(e.touches[0].clientX);
                e.currentTarget.dataset.touchStartY = String(e.touches[0].clientY);
              }
            }}
            onTouchEnd={(e) => {
              const sx = Number(e.currentTarget.dataset.touchStartX || 0);
              const sy = Number(e.currentTarget.dataset.touchStartY || 0);
              const touch = e.changedTouches[0];
              if (!touch) return;
              if (Math.abs(touch.clientX - sx) > 50 || touch.clientY - sy > 35) {
                dismissToast(t.id);
              }
            }}
            className={`pointer-events-auto cursor-pointer px-3.5 py-2 rounded-xl border text-xs shadow-xl md:backdrop-blur-xl ${
              t.exiting ? 'anim-toast-out' : 'anim-toast-in'
            } ${
              t.kind === 'error'
                ? 'bg-red-950/95 border-red-500/40 text-red-200'
                : t.kind === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
                : 'bg-zinc-900/95 border-white/15 text-zinc-200'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
