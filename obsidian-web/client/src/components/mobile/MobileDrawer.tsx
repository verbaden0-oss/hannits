import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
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
import { haptic } from '../../lib/mobileNative';
import { useAppStore } from '../../store/useAppStore';
import { LeftSidebar } from '../LeftSidebar';
import { RightSidebar } from '../RightSidebar';

export interface MobileDrawerHandle {
  setDragProgress: (progress: number | null) => void;
  getWidth: () => number;
}

interface MobileDrawerProps {
  side: 'left' | 'right';
  open: boolean;
  onClose: () => void;
}

export const MobileDrawer = forwardRef<MobileDrawerHandle, MobileDrawerProps>(({ side, open, onClose }, ref) => {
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

  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [settledHidden, setSettledHidden] = useState(!open);

  useEffect(() => {
    if (open) {
      setSettledHidden(false);
      return;
    }
    const timer = window.setTimeout(() => setSettledHidden(true), 310);
    return () => window.clearTimeout(timer);
  }, [open]);

  const applyDragProgress = (progress: number | null) => {
    const root = rootRef.current;
    const backdrop = backdropRef.current;
    const panel = panelRef.current;
    if (!root || !backdrop || !panel) return;

    if (progress === null) {
      root.style.visibility = '';
      root.style.opacity = '';
      root.style.pointerEvents = '';
      backdrop.style.transition = '';
      backdrop.style.opacity = '';
      panel.style.transition = '';
      panel.style.transform = '';
      return;
    }

    const clamped = Math.max(0, Math.min(1, progress));
    setSettledHidden(false);
    root.style.visibility = 'visible';
    root.style.opacity = '1';
    root.style.pointerEvents = 'auto';
    backdrop.style.transition = 'none';
    backdrop.style.opacity = String(clamped);
    panel.style.transition = 'none';
    const pct = side === 'left' ? (clamped - 1) * 100 : (1 - clamped) * 100;
    panel.style.transform = `translate3d(${pct}%, 0, 0)`;
  };

  useImperativeHandle(ref, () => ({
    setDragProgress: applyDragProgress,
    getWidth: () => panelRef.current?.offsetWidth || Math.min(window.innerWidth * 0.86, 340),
  }));

  const dragRef = useRef<{
    x: number;
    y: number;
    t0: number;
    locked: boolean;
    rejected: boolean;
    width: number;
    lastProgress: number;
  } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!open || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-ignore-swipe]')) return;
    const t = e.touches[0];
    dragRef.current = {
      x: t.clientX,
      y: t.clientY,
      t0: performance.now(),
      locked: false,
      rejected: false,
      width: panelRef.current?.offsetWidth || 300,
      lastProgress: 1,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const d = dragRef.current;
    if (!d || d.rejected || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - d.x;
    const dy = t.clientY - d.y;

    if (!d.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        d.rejected = true;
        return;
      }
      const closingDir = side === 'left' ? dx < -8 : dx > 8;
      if (closingDir && Math.abs(dx) > Math.abs(dy) * 1.2) {
        d.locked = true;
      } else if (Math.abs(dx) > 14 && !closingDir) {
        d.rejected = true;
        return;
      } else {
        return;
      }
    }

    const closingDx = side === 'left' ? Math.max(0, -dx) : Math.max(0, dx);
    const progress = Math.max(0, Math.min(1, 1 - closingDx / d.width));
    d.lastProgress = progress;
    applyDragProgress(progress);
  };

  const finishDrag = (e: React.TouchEvent, cancelled: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || !d.locked) return;
    const dx = e.changedTouches[0] ? e.changedTouches[0].clientX - d.x : 0;
    const velocity = Math.abs(dx) / Math.max(1, performance.now() - d.t0);
    applyDragProgress(null);
    if (!cancelled && (d.lastProgress < 0.65 || velocity > 0.45)) {
      haptic('light');
      onClose();
    }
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
      ref={rootRef}
      aria-hidden={!open}
      className={`no-print fixed inset-0 z-40 transition-opacity duration-300 ease-spring ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      } ${!open && settledHidden ? 'invisible' : 'visible'}`}
    >
      {/* Backdrop */}
      <div
        ref={backdropRef}
        onClick={onClose}
        className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ease-spring ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Drawer Panel */}
      <div
        ref={panelRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={(e) => finishDrag(e, false)}
        onTouchCancel={(e) => finishDrag(e, true)}
        className={`absolute top-0 bottom-0 w-[min(86vw,340px)] bg-[var(--bg-secondary)] shadow-2xl flex flex-col safe-top safe-bottom transition-transform duration-300 ease-spring will-change-transform ${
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
            <div
              data-ignore-swipe="true"
              onTouchStart={(e) => e.stopPropagation()}
              className="flex items-center gap-1 px-2 py-1.5 border-b border-white/10 overflow-x-auto no-scrollbar shrink-0"
            >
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
});

MobileDrawer.displayName = 'MobileDrawer';
