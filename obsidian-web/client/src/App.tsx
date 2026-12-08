import React, { useEffect, useRef } from 'react';
import { AudioRecorderModal } from './components/AudioRecorderModal';
import { AuthGate } from './components/AuthGate';
import { CommandPaletteAndModals } from './components/CommandPalette';
import { DailyCalendarModal } from './components/DailyCalendarModal';
import { FileRecoveryModal } from './components/FileRecoveryModal';
import { LeftSidebar } from './components/LeftSidebar';
import { NoteComposerModal } from './components/NoteComposerModal';
import { Ribbon } from './components/Ribbon';
import { RightSidebar } from './components/RightSidebar';
import { SettingsAndVaultModals } from './components/SettingsModal';
import { SlidesModal } from './components/SlidesModal';
import { WorkspacePane } from './components/WorkspacePane';
import { WorkspacesModal } from './components/WorkspacesModal';
import { MobileApp } from './components/mobile/MobileApp';
import { matchesHotkey, resolveCommandBindings } from './lib/hotkeys';
import { useIsPhone } from './lib/useIsPhone';
import { useAppStore } from './store/useAppStore';

export function App() {
  const initApp = useAppStore((s) => s.initApp);
  const authLoading = useAppStore((s) => s.authLoading);
  const authEnabled = useAppStore((s) => s.authEnabled);
  const authenticated = useAppStore((s) => s.authenticated);
  const panes = useAppStore((s) => s.panes);
  const config = useAppStore((s) => s.config);
  const snippets = useAppStore((s) => s.snippets);
  const themes = useAppStore((s) => s.themes);
  const hotkeys = useAppStore((s) => s.hotkeys);
  const toasts = useAppStore((s) => s.toasts);
  const setModal = useAppStore((s) => s.setModal);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const createUniqueNote = useAppStore((s) => s.createUniqueNote);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const isPhone = useIsPhone();
  const actionHandledRef = useRef(false);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    document.body.classList.toggle('is-mobile', isPhone);
    document.body.classList.toggle('is-phone', isPhone);
  }, [isPhone]);

  useEffect(() => {
    if (actionHandledRef.current || authLoading || (authEnabled && !authenticated)) return;
    actionHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;
    if (action === 'new-note') {
      void createNewNote();
    } else if (action === 'daily') {
      void openDailyNote();
    } else if (action === 'search') {
      setLeftSidebar(true, 'search');
    }
    window.history.replaceState(null, '', window.location.pathname);
  }, [authEnabled, authLoading, authenticated, createNewNote, openDailyNote, setLeftSidebar]);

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
      <SettingsAndVaultModals />
      <DailyCalendarModal />
      <FileRecoveryModal />
      <WorkspacesModal />
      <NoteComposerModal />
      <SlidesModal />
      <AudioRecorderModal />

      {/* Toasts */}
      <div
        className={`no-print fixed z-50 flex flex-col gap-2 pointer-events-none ${
          isPhone ? 'bottom-[calc(72px+env(safe-area-inset-bottom))] right-2 left-2' : 'bottom-10 right-4'
        }`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-2 rounded-xl border text-xs shadow-xl backdrop-blur-xl ${
              t.kind === 'error'
                ? 'bg-red-950/90 border-red-500/40 text-red-200'
                : t.kind === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : 'bg-zinc-900/90 border-white/15 text-zinc-200'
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
