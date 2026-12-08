import React from 'react';
import { ArrowLeft, ArrowRight, Menu, Plus } from 'lucide-react';
import { haptic } from '../../lib/mobileNative';
import { useAppStore } from '../../store/useAppStore';

interface MobileNavbarProps {
  onOpenTabs: () => void;
  onOpenMenu: () => void;
}

export const MobileNavbar: React.FC<MobileNavbarProps> = ({ onOpenTabs, onOpenMenu }) => {
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const navigateHistory = useAppStore((s) => s.navigateHistory);
  const createNewNote = useAppStore((s) => s.createNewNote);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const canBack = !!activePane && activePane.historyIndex > 0;
  const canForward = !!activePane && activePane.historyIndex < activePane.history.length - 1;
  const tabsCount = activePane?.tabs.length ?? 0;

  return (
    <nav
      aria-label="Мобильная навигация"
      className="mobile-navbar no-print fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[var(--bg-secondary)]/90 backdrop-blur-xl safe-bottom"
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
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 disabled:opacity-30 transition cursor-pointer"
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
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 disabled:opacity-30 transition cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic('medium');
            void createNewNote();
          }}
          aria-label="Новая заметка"
          title="Новая заметка"
          className="min-w-[48px] min-h-[44px] flex items-center justify-center rounded-2xl bg-violet-600/90 hover:bg-violet-500 text-white shadow-lg shadow-violet-950/40 active:scale-95 transition cursor-pointer"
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
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 transition cursor-pointer"
        >
          <span className="w-6 h-6 rounded-md border-[1.75px] border-current flex items-center justify-center text-[11px] font-bold leading-none">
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
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 active:scale-95 transition cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>
    </nav>
  );
};
