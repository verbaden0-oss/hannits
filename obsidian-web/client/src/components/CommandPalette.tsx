import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  Command,
  Database,
  FilePlus2,
  FolderKanban,
  GitFork,
  GitMerge,
  Hash,
  History,
  Layers,
  LayoutDashboard,
  Mic,
  Presentation,
  Search,
  Settings,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { formatPrimaryHotkey } from '../lib/hotkeys';
import { useAppStore } from '../store/useAppStore';

export const CommandPaletteAndModals: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const index = useAppStore((s) => s.index);
  const openFile = useAppStore((s) => s.openFile);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const createUniqueNote = useAppStore((s) => s.createUniqueNote);
  const createNewCanvas = useAppStore((s) => s.createNewCanvas);
  const createNewBase = useAppStore((s) => s.createNewBase);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openRandomNote = useAppStore((s) => s.openRandomNote);
  const splitPane = useAppStore((s) => s.splitPane);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const config = useAppStore((s) => s.config);
  const hotkeys = useAppStore((s) => s.hotkeys);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const insertTemplateIntoActiveNote = useAppStore((s) => s.insertTemplateIntoActiveNote);

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    setQuery('');
    setCursor(0);
  }, [modal]);

  const commands = useMemo(
    () => [
      { id: 'new-note', label: 'Создать новую заметку', shortcut: formatPrimaryHotkey('file-explorer:new-file', hotkeys), icon: FilePlus2, run: () => void createNewNote() },
      { id: 'unique-note', label: 'Unique Note: создать Zettelkasten-заметку', shortcut: formatPrimaryHotkey('zk-prefixer', hotkeys), icon: Hash, run: () => void createUniqueNote() },
      { plugin: 'quickSwitcher', id: 'quick-switcher', label: 'Быстрый переход к файлу', shortcut: formatPrimaryHotkey('switcher:open', hotkeys), icon: Search, run: () => setModal('quick-switcher') },
      { plugin: 'graph', id: 'graph', label: 'Открыть Граф связей', shortcut: formatPrimaryHotkey('graph:open', hotkeys), icon: GitFork, run: () => openGraphTab() },
      { plugin: 'canvas', id: 'new-canvas', label: 'Создать Canvas-доску', shortcut: '', icon: LayoutDashboard, run: () => void createNewCanvas() },
      { plugin: 'bases', id: 'new-base', label: 'Создать Базу данных (.base YAML)', shortcut: '', icon: Database, run: () => void createNewBase() },
      { plugin: 'dailyNotes', id: 'daily', label: 'Открыть ежедневную заметку', shortcut: formatPrimaryHotkey('daily-notes', hotkeys), icon: CalendarDays, run: () => void openDailyNote() },
      { plugin: 'dailyNotes', id: 'daily-calendar', label: 'Календарь ежедневных заметок', shortcut: formatPrimaryHotkey('daily-notes:calendar', hotkeys), icon: Calendar, run: () => setModal('daily-calendar') },
      { plugin: 'templates', id: 'template', label: 'Вставить шаблон в текущую заметку', shortcut: '', icon: Sparkles, run: () => setModal('templates') },
      { id: 'note-composer', label: 'Note Composer: вынести или объединить заметку', shortcut: formatPrimaryHotkey('note-composer:open', hotkeys), icon: GitMerge, run: () => setModal('note-composer') },
      { id: 'slides', label: 'Slides: запустить презентацию текущей заметки', shortcut: formatPrimaryHotkey('slides:start', hotkeys), icon: Presentation, run: () => setModal('slides') },
      { id: 'audio-recorder', label: 'Audio Recorder: записать голосовую заметку', shortcut: formatPrimaryHotkey('audio-recorder:open', hotkeys), icon: Mic, run: () => setModal('audio-recorder') },
      { plugin: 'properties', id: 'properties-view', label: 'Свойства хранилища (Properties View)', shortcut: '', icon: SlidersHorizontal, run: () => setRightSidebar(true, 'properties') },
      { id: 'file-recovery', label: 'Восстановление файлов (File Recovery) и Корзина', shortcut: formatPrimaryHotkey('file-recovery:open', hotkeys), icon: History, run: () => setModal('file-recovery') },
      { id: 'workspaces', label: 'Рабочие пространства (Workspaces)', shortcut: formatPrimaryHotkey('workspaces:open', hotkeys), icon: Layers, run: () => setModal('workspaces') },
      { id: 'random', label: 'Открыть случайную заметку', shortcut: '', icon: Shuffle, run: () => void openRandomNote() },
      { id: 'split', label: 'Разделить экран по вертикали', shortcut: '', icon: LayoutDashboard, run: () => splitPane() },
      { id: 'search-vault', label: 'Поиск и замена по всему хранилищу', shortcut: formatPrimaryHotkey('global-search:open', hotkeys), icon: Search, run: () => setLeftSidebar(true, 'search') },
      {
        id: 'toggle-theme',
        label: `Переключить тему (${config?.theme === 'light' ? 'Тёмная' : 'Светлая'})`,
        shortcut: '',
        icon: Settings,
        run: () => void updateConfig({ theme: config?.theme === 'light' ? 'dark' : 'light' }),
      },
      { id: 'vaults', label: 'Управление хранилищами (Vaults)', shortcut: '', icon: FolderKanban, run: () => setModal('vaults') },
      { id: 'settings', label: 'Открыть Настройки', shortcut: formatPrimaryHotkey('app:open-settings', hotkeys), icon: Settings, run: () => setModal('settings') },
    ],
    [
      config?.theme,
      createNewBase,
      createNewCanvas,
      createNewNote,
      createUniqueNote,
      hotkeys,
      openDailyNote,
      openGraphTab,
      openRandomNote,
      setLeftSidebar,
      setRightSidebar,
      setModal,
      splitPane,
      updateConfig,
    ]
  );

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cp = config?.corePlugins || {};
    const enabled = commands.filter(
      (c) => !('plugin' in c) || cp[(c as { plugin: string }).plugin] !== false
    );
    return q ? enabled.filter((c) => c.label.toLowerCase().includes(q)) : enabled;
  }, [commands, query, config?.corePlugins]);

  const filteredNotes = useMemo(() => {
    const notes = index?.notes || [];
    const q = query.trim().toLowerCase();
    return q
      ? notes.filter((n) => n.title.toLowerCase().includes(q) || n.path.toLowerCase().includes(q))
      : notes.slice(0, 30);
  }, [index?.notes, query]);

  const templates = useMemo(() => {
    const folder = (config?.templatesFolder || 'Templates').toLowerCase();
    const q = query.trim().toLowerCase();
    return (index?.notes || []).filter(
      (n) =>
        n.ext === '.md' &&
        n.path.toLowerCase().startsWith(`${folder}/`) &&
        (!q || n.title.toLowerCase().includes(q) || n.path.toLowerCase().includes(q))
    );
  }, [index?.notes, config?.templatesFolder, query]);

  if (modal !== 'command-palette' && modal !== 'quick-switcher' && modal !== 'templates') {
    return null;
  }

  const listLen =
    modal === 'command-palette'
      ? filteredCommands.length
      : modal === 'templates'
      ? templates.length
      : filteredNotes.length || 1;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setModal(null);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => (c + 1) % Math.max(1, listLen));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c - 1 + Math.max(1, listLen)) % Math.max(1, listLen));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (modal === 'command-palette') {
        const cmd = filteredCommands[cursor];
        if (cmd) {
          setModal(null);
          cmd.run();
        }
      } else if (modal === 'templates') {
        const t = templates[cursor];
        if (t) void insertTemplateIntoActiveNote(t.path);
      } else {
        const n = filteredNotes[cursor];
        if (n) {
          setModal(null);
          void openFile(n.path);
        } else if (query.trim()) {
          setModal(null);
          void createNewNote('', query.trim());
        }
      }
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 p-4 max-md:pt-[calc(env(safe-area-inset-top)+8px)] max-md:p-2"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#181920]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
          {modal === 'command-palette' ? (
            <Command className="w-4 h-4 text-violet-400 shrink-0" />
          ) : modal === 'templates' ? (
            <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-violet-400 shrink-0" />
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              modal === 'command-palette'
                ? 'Введите команду...'
                : modal === 'templates'
                ? 'Выберите шаблон для вставки...'
                : 'Введите имя заметки или создайте новую...'
            }
            className="flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <span className="text-[11px] text-zinc-500">ESC</span>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {modal === 'command-palette' &&
            filteredCommands.map((cmd, idx) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.id}
                  onClick={() => {
                    setModal(null);
                    cmd.run();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                    idx === cursor ? 'bg-violet-600 text-white' : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5 opacity-80" />
                    <span>{cmd.label}</span>
                  </span>
                  {cmd.shortcut && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 opacity-80">
                      {cmd.shortcut}
                    </span>
                  )}
                </button>
              );
            })}

          {modal === 'quick-switcher' && (
            <>
              {filteredNotes.map((n, idx) => (
                <button
                  key={n.path}
                  onClick={() => {
                    setModal(null);
                    void openFile(n.path);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                    idx === cursor ? 'bg-violet-600 text-white' : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  <span className="truncate font-medium">{n.title}</span>
                  <span className="text-[11px] opacity-60 truncate max-w-[45%]">{n.path}</span>
                </button>
              ))}
              {filteredNotes.length === 0 && query.trim() && (
                <button
                  onClick={() => {
                    setModal(null);
                    void createNewNote('', query.trim());
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-violet-600 text-white text-xs cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>Создать заметку «{query.trim()}»</span>
                </button>
              )}
            </>
          )}

          {modal === 'templates' && (
            <>
              {templates.length === 0 && (
                <div className="p-4 text-xs text-zinc-500 text-center">
                  Шаблоны не найдены в папке {config?.templatesFolder || 'Templates'}.
                </div>
              )}
              {templates.map((t, idx) => (
                <button
                  key={t.path}
                  onClick={() => void insertTemplateIntoActiveNote(t.path)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer ${
                    idx === cursor ? 'bg-violet-600 text-white' : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  <span>{t.title}</span>
                  <span className="text-[11px] opacity-60">{t.path}</span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
