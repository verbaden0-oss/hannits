import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GitFork, Hash, Link as LinkIcon, ListTree, Network, Pencil, Plus, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { VaultPropertySummary } from '../types';

interface RightSidebarProps {
  embedded?: boolean;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({ embedded = false }) => {
  const rightSidebarOpen = useAppStore((s) => s.rightSidebarOpen);
  const rightTab = useAppStore((s) => s.rightTab);
  const corePlugins = useAppStore((s) => s.config?.corePlugins) || {};
  const setRightSidebar = useAppStore((s) => s.setRightSidebar);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const index = useAppStore((s) => s.index);
  const backlinksCache = useAppStore((s) => s.backlinksCache);
  const openFile = useAppStore((s) => s.openFile);
  const openOrCreateByWikilink = useAppStore((s) => s.openOrCreateByWikilink);
  const linkUnlinkedMention = useAppStore((s) => s.linkUnlinkedMention);
  const runSearch = useAppStore((s) => s.runSearch);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const toast = useAppStore((s) => s.toast);

  const [vaultProps, setVaultProps] = useState<VaultPropertySummary[]>([]);
  const [propFilter, setPropFilter] = useState('');
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    if ((!embedded && !rightSidebarOpen) || rightTab !== 'properties') return;
    let cancelled = false;
    void api
      .listVaultProperties(activeVaultId)
      .then((res) => {
        if (!cancelled) setVaultProps(res.properties);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [embedded, rightSidebarOpen, rightTab, activeVaultId, index]);

  const localGraphRef = useRef<HTMLCanvasElement>(null);

  const activePane = panes.find((p) => p.id === activePaneId);
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId);
  const activeNote = useMemo(
    () => index?.notes.find((n) => n.path === activeTab?.path),
    [index, activeTab?.path]
  );
  const backlinks = activeTab ? backlinksCache[activeTab.path] : undefined;

  // Draw mini local graph
  useEffect(() => {
    if ((!embedded && !rightSidebarOpen) || rightTab !== 'local-graph' || !localGraphRef.current || !index || !activeTab) {
      return;
    }
    const canvas = localGraphRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const centerId = activeTab.path;
    const relEdges = index.edges.filter((e) => e.source === centerId || e.target === centerId);
    const neighborIds = new Set<string>([centerId]);
    for (const e of relEdges) {
      neighborIds.add(e.source);
      neighborIds.add(e.target);
    }
    const nodes = index.nodes
      .filter((n) => neighborIds.has(n.id))
      .map((n, i, arr) => {
        if (n.id === centerId) return { ...n, x: 140, y: 140 };
        const angle = (i / Math.max(1, arr.length - 1)) * Math.PI * 2;
        return { ...n, x: 140 + Math.cos(angle) * 90, y: 140 + Math.sin(angle) * 90 };
      });

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Edges
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.35)';
    ctx.lineWidth = 1.2;
    for (const e of relEdges) {
      const s = nodes.find((n) => n.id === e.source);
      const t = nodes.find((n) => n.id === e.target);
      if (!s || !t) continue;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }

    // Nodes
    for (const n of nodes) {
      const isCenter = n.id === centerId;
      ctx.beginPath();
      ctx.arc(n.x, n.y, isCenter ? 8 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isCenter
        ? '#a855f7'
        : n.kind === 'tag'
        ? '#10b981'
        : n.kind === 'unresolved'
        ? '#71717a'
        : '#60a5fa';
      ctx.fill();
      ctx.font = '10px Inter, sans-serif';
      ctx.fillStyle = '#d4d4d8';
      ctx.textAlign = 'center';
      ctx.fillText(n.label.slice(0, 18), n.x, n.y + 16);
    }
  }, [embedded, rightSidebarOpen, rightTab, index, activeTab]);

  if (!embedded && !rightSidebarOpen) return null;

  const targetTitle = activeTab?.title || '';
  const rightTabs = [
    { id: 'backlinks' as const, icon: LinkIcon, title: 'Обратные ссылки', plugin: 'backlinks' },
    { id: 'outgoing' as const, icon: GitFork, title: 'Исходящие ссылки', plugin: 'outgoingLinks' },
    { id: 'outline' as const, icon: ListTree, title: 'Структура (Outline)', plugin: 'outline' },
    { id: 'tags' as const, icon: Hash, title: 'Теги хранилища', plugin: 'tags' },
    { id: 'properties' as const, icon: SlidersHorizontal, title: 'Свойства хранилища', plugin: 'propertiesView' },
    { id: 'local-graph' as const, icon: Network, title: 'Локальный граф', plugin: 'graph' },
  ].filter((item) => corePlugins[item.plugin] !== false);

  useEffect(() => {
    if (rightTabs.length > 0 && !rightTabs.some((t) => t.id === rightTab)) {
      setRightSidebar(rightSidebarOpen, rightTabs[0].id);
    }
  }, [rightTab, rightSidebarOpen, rightTabs, setRightSidebar]);

  return (
    <aside
      className={
        embedded
          ? 'w-full h-full bg-[var(--bg-secondary)] flex flex-col'
          : 'no-print w-72 shrink-0 border-l border-white/10 bg-[var(--bg-secondary)] flex flex-col h-full z-20 max-lg:fixed max-lg:right-0 max-lg:top-0 max-lg:bottom-0 max-lg:shadow-2xl'
      }
    >
      <div className="flex items-center justify-between px-2 py-2 border-b border-white/10">
        <div className="flex items-center gap-1">
          {rightTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                title={item.title}
                onClick={() => setRightSidebar(true, item.id)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  rightTab === item.id
                    ? 'bg-white/10 text-violet-300'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
        <button
          onClick={() => setRightSidebar(false)}
          className="lg:hidden p-1 rounded hover:bg-white/10 text-zinc-400"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-xs space-y-4">
        {rightTab === 'backlinks' && (
          <>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Связанные упоминания ({backlinks?.linked.length || 0})
              </div>
              {(!backlinks || backlinks.linked.length === 0) && (
                <div className="text-zinc-500">Нет входящих ссылок на эту заметку.</div>
              )}
              <div className="space-y-2">
                {backlinks?.linked.map((m, idx) => (
                  <button
                    key={idx}
                    onClick={() => void openFile(m.sourcePath, { line: m.line })}
                    className="w-full text-left rounded-xl border border-white/10 bg-black/20 hover:bg-white/5 p-2.5 space-y-1 cursor-pointer transition"
                  >
                    <div className="font-semibold text-violet-300">{m.sourceTitle}</div>
                    <div className="text-zinc-400 line-clamp-2">{m.snippet}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Непривязанные упоминания ({backlinks?.unlinked.length || 0})
              </div>
              {(!backlinks || backlinks.unlinked.length === 0) && (
                <div className="text-zinc-500">Непривязанных упоминаний не найдено.</div>
              )}
              <div className="space-y-2">
                {backlinks?.unlinked.map((m, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-black/20 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => void openFile(m.sourcePath, { line: m.line })}
                        className="font-semibold text-zinc-200 hover:underline cursor-pointer"
                      >
                        {m.sourceTitle}
                      </button>
                      <button
                        onClick={() => void linkUnlinkedMention(m.sourcePath, targetTitle, m.line)}
                        className="px-2 py-0.5 rounded bg-violet-600/80 hover:bg-violet-500 text-white text-[11px] cursor-pointer"
                      >
                        Связать
                      </button>
                    </div>
                    <div className="text-zinc-400 line-clamp-2">{m.snippet}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {rightTab === 'outgoing' && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Исходящие ссылки ({backlinks?.outgoing.length || 0})
            </div>
            {(!backlinks || backlinks.outgoing.length === 0) && (
              <div className="text-zinc-500">В текущей заметке нет исходящих ссылок.</div>
            )}
            <div className="space-y-1.5">
              {backlinks?.outgoing.map((o, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5"
                >
                  <button
                    onClick={() => void openOrCreateByWikilink(o.target)}
                    className={`truncate text-left cursor-pointer hover:underline ${
                      o.resolvedPath ? 'text-violet-300' : 'text-zinc-400'
                    }`}
                  >
                    {o.target}
                  </button>
                  {!o.resolvedPath && (
                    <button
                      onClick={() => void openOrCreateByWikilink(o.target)}
                      title="Создать заметку"
                      className="text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 text-[11px] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Создать
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {rightTab === 'outline' && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Структура заголовков
            </div>
            {(!activeNote || activeNote.headings.length === 0) && (
              <div className="text-zinc-500">В заметке нет заголовков.</div>
            )}
            <div className="space-y-1">
              {activeNote?.headings.map((h, i) => (
                <button
                  key={i}
                  onClick={() => void openFile(activeNote.path, { line: h.line })}
                  style={{ paddingLeft: `${(h.level - 1) * 12 + 6}px` }}
                  className="w-full text-left py-1 pr-2 rounded-lg hover:bg-white/5 text-zinc-300 hover:text-white truncate cursor-pointer"
                >
                  {h.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {rightTab === 'tags' && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Все теги ({index?.tags.length || 0})
            </div>
            <div className="space-y-1">
              {index?.tags.map((t) => (
                <button
                  key={t.tag}
                  onClick={() => {
                    setLeftSidebar(true, 'search');
                    void runSearch(`tag:#${t.tag}`);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-zinc-300 cursor-pointer"
                >
                  <span className="text-violet-300 truncate">#{t.tag}</span>
                  <span className="text-[11px] text-zinc-500 bg-white/5 px-1.5 rounded-full">
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {rightTab === 'properties' && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Все свойства ({vaultProps.length})
            </div>
            <input
              value={propFilter}
              onChange={(e) => setPropFilter(e.target.value)}
              placeholder="Фильтр свойств..."
              className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-xs text-zinc-100 outline-none focus:border-violet-500/60"
            />
            {vaultProps.length === 0 ? (
              <div className="text-zinc-500">В заметках нет YAML-свойств.</div>
            ) : (
              <div className="space-y-1">
                {vaultProps
                  .filter((p) => p.key.toLowerCase().includes(propFilter.trim().toLowerCase()))
                  .map((p) => (
                    <div
                      key={p.key}
                      className="group rounded-lg border border-white/5 bg-black/20 hover:bg-white/5 px-2.5 py-1.5 space-y-1"
                    >
                      {renamingKey === p.key ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const next = renameDraft.trim();
                            if (!next || next === p.key) {
                              setRenamingKey(null);
                              return;
                            }
                            try {
                              const res = await api.renameVaultProperty(activeVaultId, p.key, next);
                              setRenamingKey(null);
                              await refreshVaultData();
                              toast(`Свойство переименовано в ${res.updatedFiles.length} заметках`, 'success');
                            } catch (err) {
                              toast((err as Error).message, 'error');
                            }
                          }}
                          className="flex gap-1"
                        >
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => e.key === 'Escape' && setRenamingKey(null)}
                            className="flex-1 min-w-0 rounded bg-black/60 border border-violet-500 px-1.5 py-0.5 text-xs text-white outline-none"
                          />
                          <button
                            type="submit"
                            className="px-2 py-0.5 rounded bg-violet-600 text-white text-[11px] cursor-pointer"
                          >
                            OK
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            onClick={() => {
                              setLeftSidebar(true, 'search');
                              void runSearch(`[${p.key}:]`);
                            }}
                            className="text-left text-violet-300 hover:underline font-medium truncate cursor-pointer flex-1"
                          >
                            {p.key}
                          </button>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-zinc-400 font-mono">
                            {p.type}
                          </span>
                          <span className="text-[11px] text-zinc-500 tabular-nums">{p.count}</span>
                          <button
                            title="Переименовать ключ во всём хранилище"
                            onClick={() => {
                              setRenamingKey(p.key);
                              setRenameDraft(p.key);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {rightTab === 'local-graph' && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Локальные связи
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-2 flex items-center justify-center">
              <canvas ref={localGraphRef} width={280} height={280} className="w-full h-auto" />
            </div>
            <div className="text-[11px] text-zinc-500">
              Отображаются прямые связи и теги активной заметки.
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
