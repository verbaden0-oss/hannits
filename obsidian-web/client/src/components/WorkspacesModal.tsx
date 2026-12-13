import React, { useEffect, useState } from 'react';
import { FolderOpen, Layers, Save, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { SavedWorkspace, WorkspacesDocument } from '../types';

export const WorkspacesModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const leftSidebarOpen = useAppStore((s) => s.leftSidebarOpen);
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen);
  const applyWorkspaceLayout = useAppStore((s) => s.applyWorkspaceLayout);
  const toast = useAppStore((s) => s.toast);

  const [doc, setDoc] = useState<WorkspacesDocument>({ workspaces: {} });
  const [nameInput, setNameInput] = useState('');

  useEffect(() => {
    if (modal !== 'workspaces') return;
    let cancelled = false;
    void api.getWorkspaces(activeVaultId).then((res) => {
      if (!cancelled) setDoc(res);
    });
    return () => {
      cancelled = true;
    };
  }, [modal, activeVaultId]);

  if (modal !== 'workspaces') return null;

  const list = Object.values(doc.workspaces || {}).sort((a, b) => b.updatedAt - a.updatedAt);

  const handleSave = async () => {
    const cleanName = nameInput.trim();
    if (!cleanName) return;
    const entry: SavedWorkspace = {
      name: cleanName,
      updatedAt: Date.now(),
      data: {
        panes,
        activePaneId,
        leftSidebarOpen,
        rightSidebarOpen,
      },
    };
    const next: WorkspacesDocument = {
      active: cleanName,
      workspaces: { ...doc.workspaces, [cleanName]: entry },
    };
    try {
      const saved = await api.saveWorkspaces(activeVaultId, next);
      setDoc(saved);
      setNameInput('');
      toast(`Рабочее пространство сохранено: ${cleanName}`, 'success');
    } catch (err) {
      toast(`Ошибка сохранения: ${(err as Error).message}`, 'error');
    }
  };

  const handleLoad = async (ws: SavedWorkspace) => {
    try {
      await applyWorkspaceLayout(ws.data);
      const next: WorkspacesDocument = { ...doc, active: ws.name };
      await api.saveWorkspaces(activeVaultId, next);
      setDoc(next);
      toast(`Загружено пространство: ${ws.name}`, 'success');
      setModal(null);
    } catch (err) {
      toast(`Ошибка загрузки: ${(err as Error).message}`, 'error');
    }
  };

  const handleDelete = async (name: string) => {
    const rest = { ...doc.workspaces };
    delete rest[name];
    const next: WorkspacesDocument = {
      active: doc.active === name ? undefined : doc.active,
      workspaces: rest,
    };
    try {
      const saved = await api.saveWorkspaces(activeVaultId, next);
      setDoc(saved);
      toast(`Удалено пространство: ${name}`, 'info');
    } catch (err) {
      toast(`Ошибка удаления: ${(err as Error).message}`, 'error');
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
            <Layers className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold text-white">Рабочие пространства (Workspaces)</h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="flex gap-2">
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSave();
              }}
              placeholder="Название текущей раскладки (напр. Учёба, Код)..."
              className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500/60"
            />
            <button
              onClick={() => void handleSave()}
              disabled={!nameInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Сохранить
            </button>
          </div>

          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {list.length === 0 ? (
              <div className="text-center text-xs text-zinc-500 py-8">
                Нет сохранённых рабочих пространств. Сохраните текущие открытые вкладки и панели выше.
              </div>
            ) : (
              list.map((ws) => {
                const tabCount = ws.data.panes.reduce((sum, p) => sum + p.tabs.length, 0);
                return (
                  <div
                    key={ws.name}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-white/10 bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
                        <span className="truncate">{ws.name}</span>
                        {doc.active === ws.name && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300">
                            активно
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {ws.data.panes.length} пан. · {tabCount} вкл. · {new Date(ws.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => void handleLoad(ws)}
                        className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" /> Загрузить
                      </button>
                      <button
                        onClick={() => void handleDelete(ws.name)}
                        title="Удалить"
                        className="p-1.5 rounded-lg hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
