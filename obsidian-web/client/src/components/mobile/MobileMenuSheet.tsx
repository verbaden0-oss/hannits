import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CalendarDays,
  Database,
  FileCode2,
  FolderOpen,
  GitGraph,
  GitMerge,
  Hash,
  History,
  Layers,
  LayoutDashboard,
  Mic,
  Monitor,
  Pencil,
  Presentation,
  Search,
  Settings,
  Shuffle,
  Terminal,
  Trash2,
  Vibrate,
  X,
} from 'lucide-react';
import {
  haptic,
  isHapticSupported,
  isWakeLockActive,
  isWakeLockSupported,
  releaseWakeLock,
  requestWakeLock,
} from '../../lib/mobileNative';
import { useAppStore } from '../../store/useAppStore';

interface MobileMenuSheetProps {
  open: boolean;
  onClose: () => void;
}

export const MobileMenuSheet: React.FC<MobileMenuSheetProps> = ({ open, onClose }) => {
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const corePlugins = useAppStore((s) => s.config?.corePlugins) || {};
  const toast = useAppStore((s) => s.toast);
  const setModal = useAppStore((s) => s.setModal);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const createUniqueNote = useAppStore((s) => s.createUniqueNote);
  const createNewCanvas = useAppStore((s) => s.createNewCanvas);
  const createNewBase = useAppStore((s) => s.createNewBase);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openRandomNote = useAppStore((s) => s.openRandomNote);
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);
  const renameItem = useAppStore((s) => s.renameItem);
  const deleteItem = useAppStore((s) => s.deleteItem);

  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [wakeLockOn, setWakeLockOn] = useState(isWakeLockActive);
  const [hapticEnabled, setHapticEnabled] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('haptic-enabled') !== 'false';
    }
    return true;
  });

  // Sync wake lock state
  useEffect(() => {
    setWakeLockOn(isWakeLockActive());
  }, [open]);

  const toggleWakeLock = async () => {
    haptic('selection');
    if (isWakeLockActive()) {
      await releaseWakeLock();
      setWakeLockOn(false);
      toast('Экран может гаснуть', 'success');
    } else {
      const success = await requestWakeLock();
      setWakeLockOn(success);
      if (success) {
        toast('Экран не будет гаснуть', 'success');
      } else {
        toast('Wake Lock не поддерживается', 'error');
      }
    }
  };

  const toggleHaptic = () => {
    const newVal = !hapticEnabled;
    setHapticEnabled(newVal);
    localStorage.setItem('haptic-enabled', String(newVal));
    if (newVal) {
      haptic('success');
      toast('Вибрация включена', 'success');
    } else {
      toast('Вибрация выключена', 'success');
    }
  };

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId) || null;

  const isBookmarked = useMemo(
    () => !!activeTab && bookmarks.some((b) => b.type === 'file' && b.path === activeTab.path),
    [bookmarks, activeTab]
  );

  if (!open) return null;

  const closeAnd = (fn: () => void) => {
    setRenaming(false);
    onClose();
    fn();
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    let trimmed = renameDraft.trim();
    const oldName = activeTab.path.split('/').pop() || activeTab.path;
    const dotIdx = oldName.lastIndexOf('.');
    const oldExt = dotIdx > 0 ? oldName.slice(dotIdx) : '';
    if (trimmed && oldExt && !trimmed.includes('.')) {
      trimmed = `${trimmed}${oldExt}`;
    }
    if (!trimmed || trimmed === oldName) {
      setRenaming(false);
      return;
    }
    const parent = activeTab.path.includes('/')
      ? activeTab.path.slice(0, activeTab.path.lastIndexOf('/'))
      : '';
    const nextPath = parent ? `${parent}/${trimmed}` : trimmed;
    setRenaming(false);
    onClose();
    await renameItem(activeTab.path, nextPath);
  };

  const actions = [
    {
      icon: Terminal,
      label: 'Палитра команд',
      plugin: 'commandPalette',
      onClick: () => closeAnd(() => setModal('command-palette')),
    },
    {
      icon: Search,
      label: 'Быстрый переход',
      plugin: 'quickSwitcher',
      onClick: () => closeAnd(() => setModal('quick-switcher')),
    },
    {
      icon: Search,
      label: 'Поиск по хранилищу',
      onClick: () =>
        closeAnd(() => {
          setRightSidebar(false);
          setLeftSidebar(true, 'search');
        }),
    },
    {
      icon: GitGraph,
      label: 'Граф связей',
      plugin: 'graph',
      onClick: () => closeAnd(() => openGraphTab()),
    },
    {
      icon: LayoutDashboard,
      label: 'Новый Canvas',
      plugin: 'canvas',
      onClick: () => closeAnd(() => void createNewCanvas()),
    },
    {
      icon: Database,
      label: 'Новая база (.base)',
      plugin: 'bases',
      onClick: () => closeAnd(() => void createNewBase()),
    },
    {
      icon: CalendarDays,
      label: 'Ежедневная заметка',
      plugin: 'dailyNotes',
      onClick: () => closeAnd(() => void openDailyNote()),
    },
    {
      icon: Calendar,
      label: 'Календарь Daily Notes',
      plugin: 'dailyNotes',
      onClick: () => closeAnd(() => setModal('daily-calendar')),
    },
    {
      icon: Hash,
      label: 'Unique Note (ZK)',
      onClick: () => closeAnd(() => void createUniqueNote()),
    },
    {
      icon: FileCode2,
      label: 'Вставить шаблон',
      plugin: 'templates',
      onClick: () => closeAnd(() => setModal('templates')),
    },
    {
      icon: GitMerge,
      label: 'Note Composer',
      onClick: () => closeAnd(() => setModal('note-composer')),
    },
    {
      icon: Presentation,
      label: 'Слайды (Slides)',
      onClick: () => closeAnd(() => setModal('slides')),
    },
    {
      icon: Mic,
      label: 'Диктофон (Audio)',
      onClick: () => closeAnd(() => setModal('audio-recorder')),
    },
    {
      icon: History,
      label: 'Снапшоты и Корзина',
      onClick: () => closeAnd(() => setModal('file-recovery')),
    },
    {
      icon: Layers,
      label: 'Рабочие пространства',
      onClick: () => closeAnd(() => setModal('workspaces')),
    },
    {
      icon: Shuffle,
      label: 'Случайная заметка',
      onClick: () => closeAnd(() => void openRandomNote()),
    },
    {
      icon: Bookmark,
      label: 'Закладки',
      plugin: 'bookmarks',
      onClick: () =>
        closeAnd(() => {
          setRightSidebar(false);
          setLeftSidebar(true, 'bookmarks');
        }),
    },
    {
      icon: FolderOpen,
      label: 'Хранилища (Vaults)',
      onClick: () => closeAnd(() => setModal('vaults')),
    },
    {
      icon: Settings,
      label: 'Настройки',
      onClick: () => closeAnd(() => setModal('settings')),
    },
  ];

  // Mobile-specific toggles
  const mobileToggles = [
    ...(isWakeLockSupported()
      ? [
          {
            icon: Monitor,
            label: wakeLockOn ? 'Экран: не гаснет' : 'Не гасить экран',
            active: wakeLockOn,
            onClick: toggleWakeLock,
          },
        ]
      : []),
    ...(isHapticSupported()
      ? [
          {
            icon: Vibrate,
            label: hapticEnabled ? 'Вибрация: вкл' : 'Вибрация: выкл',
            active: hapticEnabled,
            onClick: toggleHaptic,
          },
        ]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-label="Меню действий"
      className="no-print fixed inset-0 z-50 flex flex-col justify-end"
    >
      <div
        onClick={() => closeAnd(() => {})}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      <div className="relative z-10 max-h-[85dvh] rounded-t-3xl border-t border-white/10 bg-[var(--bg-secondary)] shadow-2xl flex flex-col safe-bottom">
        {/* Handle & Header */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-white/10 shrink-0">
          <div className="w-8" />
          <div className="w-10 h-1 rounded-full bg-white/20" />
          <button
            type="button"
            onClick={() => closeAnd(() => {})}
            aria-label="Закрыть меню"
            className="w-8 h-8 flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
          {/* Active File Section */}
          {activeTab && activeTab.kind !== 'graph' && (
            <div className="rounded-2xl border border-white/10 bg-black/20 p-2 space-y-1">
              <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 truncate">
                Файл: {activeTab.path}
              </div>

              {renaming ? (
                <form onSubmit={handleRenameSubmit} className="flex items-center gap-2 px-2 py-1.5">
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    placeholder="Новое имя файла..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/40 border border-violet-500 text-sm text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      closeAnd(() =>
                        void toggleBookmark({
                          type: 'file',
                          path: activeTab.path,
                          title: activeTab.title,
                        })
                      )
                    }
                    className="w-full min-h-[48px] flex items-center gap-3 px-3 rounded-xl hover:bg-white/10 text-sm text-zinc-200 cursor-pointer"
                  >
                    <Bookmark className={`w-4 h-4 ${isBookmarked ? 'text-violet-400' : 'text-zinc-400'}`} />
                    <span>{isBookmarked ? 'Убрать из закладок' : 'Добавить в закладки'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRenameDraft(activeTab.path.split('/').pop() || activeTab.path);
                      setRenaming(true);
                    }}
                    className="w-full min-h-[48px] flex items-center gap-3 px-3 rounded-xl hover:bg-white/10 text-sm text-zinc-200 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 text-zinc-400" />
                    <span>Переименовать файл</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => closeAnd(() => void deleteItem(activeTab.path))}
                    className="w-full min-h-[48px] flex items-center gap-3 px-3 rounded-xl hover:bg-red-500/15 text-sm text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Удалить файл</span>
                  </button>
                </>
              )}
            </div>
          )}

          {/* General Obsidian Actions */}
          <div className="space-y-0.5 pb-2">
            {actions.filter((item) => !('plugin' in item) || corePlugins[(item as { plugin: string }).plugin] !== false).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    item.onClick();
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-sm text-zinc-200 cursor-pointer transition"
                >
                  <Icon className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile-specific toggles */}
          {mobileToggles.length > 0 && (
            <div className="border-t border-white/10 pt-2 pb-2 space-y-0.5">
              <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Мобильные функции
              </div>
              {mobileToggles.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`w-full min-h-[48px] flex items-center justify-between px-3.5 rounded-xl hover:bg-white/10 text-sm cursor-pointer transition ${
                      item.active ? 'text-violet-300' : 'text-zinc-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    <div
                      className={`w-9 h-5 rounded-full transition-colors ${
                        item.active ? 'bg-violet-600' : 'bg-zinc-700'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 mt-0.5 rounded-full bg-white shadow transition-transform ${
                          item.active ? 'translate-x-4.5 ml-0.5' : 'translate-x-0.5'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
