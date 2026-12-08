import React, { useMemo, useRef } from 'react';
import {
  CalendarDays,
  ChevronDown,
  Database,
  FileCode2,
  GitGraph,
  LayoutDashboard,
  Search,
  Settings,
  Shuffle,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { LeftSidebar } from '../LeftSidebar';
import { RightSidebar } from '../RightSidebar';

interface MobileDrawerProps {
  side: 'left' | 'right';
  open: boolean;
  onClose: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({ side, open, onClose }) => {
  const vaults = useAppStore((s) => s.vaults);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const setModal = useAppStore((s) => s.setModal);
  const corePlugins = useAppStore((s) => s.config?.corePlugins) || {};
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const openGraphTab = useAppStore((s) => s.openGraphTab);
  const createNewCanvas = useAppStore((s) => s.createNewCanvas);
  const createNewBase = useAppStore((s) => s.createNewBase);
  const openDailyNote = useAppStore((s) => s.openDailyNote);
  const openRandomNote = useAppStore((s) => s.openRandomNote);

  const activeVaultName = useMemo(
    () => vaults.find((v) => v.id === activeVaultId)?.name || activeVaultId,
    [vaults, activeVaultId]
  );

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dy) > 50) return;
    if (side === 'left' && dx < -55) onClose();
    if (side === 'right' && dx > 55) onClose();
  };

  const quickActions: Array<{ icon: typeof Search; title: string; onClick: () => void; plugin?: string }> = [
    {
      icon: Search,
      title: 'Поиск',
      onClick: () => setLeftSidebar(true, 'search'),
    },
    {
      icon: GitGraph,
      title: 'Граф связей',
      plugin: 'graph',
      onClick: () => {
        openGraphTab();
        onClose();
      },
    },
    {
      icon: LayoutDashboard,
      title: 'Новый Canvas',
      plugin: 'canvas',
      onClick: () => {
        void createNewCanvas();
        onClose();
      },
    },
    {
      icon: Database,
      title: 'Новая база (.base)',
      plugin: 'bases',
      onClick: () => {
        void createNewBase();
        onClose();
      },
    },
    {
      icon: CalendarDays,
      title: 'Ежедневная заметка',
      plugin: 'dailyNotes',
      onClick: () => {
        void openDailyNote();
        onClose();
      },
    },
    {
      icon: FileCode2,
      title: 'Шаблоны',
      plugin: 'templates',
      onClick: () => {
        setModal('templates');
        onClose();
      },
    },
    {
      icon: Shuffle,
      title: 'Случайная заметка',
      onClick: () => {
        void openRandomNote();
        onClose();
      },
    },
    {
      icon: Settings,
      title: 'Настройки',
      onClick: () => {
        setModal('settings');
        onClose();
      },
    },
  ];

  return (
    <div
      aria-hidden={!open}
      className={`no-print fixed inset-0 z-40 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      {/* Drawer Panel */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`absolute top-0 bottom-0 w-[min(86vw,340px)] bg-[var(--bg-secondary)] shadow-2xl flex flex-col safe-top safe-bottom transition-transform duration-200 ease-out ${
          side === 'left'
            ? `left-0 border-r border-white/10 ${open ? 'translate-x-0' : '-translate-x-full'}`
            : `right-0 border-l border-white/10 ${open ? 'translate-x-0' : 'translate-x-full'}`
        }`}
      >
        {side === 'left' ? (
          <>
            {/* Vault Switcher Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setModal('vaults');
                  onClose();
                }}
                className="flex items-center gap-2 min-w-0 px-2 py-1.5 rounded-xl hover:bg-white/10 text-left cursor-pointer"
              >
                <span className="w-6 h-6 rounded-lg bg-violet-600/30 border border-violet-500/40 flex items-center justify-center text-xs font-bold text-violet-300 shrink-0">
                  {activeVaultName.slice(0, 1).toUpperCase()}
                </span>
                <span className="text-sm font-semibold text-white truncate">{activeVaultName}</span>
                <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть панель"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Ribbon Row */}
            <div className="flex items-center gap-1 px-2 py-1.5 border-b border-white/10 overflow-x-auto no-scrollbar shrink-0">
              {quickActions.filter((act) => !act.plugin || corePlugins[act.plugin] !== false).map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.title}
                    type="button"
                    title={act.title}
                    aria-label={act.title}
                    onClick={act.onClick}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            {/* Embedded LeftSidebar */}
            <LeftSidebar embedded />
          </>
        ) : (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 shrink-0">
              <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                Свойства и связи
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть панель"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <RightSidebar embedded />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
