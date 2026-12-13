import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Camera, CheckSquare, Clock, Inbox, Send, X, Zap } from 'lucide-react';
import { api } from '../lib/api';
import { compressImageToWebp } from '../lib/imageCompress';
import { applyTemplateVariables } from '../lib/markdown';
import { haptic } from '../lib/mobileNative';
import { useAppStore } from '../store/useAppStore';

const DRAFT_KEY = 'obsidian_quick_capture_draft';
function formatLocalDate(format = 'YYYY-MM-DD', d = new Date()): string {
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return format.replace(/YYYY/g, yyyy).replace(/MM/g, mm).replace(/DD/g, dd);
}

export const QuickCaptureModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const config = useAppStore((s) => s.config);
  const index = useAppStore((s) => s.index);
  const fileCache = useAppStore((s) => s.fileCache);
  const updateFileCache = useAppStore((s) => s.updateFileCache);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const quickCapturePrefill = useAppStore((s) => s.quickCapturePrefill);
  const setQuickCapturePrefill = useAppStore((s) => s.setQuickCapturePrefill);
  const toast = useAppStore((s) => s.toast);

  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(DRAFT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [target, setTarget] = useState<'daily' | 'inbox'>('daily');
  const [asTask, setAsTask] = useState(false);
  const [withTime, setWithTime] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (text) localStorage.setItem(DRAFT_KEY, text);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore storage errors
    }
  }, [text]);

  useEffect(() => {
    if (modal !== 'quick-capture') return;
    if (quickCapturePrefill) {
      const parts = [quickCapturePrefill.title, quickCapturePrefill.text, quickCapturePrefill.url]
        .map((x) => (x || '').trim())
        .filter(Boolean);
      if (parts.length > 0) setText(parts.join('\n'));
      setQuickCapturePrefill(null);
    }
  }, [modal, quickCapturePrefill, setQuickCapturePrefill]);

  if (modal !== 'quick-capture') return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0 || uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      const compressed = await Promise.all(files.map((f) => compressImageToWebp(f)));
      const uploaded = await Promise.all(compressed.map((f) => api.uploadAttachment(activeVaultId, f)));
      const embeds = uploaded.map((r) => `![[${r.path}]]`).join('\n');
      setText((prev) => (prev.trimEnd() ? `${prev.trimEnd()}\n${embeds}\n` : `${embeds}\n`));
      haptic('light');
      toast(`Фото добавлено (${uploaded.length})`, 'success');
    } catch (err) {
      toast(`Ошибка загрузки фото: ${(err as Error).message}`, 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const submitCapture = async () => {
    const clean = text.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const today = formatLocalDate(config?.dailyNotesFormat || 'YYYY-MM-DD', now);
      const dailyFolder = config?.dailyNotesFolder || 'Daily Notes';
      const targetPath = target === 'daily' ? `${dailyFolder}/${today}.md` : 'Inbox.md';

      let existing = fileCache[targetPath]?.content;
      if (existing === undefined) {
        const existsInIndex = (index?.notes || []).some(
          (n) => n.path.toLowerCase() === targetPath.toLowerCase()
        );
        if (existsInIndex) {
          try {
            const res = await api.readFile(activeVaultId, targetPath);
            existing = res.content;
          } catch {
            existing = '';
          }
        }
      }

      if (existing === undefined) {
        if (target === 'daily') {
          existing = `---\ntags: [daily]\ncreated: ${formatLocalDate('YYYY-MM-DD', now)}\n---\n\n# ${today}\n\n## Задачи дня\n- [ ] \n\n## Заметки\n`;
          if (config?.dailyNotesTemplate) {
            try {
              const tpl = await api.readFile(activeVaultId, config.dailyNotesTemplate);
              existing = applyTemplateVariables(tpl.content, today);
            } catch {
              // keep default
            }
          }
        } else {
          existing = `---\ntags: [inbox]\ncreated: ${formatLocalDate('YYYY-MM-DD', now)}\n---\n\n# Inbox\n\n`;
        }
      }

      const prefixParts: string[] = [];
      if (asTask) prefixParts.push('- [ ]');
      else prefixParts.push('-');
      if (withTime) prefixParts.push(`\`${hhmm}\``);

      const lines = clean.split(/\r?\n/);
      const firstLine = `${prefixParts.join(' ')} ${lines[0]}`;
      const restLines = lines.slice(1).map((l) => `  ${l}`);
      const entry = [firstLine, ...restLines].join('\n');

      const nextContent = `${existing.trimEnd()}\n${entry}\n`;
      const saved = await api.writeFile(activeVaultId, targetPath, nextContent);
      updateFileCache(targetPath, nextContent, saved.mtime);
      await refreshVaultData();
      haptic('success');
      toast(`Сохранено в ${targetPath}`, 'success');
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setText('');
      setModal(null);
    } catch (err) {
      toast(`Ошибка Quick Capture: ${(err as Error).message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-start justify-center pt-16 sm:pt-24 p-3 sm:p-4 max-md:pt-[calc(env(safe-area-inset-top)+8px)] max-md:p-2"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#16171f]/95 md:backdrop-blur-xl shadow-2xl overflow-hidden anim-modal-top-in"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold text-white">Quick Capture — Быстрая запись</h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <textarea
            autoFocus
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submitCapture();
              }
            }}
            placeholder="Запишите мысль, ссылку, цитату или задачу — текущая вкладка останется открытой..."
            className="w-full rounded-xl bg-black/40 border border-white/10 p-3 text-sm text-zinc-100 outline-none focus:border-violet-500 resize-none select-text"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTarget('daily')}
                className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition ${
                  target === 'daily'
                    ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" /> Daily Note
              </button>
              <button
                type="button"
                onClick={() => setTarget('inbox')}
                className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition ${
                  target === 'inbox'
                    ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" /> Inbox.md
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAsTask(!asTask)}
                className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition ${
                  asTask
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" /> Задача
              </button>
              <button
                type="button"
                onClick={() => setWithTime(!withTime)}
                className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition ${
                  withTime
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" /> Время
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-zinc-200 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span>{uploadingPhoto ? 'Сжатие…' : 'Фото'}</span>
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e)}
              />
              <span className="hidden sm:inline text-[11px] text-zinc-500">Ctrl+Enter для отправки</span>
            </div>
            <button
              type="button"
              disabled={!text.trim() || saving || uploadingPhoto}
              onClick={() => void submitCapture()}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
