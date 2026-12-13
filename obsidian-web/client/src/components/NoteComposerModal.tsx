import React, { useEffect, useMemo, useState } from 'react';
import { FileOutput, GitMerge, X } from 'lucide-react';
import { api } from '../lib/api';
import { getActiveEditorView } from '../lib/editorBridge';
import { useAppStore } from '../store/useAppStore';

export const NoteComposerModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const index = useAppStore((s) => s.index);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const openFile = useAppStore((s) => s.openFile);
  const closeTab = useAppStore((s) => s.closeTab);
  const updateFileCache = useAppStore((s) => s.updateFileCache);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const toast = useAppStore((s) => s.toast);

  const [mode, setMode] = useState<'extract' | 'merge'>('extract');
  const [extractTitle, setExtractTitle] = useState('');
  const [extractAsEmbed, setExtractAsEmbed] = useState(false);
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [mergeQuery, setMergeQuery] = useState('');
  const [deleteSource, setDeleteSource] = useState(true);
  const [busy, setBusy] = useState(false);

  const activePane = panes.find((p) => p.id === activePaneId);
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId);

  useEffect(() => {
    if (modal !== 'note-composer') return;
    const view = getActiveEditorView();
    if (view) {
      const { from, to } = view.state.selection.main;
      const sel = from < to ? view.state.sliceDoc(from, to) : '';
      setSelectedSnippet(sel);
      if (sel.trim()) {
        const firstLine = sel.trim().split(/\r?\n/)[0].replace(/^#+\s*/, '').slice(0, 60);
        setExtractTitle(firstLine || 'Вынесенная заметка');
        setMode('extract');
      } else {
        setExtractTitle('');
        setMode('merge');
      }
    } else {
      setSelectedSnippet('');
      setExtractTitle('');
      setMode('merge');
    }
    setMergeQuery('');
  }, [modal]);

  const mergeTargets = useMemo(() => {
    const q = mergeQuery.trim().toLowerCase();
    return (index?.notes || [])
      .filter(
        (n) =>
          n.ext === '.md' &&
          n.path !== activeTab?.path &&
          (!q || n.title.toLowerCase().includes(q) || n.path.toLowerCase().includes(q))
      )
      .slice(0, 25);
  }, [index?.notes, activeTab?.path, mergeQuery]);

  if (modal !== 'note-composer') return null;

  const isMdActive = activeTab?.kind === 'note';

  const handleExtract = async () => {
    const title = extractTitle.trim();
    if (!title) return;
    const view = getActiveEditorView();
    const textToExtract = selectedSnippet.trim();
    if (!textToExtract) {
      toast('Выделите текст в редакторе или введите фрагмент для выноса', 'error');
      return;
    }

    setBusy(true);
    try {
      const folder = activeTab?.path.includes('/')
        ? activeTab.path.slice(0, activeTab.path.lastIndexOf('/'))
        : '';
      const newPath = await createNewNote(folder, title, `# ${title}\n\n${textToExtract}\n`, false);
      const targetName = newPath.replace(/\.md$/i, '');
      const linkText = extractAsEmbed ? `![[${targetName}]]` : `[[${targetName}]]`;
      if (view) {
        const { from, to } = view.state.selection.main;
        if (from < to) {
          view.dispatch({ changes: { from, to, insert: linkText } });
        }
      }
      await openFile(newPath);
      toast(`Фрагмент вынесен в ${newPath}`, 'success');
      setModal(null);
    } catch (err) {
      toast(`Ошибка выноса заметки: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMerge = async (targetPath: string) => {
    if (!activeTab || !isMdActive) return;
    setBusy(true);
    try {
      const res = await api.mergeNotes(activeVaultId, activeTab.path, targetPath, deleteSource);
      updateFileCache(res.targetPath, res.content, res.mtime);
      if (deleteSource && activePane) {
        closeTab(activePane.id, activeTab.id);
      }
      await refreshVaultData();
      await openFile(res.targetPath);
      toast(
        `Объединено с ${res.targetPath}${res.updatedFiles.length ? ` (обновлено ссылок: ${res.updatedFiles.length})` : ''}`,
        'success'
      );
      setModal(null);
    } catch (err) {
      toast(`Ошибка объединения: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#16171f] shadow-2xl overflow-hidden anim-modal-in"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold text-white">Note Composer</h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isMdActive ? (
          <div className="p-6 text-center text-xs text-zinc-400">
            Откройте Markdown-заметку, чтобы вынести выделение или объединить её с другой заметкой.
          </div>
        ) : (
          <div className="p-4 space-y-4">
            <div className="flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-xs">
              <button
                onClick={() => setMode('extract')}
                className={`flex-1 px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  mode === 'extract' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <FileOutput className="w-3.5 h-3.5" /> Вынести в новую заметку
              </button>
              <button
                onClick={() => setMode('merge')}
                className={`flex-1 px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  mode === 'merge' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <GitMerge className="w-3.5 h-3.5" /> Объединить с другой
              </button>
            </div>

            {mode === 'extract' ? (
              <div className="space-y-3">
                <div className="text-[11px] text-zinc-400">
                  Источник: <span className="text-zinc-200 font-mono">{activeTab.path}</span>
                </div>
                <input
                  value={extractTitle}
                  onChange={(e) => setExtractTitle(e.target.value)}
                  placeholder="Название новой заметки..."
                  className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500/60"
                />
                <textarea
                  value={selectedSnippet}
                  onChange={(e) => setSelectedSnippet(e.target.value)}
                  rows={5}
                  placeholder="Выделенный текст из редактора (или введите текст вручную)..."
                  className="w-full rounded-xl bg-black/40 border border-white/10 p-2.5 text-xs font-mono text-zinc-200 outline-none focus:border-violet-500/60"
                />
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={extractAsEmbed}
                    onChange={(e) => setExtractAsEmbed(e.target.checked)}
                    className="accent-violet-500"
                  />
                  Вставить как встраивание (<code className="text-violet-300">![[...]]</code>) вместо ссылки
                </label>
                <button
                  disabled={busy || !extractTitle.trim() || !selectedSnippet.trim()}
                  onClick={() => void handleExtract()}
                  className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                >
                  Создать заметку и заменить выделение
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-[11px] text-zinc-400">
                  Присоединить содержимое <span className="text-zinc-200 font-mono">{activeTab.path}</span> в конец
                  целевой заметки:
                </div>
                <input
                  autoFocus
                  value={mergeQuery}
                  onChange={(e) => setMergeQuery(e.target.value)}
                  placeholder="Поиск целевой заметки..."
                  className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500/60"
                />
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteSource}
                    onChange={(e) => setDeleteSource(e.target.checked)}
                    className="accent-violet-500"
                  />
                  Переместить исходную заметку в .trash и переписать викиссылки
                </label>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {mergeTargets.length === 0 ? (
                    <div className="text-center text-xs text-zinc-500 py-6">Подходящие заметки не найдены</div>
                  ) : (
                    mergeTargets.map((n) => (
                      <button
                        key={n.path}
                        disabled={busy}
                        onClick={() => void handleMerge(n.path)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-zinc-200 hover:bg-violet-600 hover:text-white cursor-pointer transition"
                      >
                        <span className="font-medium truncate">{n.title}</span>
                        <span className="text-[11px] opacity-65 truncate max-w-[45%]">{n.path}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
