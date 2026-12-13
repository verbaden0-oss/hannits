import React from 'react';
import { ArrowLeft, ArrowRight, Menu, Plus, Zap } from 'lucide-react';
import { haptic } from '../../lib/mobileNative';
import { useAppStore } from '../../store/useAppStore';

interface MobileNavbarProps {
  onOpenTabs: () => void;
  onOpenMenu: () => void;
  hidden?: boolean;
}

export const MobileNavbar: React.FC<MobileNavbarProps> = ({ onOpenTabs, onOpenMenu, hidden = false }) => {
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const navigateHistory = useAppStore((s) => s.navigateHistory);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const setModal = useAppStore((s) => s.setModal);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const canBack = !!activePane && activePane.historyIndex > 0;
  const canForward = !!activePane && activePane.historyIndex < activePane.history.length - 1;
  const tabsCount = activePane?.tabs.length ?? 0;

  return (
    <nav
      aria-label="Мобильная навигация"
      aria-hidden={hidden}
      className={`mobile-navbar no-print fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[var(--bg-secondary)]/95 md:backdrop-blur-xl safe-bottom transition-[transform,opacity] duration-200 ease-spring will-change-transform ${
        hidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="h-14 flex items-center justify-around px-2">
        <button
          type="button"
          disabled={!canBack}
          onClick={() => {
            haptic('light');
            activePane && void navigateHistory(activePane.id, -1);
          }}
          aria-label="Назад"
          title="Назад"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 disabled:opacity-30 transition-[transform,opacity,background-color] duration-150 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={!canForward}
          onClick={() => {
            haptic('light');
            activePane && void navigateHistory(activePane.id, 1);
          }}
          aria-label="Вперёд"
          title="Вперёд"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 disabled:opacity-30 transition-[transform,opacity,background-color] duration-150 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic('medium');
            setModal('quick-capture');
          }}
          aria-label="Быстрая мысль"
          title="Quick Capture"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-amber-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
        >
          <Zap className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic('medium');
            void createNewNote();
          }}
          aria-label="Новая заметка"
          title="Новая заметка"
          className="min-w-[48px] min-h-[44px] flex items-center justify-center rounded-2xl bg-violet-600/90 hover:bg-violet-500 text-white shadow-lg shadow-violet-950/40 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic('selection');
            onOpenTabs();
          }}
          aria-label={`Вкладки (${tabsCount})`}
          title="Открытые вкладки"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
        >
          <span
            key={tabsCount}
            className="anim-icon-pop w-6 h-6 rounded-md border-[1.75px] border-current flex items-center justify-center text-[11px] font-bold leading-none"
          >
            {tabsCount > 99 ? '99' : tabsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptic('selection');
            onOpenMenu();
          }}
          aria-label="Меню действий"
          title="Меню"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-90 transition-[transform,background-color] duration-150 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>
    </nav>
  );
};
