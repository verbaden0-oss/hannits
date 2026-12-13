import React from 'react';
import {
  Calendar,
  CalendarDays,
  Command,
  Database,
  FilePlus2,
  FolderKanban,
  GitFork,
  Hash,
  History,
  Layers,
  LayoutDashboard,
  ListTodo,
  Mic,
  PanelLeft,
  PanelRight,
  Presentation,
  Search,
  Settings,
  Shuffle,
  Sparkles,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const Ribbon: React.FC = () => {
  const leftSidebarOpen = useAppStore((s) => s.leftSidebarOpen);
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const createUniqueNote = useAppStore((s) => s.createUniqueNote);
  const createNewCanvas = useAppStore((s) => s.createNewCanvas);
  const createNewBase = useAppStore((s) => s.createNewBase);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openRandomNote = useAppStore((s) => s.openRandomNote);
  const setModal = useAppStore((s) => s.setModal);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const connectedClients = useAppStore((s) => s.connectedClients);
  const config = useAppStore((s) => s.config);

  const plugins = config?.corePlugins || {};

  const btnCls =
    'w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition cursor-pointer relative';

  return (
    <aside className="no-print w-12 shrink-0 border-r border-white/10 bg-[var(--bg-secondary)] flex flex-col items-center py-2.5 justify-between z-20">
      <div className="flex flex-col items-center gap-1.5">
        <button
          title="Левая панель (Ctrl+\)"
          onClick={() => setLeftSidebar(!leftSidebarOpen)}
          className={`${btnCls} ${leftSidebarOpen ? 'text-violet-400 bg-violet-500/10' : ''}`}
        >
          <PanelLeft className="w-4.5 h-4.5" />
        </button>

        <div className="w-6 h-px bg-white/10 my-1" />

        {plugins.quickSwitcher !== false && (
          <button
            title="Быстрый переход (Ctrl+O)"
            onClick={() => setModal('quick-switcher')}
            className={btnCls}
          >
            <Search className="w-4.5 h-4.5" />
          </button>
        )}

        <button
          title="Новая заметка (Ctrl+N)"
          onClick={() => void createNewNote()}
          className={btnCls}
        >
          <FilePlus2 className="w-4.5 h-4.5" />
        </button>

        <button
          title="Quick Capture — быстрая мысль/задача (Alt+Q)"
          onClick={() => setModal('quick-capture')}
          className={btnCls}
        >
          <Zap className="w-4.5 h-4.5 text-amber-400" />
        </button>

        <button
          title="Центр задач — Tasks Hub (Alt+T)"
          onClick={() => setModal('tasks-hub')}
          className={btnCls}
        >
          <ListTodo className="w-4.5 h-4.5 text-emerald-400" />
        </button>

        {plugins.graph !== false && (
          <button
            title="Открыть Граф связей (Ctrl+G)"
            onClick={() => openGraphTab()}
            className={btnCls}
          >
            <GitFork className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.canvas !== false && (
          <button
            title="Создать Canvas-доску"
            onClick={() => void createNewCanvas()}
            className={btnCls}
          >
            <LayoutDashboard className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.bases !== false && (
          <button
            title="Создать Базу данных (.base)"
            onClick={() => void createNewBase()}
            className={btnCls}
          >
            <Database className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.dailyNotes !== false && (
          <>
            <button
              title="Открыть ежедневную заметку"
              onClick={() => void openDailyNote()}
              className={btnCls}
            >
              <CalendarDays className="w-4.5 h-4.5" />
            </button>
            <button
              title="Календарь Daily Notes"
              onClick={() => setModal('daily-calendar')}
              className={btnCls}
            >
              <Calendar className="w-4.5 h-4.5" />
            </button>
          </>
        )}

        {plugins.templates !== false && (
          <button
            title="Вставить шаблон"
            onClick={() => setModal('templates')}
            className={btnCls}
          >
            <Sparkles className="w-4.5 h-4.5" />
          </button>
        )}

        <button
          title="Случайная заметка"
          onClick={() => void openRandomNote()}
          className={btnCls}
        >
          <Shuffle className="w-4.5 h-4.5" />
        </button>

        {plugins.zkPrefixer !== false && (
          <button
            title="Unique Note (Zettelkasten)"
            onClick={() => void createUniqueNote()}
            className={btnCls}
          >
            <Hash className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.workspaces !== false && (
          <button
            title="Рабочие пространства (Workspaces)"
            onClick={() => setModal('workspaces')}
            className={btnCls}
          >
            <Layers className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.fileRecovery !== false && (
          <button
            title="Восстановление файлов и Корзина"
            onClick={() => setModal('file-recovery')}
            className={btnCls}
          >
            <History className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.slides !== false && (
          <button
            title="Презентация (Slides)"
            onClick={() => setModal('slides')}
            className={btnCls}
          >
            <Presentation className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.audioRecorder !== false && (
          <button
            title="Диктофон (Audio Recorder)"
            onClick={() => setModal('audio-recorder')}
            className={btnCls}
          >
            <Mic className="w-4.5 h-4.5" />
          </button>
        )}

        {plugins.commandPalette !== false && (
          <button
            title="Палитра команд (Ctrl+P)"
            onClick={() => setModal('command-palette')}
            className={btnCls}
          >
            <Command className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div
          title={
            wsConnected
              ? `VPS Sync онлайн (${connectedClients} устр.)`
              : 'Офлайн / Переподключение...'
          }
          className="w-9 h-9 rounded-xl flex items-center justify-center relative"
        >
          {wsConnected ? (
            <Wifi className="w-4 h-4 text-emerald-400" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-400" />
          )}
          {connectedClients > 1 && (
            <span className="absolute -top-0.5 -right-0.5 text-[9px] bg-emerald-500 text-black font-bold rounded-full px-1 leading-tight">
              {connectedClients}
            </span>
          )}
        </div>

        <button
          title="Правая панель (Обратные ссылки / Структура / Теги)"
          onClick={() => setRightSidebar(!rightSidebarOpen)}
          className={`${btnCls} ${rightSidebarOpen ? 'text-violet-400 bg-violet-500/10' : ''}`}
        >
          <PanelRight className="w-4.5 h-4.5" />
        </button>

        <button
          title="Хранилища (Vaults)"
          onClick={() => setModal('vaults')}
          className={btnCls}
        >
          <FolderKanban className="w-4.5 h-4.5" />
        </button>

        <button
          title="Настройки (Ctrl+,)"
          onClick={() => setModal('settings')}
          className={btnCls}
        >
          <Settings className="w-4.5 h-4.5" />
        </button>
      </div>
    </aside>
  );
};
