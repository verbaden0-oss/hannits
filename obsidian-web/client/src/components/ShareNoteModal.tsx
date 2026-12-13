import React, { useEffect, useState } from 'react';
import { Copy, Globe, Lock, Share2, Trash2, X } from 'lucide-react';
import { api, appUrl } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { PublicShareInfo } from '../types';

export const ShareNoteModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const isMirror = useAppStore((s) => s.vaults.some((v) => v.id === s.activeVaultId && v.mirror === true));
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const toast = useAppStore((s) => s.toast);

  const [shares, setShares] = useState<PublicShareInfo[]>([]);
  const [password, setPassword] = useState('');
  const [ttlHours, setTtlHours] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const activePane = panes.find((p) => p.id === activePaneId) ?? panes[0];
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId) || null;
  const notePath = activeTab?.kind === 'note' ? activeTab.path : '';

  const loadShares = async () => {
    if (!notePath) return;
    try {
      const res = await api.listShares(activeVaultId, notePath);
      setShares(res.shares);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (modal !== 'share-note' || !notePath) return;
    void loadShares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, activeVaultId, notePath]);

  if (modal !== 'share-note') return null;

  const shareUrl = (token: string) => `${window.location.origin}${appUrl(`/s/${token}`)}`;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notePath || busy || isMirror) return;
    setBusy(true);
    try {
      const res = await api.createShare(activeVaultId, notePath, {
        password: password.trim() || undefined,
        ttlHours: ttlHours > 0 ? ttlHours : undefined,
      });
      setShares((prev) => [...prev, res.share]);
      setPassword('');
      const url = shareUrl(res.share.token);
      void navigator.clipboard?.writeText(url);
      toast('Публичная ссылка создана и скопирована!', 'success');
    } catch (err) {
      toast(`Ошибка создания ссылки: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (token: string) => {
    try {
      await api.revokeShare(activeVaultId, token);
      setShares((prev) => prev.filter((s) => s.token !== token));
      toast('Публичная ссылка отозвана', 'info');
    } catch (err) {
      toast(`Ошибка: ${(err as Error).message}`, 'error');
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
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-violet-400 shrink-0" />
            <h2 className="text-sm font-bold text-white truncate">
              Поделиться заметкой: {activeTab?.title || '—'}
            </h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {!notePath ? (
            <div className="text-zinc-400 py-4 text-center">
              Откройте Markdown-заметку, чтобы создать публичную read-only ссылку.
            </div>
          ) : (
            <>
              <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-white/10 bg-black/25 p-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Пароль (необязательно)</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Без пароля..."
                      className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Срок действия</label>
                    <select
                      value={ttlHours}
                      onChange={(e) => setTtlHours(Number(e.target.value))}
                      className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-zinc-100 outline-none"
                    >
                      <option value={0}>Бессрочно</option>
                      <option value={24}>24 часа</option>
                      <option value={168}>7 дней</option>
                      <option value={720}>30 дней</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || isMirror}
                  className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" /> Создать публичную ссылку
                </button>
                {isMirror && (
                  <p className="text-[11px] text-zinc-400">Vault-зеркало: публикация отключена</p>
                )}
              </form>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Активные ссылки ({shares.length})
                </div>
                {shares.length === 0 ? (
                  <div className="text-zinc-500 py-3 text-center">Для этой заметки пока нет публичных ссылок.</div>
                ) : (
                  shares.map((s) => {
                    const url = shareUrl(s.token);
                    return (
                      <div
                        key={s.token}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-zinc-200 font-mono text-[11px] truncate">
                            {s.hasPassword && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                            <span className="truncate">{url}</span>
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            Создано: {new Date(s.createdAt).toLocaleString()}
                            {s.expiresAt ? ` • до ${new Date(s.expiresAt).toLocaleString()}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(url);
                            toast('Ссылка скопирована', 'success');
                          }}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 cursor-pointer"
                          title="Копировать ссылку"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.token)}
                          className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-400 cursor-pointer"
                          title="Отозвать ссылку"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
