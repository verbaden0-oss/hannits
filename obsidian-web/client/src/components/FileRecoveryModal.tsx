import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, History, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { RecoverySnapshot, TrackedRecoveryFile, TrashItemInfo } from '../types';

export const FileRecoveryModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const updateFileCache = useAppStore((s) => s.updateFileCache);
  const fileCache = useAppStore((s) => s.fileCache);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const openFile = useAppStore((s) => s.openFile);
  const toast = useAppStore((s) => s.toast);

  const [tab, setTab] = useState<'snapshots' | 'trash'>('snapshots');
  const [files, setFiles] = useState<TrackedRecoveryFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>([]);
  const [selectedSnap, setSelectedSnap] = useState<RecoverySnapshot | null>(null);
  const [trashItems, setTrashItems] = useState<TrashItemInfo[]>([]);
  const [filter, setFilter] = useState('');
  const [diffMode, setDiffMode] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [mobileStep, setMobileStep] = useState<'files' | 'versions' | 'preview'>('files');

  const loadAll = async () => {
    try {
      const [recRes, trRes] = await Promise.all([
        api.listRecoveryFiles(activeVaultId),
        api.listTrash(activeVaultId),
      ]);
      setFiles(recRes.files);
      setTrashItems(trRes.items);
      const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
      const activeTabPath = activePane?.tabs.find((t) => t.id === activePane.activeTabId)?.path;
      if (activeTabPath && recRes.files.some((f) => f.path === activeTabPath)) {
        setSelectedPath(activeTabPath);
      } else if (recRes.files.length > 0 && !selectedPath) {
        setSelectedPath(recRes.files[0].path);
      }
    } catch (err) {
      toast(`Ошибка загрузки File Recovery: ${(err as Error).message}`, 'error');
    }
  };

  useEffect(() => {
    if (modal !== 'file-recovery') return;
    setMobileStep('files');
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, activeVaultId]);

  useEffect(() => {
    if (modal !== 'file-recovery' || !selectedPath) {
      setSnapshots([]);
      setSelectedSnap(null);
      return;
    }
    let cancelled = false;
    void api.getRecoverySnapshots(activeVaultId, selectedPath).then((res) => {
      if (!cancelled) {
        setSnapshots(res.snapshots);
        setSelectedSnap(res.snapshots[0] || null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [modal, activeVaultId, selectedPath]);

  if (modal !== 'file-recovery') return null;

  const filteredFiles = files.filter((f) =>
    f.path.toLowerCase().includes(filter.trim().toLowerCase())
  );

  const handleRestoreSnapshot = async (snap: RecoverySnapshot) => {
    try {
      const res = await api.restoreRecoverySnapshot(activeVaultId, selectedPath, snap.id);
      updateFileCache(res.path, res.content, res.mtime);
      await refreshVaultData();
      await openFile(res.path);
      toast(`Восстановлен снапшот: ${res.path}`, 'success');
      setModal(null);
    } catch (err) {
      toast(`Ошибка восстановления: ${(err as Error).message}`, 'error');
    }
  };

  const handleRestoreTrash = async (name: string) => {
    try {
      const res = await api.restoreFromTrash(activeVaultId, name);
      await refreshVaultData();
      await loadAll();
      toast(`Восстановлено из корзины: ${res.restoredPath}`, 'success');
    } catch (err) {
      toast(`Ошибка восстановления из корзины: ${(err as Error).message}`, 'error');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const res = await api.emptyTrash(activeVaultId);
      setTrashItems([]);
      toast(`Корзина очищена (${res.removed} шт.)`, 'info');
    } catch (err) {
      toast(`Ошибка очистки корзины: ${(err as Error).message}`, 'error');
    }
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4 max-md:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[78vh] rounded-2xl border border-white/15 bg-[#16171f] shadow-2xl flex flex-col overflow-hidden anim-slide-right-in max-md:w-full max-md:h-[100dvh] max-md:max-w-none max-md:rounded-none max-md:border-0 safe-top safe-bottom"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <History className="w-4 h-4 text-violet-400 shrink-0" />
            <h2 className="text-sm font-bold text-white">Восстановление файлов и Корзина</h2>
            <div className="flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-xs">
              <button
                onClick={() => setTab('snapshots')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  tab === 'snapshots' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Снапшоты ({files.length})
              </button>
              <button
                onClick={() => setTab('trash')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  tab === 'trash' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Корзина .trash ({trashItems.length})
              </button>
            </div>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'snapshots' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 md:divide-x divide-white/10">
            {/* Left: tracked files */}
            <div className={`md:col-span-4 flex flex-col min-h-0 ${mobileStep !== 'files' ? 'max-md:hidden' : ''}`}>
              <div className="p-2.5 border-b border-white/10">
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Поиск файла..."
                  className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500/60"
                />
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {filteredFiles.length === 0 ? (
                  <div className="text-xs text-zinc-500 text-center py-8">
                    Снапшоты появятся автоматически при редактировании заметок.
                  </div>
                ) : (
                  filteredFiles.map((f) => (
                    <button
                      key={f.path}
                      onClick={() => {
                        setSelectedPath(f.path);
                        setMobileStep('versions');
                      }}
                      className={`w-full text-left px-2.5 py-2.5 rounded-lg text-xs cursor-pointer transition ${
                        selectedPath === f.path
                          ? 'bg-violet-600/25 text-violet-200 border border-violet-500/40'
                          : 'text-zinc-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="font-medium truncate">{f.path}</div>
                      <div className="text-[10px] text-zinc-500 flex justify-between mt-0.5">
                        <span>{f.count} версий</span>
                        <span>{new Date(f.latestTs).toLocaleString()}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Middle: snapshots list */}
            <div className={`md:col-span-3 flex flex-col min-h-0 overflow-y-auto p-2 space-y-1 ${mobileStep !== 'versions' ? 'max-md:hidden' : ''}`}>
              <button
                type="button"
                onClick={() => setMobileStep('files')}
                className="hidden max-md:flex items-center gap-1.5 px-2.5 py-2 mb-1 rounded-xl bg-white/5 text-xs text-zinc-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> К списку файлов
              </button>
              <div className="text-[11px] uppercase tracking-wider text-zinc-500 px-1.5 py-1">Версии</div>
              {snapshots.map((snap) => (
                <button
                  key={snap.id}
                  onClick={() => {
                    setSelectedSnap(snap);
                    setMobileStep('preview');
                  }}
                  className={`w-full text-left px-2.5 py-2.5 rounded-lg text-xs cursor-pointer transition ${
                    selectedSnap?.id === snap.id
                      ? 'bg-violet-600 text-white'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  <div className="font-medium">{new Date(snap.ts).toLocaleString()}</div>
                  <div className="text-[10px] opacity-70">{snap.size} байт</div>
                </button>
              ))}
            </div>

            {/* Right: preview & restore */}
            <div className={`md:col-span-5 flex flex-col min-h-0 ${mobileStep !== 'preview' ? 'max-md:hidden' : ''}`}>
              <button
                type="button"
                onClick={() => setMobileStep('versions')}
                className="hidden max-md:flex items-center gap-1.5 px-3 py-2 border-b border-white/10 bg-black/20 text-xs text-zinc-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> К версиям
              </button>
              {selectedSnap ? (
                <>
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-black/25">
                    <span className="text-[11px] text-zinc-400 font-mono truncate">
                      {new Date(selectedSnap.ts).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setDiffMode(!diffMode)}
                        className={`px-2 py-1 rounded-lg text-xs cursor-pointer ${
                          diffMode
                            ? 'bg-violet-600/30 border border-violet-500/50 text-violet-200'
                            : 'bg-white/10 hover:bg-white/15 text-zinc-200'
                        }`}
                      >
                        Diff
                      </button>
                      <button
                        onClick={() => {
                          void navigator.clipboard?.writeText(selectedSnap.content);
                          toast('Снапшот скопирован в буфер', 'success');
                        }}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Копировать
                      </button>
                      <button
                        onClick={() => void handleRestoreSnapshot(selectedSnap)}
                        className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Восстановить
                      </button>
                    </div>
                  </div>
                  {diffMode ? (
                    <div className="flex-1 overflow-auto p-3 text-xs font-mono space-y-0.5">
                      {(() => {
                        const snapLines = selectedSnap.content.split(/\r?\n/);
                        const curLines = (fileCache[selectedPath]?.content || '').split(/\r?\n/);
                        const snapSet = new Set(snapLines);
                        const curSet = new Set(curLines);
                        const rows: Array<{ kind: 'same' | 'add' | 'del'; text: string }> = [];
                        for (const line of snapLines) {
                          rows.push({ kind: curSet.has(line) ? 'same' : 'add', text: line });
                        }
                        for (const line of curLines) {
                          if (!snapSet.has(line)) {
                            rows.push({ kind: 'del', text: line });
                          }
                        }
                        return rows.map((r, i) => (
                          <div
                            key={i}
                            className={`px-1.5 py-0.5 rounded whitespace-pre-wrap ${
                              r.kind === 'add'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : r.kind === 'del'
                                ? 'bg-red-500/15 text-red-300 line-through opacity-75'
                                : 'text-zinc-400'
                            }`}
                          >
                            {r.kind === 'add' ? '+ ' : r.kind === 'del' ? '- ' : '  '}
                            {r.text || ' '}
                          </div>
                        ));
                      })()}
                    </div>
                  ) : (
                    <pre className="flex-1 overflow-auto p-3 text-xs font-mono text-zinc-200 whitespace-pre-wrap">
                      {selectedSnap.content}
                    </pre>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
                  Выберите файл и версию для предпросмотра
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">
                Удалённые файлы хранятся в папке <code className="text-violet-300">.trash/</code> хранилища.
              </span>
              {trashItems.length > 0 && (
                confirmEmptyTrash ? (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-red-300">Удалить навсегда?</span>
                    <button
                      onClick={() => {
                        setConfirmEmptyTrash(false);
                        void handleEmptyTrash();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white cursor-pointer"
                    >
                      Да, очистить
                    </button>
                    <button
                      onClick={() => setConfirmEmptyTrash(false)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-300 cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="px-3 py-1.5 rounded-xl bg-red-600/80 hover:bg-red-600 text-white text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Очистить корзину
                  </button>
                )
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {trashItems.length === 0 ? (
                <div className="text-center text-xs text-zinc-500 py-14">Корзина пуста</div>
              ) : (
                trashItems.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-white/10 bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-100 truncate">{item.name}</div>
                      <div className="text-[11px] text-zinc-500">
                        {item.type === 'folder' ? 'Папка' : `${item.size} байт`} · {new Date(item.mtime).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => void handleRestoreTrash(item.name)}
                      className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Восстановить
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
