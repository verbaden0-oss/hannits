import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function formatDateByPattern(d: Date, pattern = 'YYYY-MM-DD'): string {
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return pattern.replace(/YYYY/g, yyyy).replace(/MM/g, mm).replace(/DD/g, dd);
}

export const DailyCalendarModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const index = useAppStore((s) => s.index);
  const config = useAppStore((s) => s.config);
  const openDailyNote = useAppStore((s) => s.openDailyNote);

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const folder = (config?.dailyNotesFolder || 'Daily Notes').toLowerCase();
  const format = config?.dailyNotesFormat || 'YYYY-MM-DD';

  const existingDates = useMemo(() => {
    const set = new Set<string>();
    for (const n of index?.notes || []) {
      if (n.ext !== '.md') continue;
      if (n.path.toLowerCase().startsWith(`${folder}/`)) {
        const base = n.name.replace(/\.md$/i, '');
        set.add(base);
      }
    }
    return set;
  }, [index?.notes, folder]);

  if (modal !== 'daily-calendar') return null;

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  // Monday=0 ... Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const todayStr = formatDateByPattern(now, format);

  const cells: Array<{ day: number | null; dateStr?: string }> = [];
  for (let i = 0; i < startOffset; i++) cells.push({ day: null });
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(viewYear, viewMonth, day);
    cells.push({ day, dateStr: formatDateByPattern(d, format) });
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4 max-md:items-end max-md:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#16171f] shadow-2xl overflow-hidden anim-modal-in max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-3xl safe-bottom"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold text-white">Календарь Daily Notes</h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-xs font-semibold text-zinc-100">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </div>
            <button
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-zinc-500 font-semibold">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const hasNote = existingDates.has(cell.dateStr);
              const isToday = cell.dateStr === todayStr;
              return (
                <button
                  key={cell.dateStr}
                  onClick={() => {
                    setModal(null);
                    void openDailyNote(cell.dateStr);
                  }}
                  title={hasNote ? `Открыть ${cell.dateStr}` : `Создать ${cell.dateStr}`}
                  className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs transition cursor-pointer relative ${
                    isToday
                      ? 'bg-violet-600 text-white font-bold'
                      : hasNote
                      ? 'bg-violet-500/15 text-violet-200 hover:bg-violet-500/30 font-medium'
                      : 'text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <span>{cell.day}</span>
                  {hasNote && (
                    <span
                      className={`w-1 h-1 rounded-full mt-0.5 ${
                        isToday ? 'bg-white' : 'bg-violet-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-zinc-400">
            <span>Папка: {config?.dailyNotesFolder || 'Daily Notes'}</span>
            <button
              onClick={() => {
                setModal(null);
                void openDailyNote();
              }}
              className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
            >
              Сегодня
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
