import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Circle, ListTodo, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { haptic } from '../lib/mobileNative';
import { useAppStore } from '../store/useAppStore';
import type { VaultTaskItem } from '../types';

type TaskFilter = 'open' | 'today' | 'overdue' | 'done' | 'all';

function localTodayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const TasksHubModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const openFile = useAppStore((s) => s.openFile);
  const updateFileCache = useAppStore((s) => s.updateFileCache);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const toast = useAppStore((s) => s.toast);

  const [tasks, setTasks] = useState<VaultTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>('open');
  const [query, setQuery] = useState('');

  const loadTasks = async () => {
    setLoading(true);
    try {
      const res = await api.listTasks(activeVaultId);
      setTasks(res.tasks);
    } catch (err) {
      toast(`Ошибка загрузки задач: ${(err as Error).message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (modal !== 'tasks-hub') return;
    void loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, activeVaultId]);

  const today = localTodayIso();

  const counts = useMemo(() => {
    let open = 0;
    let done = 0;
    let todayCount = 0;
    let overdue = 0;
    for (const t of tasks) {
      if (t.done) {
        done++;
      } else {
        open++;
        if (t.dueDate === today) todayCount++;
        else if (t.dueDate && t.dueDate < today) overdue++;
      }
    }
    return { all: tasks.length, open, done, today: todayCount, overdue };
  }, [tasks, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter === 'open' && t.done) return false;
      if (filter === 'done' && !t.done) return false;
      if (filter === 'today' && (t.done || t.dueDate !== today)) return false;
      if (filter === 'overdue' && (t.done || !t.dueDate || t.dueDate >= today)) return false;
      if (!q) return true;
      return (
        t.text.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.path.toLowerCase().includes(q) ||
        t.tags.some((tag) => `#${tag}`.toLowerCase().includes(q))
      );
    });
  }, [tasks, filter, query, today]);

  if (modal !== 'tasks-hub') return null;

  const handleToggle = async (item: VaultTaskItem) => {
    haptic('selection');
    try {
      setTasks((prev) =>
        prev.map((t) =>
          t.path === item.path && t.line === item.line ? { ...t, done: !t.done } : t
        )
      );
      const res = await api.toggleTask(activeVaultId, item.path, item.line);
      updateFileCache(res.path, res.content, res.mtime);
      void refreshVaultData();
    } catch (err) {
      toast(`Не удалось переключить задачу: ${(err as Error).message}`, 'error');
      void loadTasks();
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-3 sm:p-4 max-md:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-[80vh] rounded-2xl border border-white/15 bg-[#16171f] shadow-2xl flex flex-col overflow-hidden anim-slide-right-in max-md:w-full max-md:h-[100dvh] max-md:max-w-none max-md:rounded-none max-md:border-0 safe-top safe-bottom"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Центр задач (Tasks Hub)</h2>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
              {counts.open} активных
            </span>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-black/20">
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {(
              [
                { id: 'open', label: `Активные (${counts.open})` },
                { id: 'today', label: `Сегодня (${counts.today})` },
                { id: 'overdue', label: `Просрочено (${counts.overdue})` },
                { id: 'done', label: `Выполнено (${counts.done})` },
                { id: 'all', label: `Все (${counts.all})` },
              ] as Array<{ id: TaskFilter; label: string }>
            ).map((pill) => (
              <button
                key={pill.id}
                onClick={() => setFilter(pill.id)}
                className={`px-2.5 py-1 rounded-xl cursor-pointer transition ${
                  filter === pill.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/5 text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Фильтр по тексту, #тегу..."
              className="w-full rounded-xl bg-black/40 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {loading && tasks.length === 0 ? (
            <div className="text-center text-xs text-zinc-500 py-12">Сбор задач из хранилища...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center text-xs text-zinc-500 py-12">
              Нет задач по выбранному фильтру. Создайте задачу в любой заметке через <code>- [ ]</code>.
            </div>
          ) : (
            filtered.map((item) => {
              const isOverdue = !item.done && item.dueDate && item.dueDate < today;
              const isToday = !item.done && item.dueDate === today;
              return (
                <div
                  key={`${item.path}:${item.line}`}
                  className="flex items-start gap-2.5 px-3 py-2.5 max-md:py-3 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    className="mt-0.5 text-zinc-400 hover:text-emerald-400 cursor-pointer shrink-0"
                    title={item.done ? 'Вернуть в активные' : 'Отметить выполненной'}
                  >
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModal(null);
                      void openFile(item.path, { line: item.line });
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer space-y-1"
                  >
                    <div className={`text-xs ${item.done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                      {item.text}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span className="text-violet-300/90 font-medium truncate">
                        {item.title}:{item.line}
                      </span>
                      {item.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] ${
                            isOverdue
                              ? 'bg-red-500/20 text-red-300'
                              : isToday
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          <Calendar className="w-2.5 h-2.5" /> {item.dueDate}
                        </span>
                      )}
                      {item.tags.map((tag) => (
                        <span key={tag} className="px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300 text-[10px]">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
