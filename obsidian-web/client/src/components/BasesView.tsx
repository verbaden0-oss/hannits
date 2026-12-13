import React, { useEffect, useMemo, useState } from 'react';
import yaml from 'js-yaml';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Database,
  Filter,
  LayoutGrid,
  Plus,
  RefreshCw,
  Sigma,
  SlidersHorizontal,
  Table as TableIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import type { EvaluatedBaseResult, EvaluatedBaseRow } from '../types';

interface BasesViewProps {
  filePath: string;
  content: string;
  onChange: (next: string) => void;
}

function formatCellValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'boolean') return v ? 'Да' : 'Нет';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function getColumnLabel(col: string, docProps?: Record<string, { displayName?: string }>): string {
  if (docProps?.[col]?.displayName) return docProps[col].displayName!;
  if (col === 'file.name' || col === 'title') return 'Название';
  if (col === 'file.path') return 'Путь';
  if (col === 'file.folder') return 'Папка';
  if (col === 'file.mtime') return 'Изменено';
  if (col === 'file.words') return 'Слова';
  if (col === 'file.size') return 'Размер';
  if (col === 'file.tags' || col === 'tags') return 'Теги';
  if (col.startsWith('formula.')) return `ƒ ${col.slice(8)}`;
  if (col.startsWith('note.')) return col.slice(5);
  return col;
}

function isEditablePropColumn(col: string): string | null {
  if (col.startsWith('file.') || col.startsWith('formula.') || col === 'title' || col === 'tags') {
    return null;
  }
  return col.startsWith('note.') ? col.slice(5) : col;
}

export const BasesView: React.FC<BasesViewProps> = ({ content, onChange }) => {
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const index = useAppStore((s) => s.index);
  const openFile = useAppStore((s) => s.openFile);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const updateFileCache = useAppStore((s) => s.updateFileCache);
  const toast = useAppStore((s) => s.toast);

  const [evaluated, setEvaluated] = useState<EvaluatedBaseResult | null>(null);
  const [selectedViewName, setSelectedViewName] = useState<string | undefined>(undefined);
  const [yamlEditorOpen, setYamlEditorOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [newFilterExpr, setNewFilterExpr] = useState('');
  const [newColName, setNewColName] = useState('');
  const [newFormulaName, setNewFormulaName] = useState('');
  const [newFormulaExpr, setNewFormulaExpr] = useState('');
  const [draftYaml, setDraftYaml] = useState(content);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mutateBaseYaml = (mutator: (obj: Record<string, unknown>) => void) => {
    try {
      let parsed: Record<string, unknown>;
      const trimmed = content.trim();
      if (trimmed.startsWith('{')) {
        // Convert legacy JSON cleanly into official YAML schema on visual edit
        parsed = {
          name: doc?.name || 'База',
          filters: doc?.filters || { and: ['file.ext == "md"'] },
          formulas: doc?.formulas || {},
          views: doc?.views || [{ type: 'table', name: 'Таблица', order: columns }],
        };
      } else {
        const loaded = yaml.load(content);
        parsed = loaded && typeof loaded === 'object' ? (loaded as Record<string, unknown>) : {};
      }
      if (!Array.isArray(parsed.views) || parsed.views.length === 0) {
        parsed.views = [{ type: 'table', name: activeView?.name || 'Таблица', order: columns }];
      }
      mutator(parsed);
      const nextYaml = yaml.dump(parsed, { lineWidth: 120, noRefs: true });
      setDraftYaml(nextYaml);
      onChange(nextYaml);
    } catch (err) {
      toast(`Не удалось обновить схему базы: ${(err as Error).message}`, 'error');
    }
  };

  const handleSortByColumn = (col: string) => {
    mutateBaseYaml((parsed) => {
      const views = parsed.views as Array<Record<string, unknown>>;
      const v = views.find((x) => x.name === activeView?.name) || views[0];
      const curSort = Array.isArray(v.sort) ? (v.sort as Array<{ property: string; direction?: string }>) : [];
      const curFirst = curSort[0];
      const nextDir = curFirst?.property === col && String(curFirst.direction).toUpperCase() === 'ASC' ? 'DESC' : 'ASC';
      v.sort = [{ property: col, direction: nextDir }];
    });
  };

  const handleSetGroupBy = (prop: string) => {
    mutateBaseYaml((parsed) => {
      const views = parsed.views as Array<Record<string, unknown>>;
      const v = views.find((x) => x.name === activeView?.name) || views[0];
      if (!prop) delete v.groupBy;
      else v.groupBy = { property: prop, direction: 'ASC' };
    });
  };

  const handleAddFilter = () => {
    const expr = newFilterExpr.trim();
    if (!expr) return;
    mutateBaseYaml((parsed) => {
      const cur = parsed.filters as Record<string, unknown> | undefined;
      if (cur && Array.isArray(cur.and)) {
        cur.and = [...cur.and, expr];
      } else if (cur) {
        parsed.filters = { and: [cur, expr] };
      } else {
        parsed.filters = { and: [expr] };
      }
    });
    setNewFilterExpr('');
  };

  const handleRemoveFilter = (idx: number) => {
    mutateBaseYaml((parsed) => {
      const cur = parsed.filters as Record<string, unknown> | undefined;
      if (cur && Array.isArray(cur.and)) {
        cur.and = cur.and.filter((_, i) => i !== idx);
      }
    });
  };

  const handleRemoveColumn = (col: string) => {
    mutateBaseYaml((parsed) => {
      const views = parsed.views as Array<Record<string, unknown>>;
      const v = views.find((x) => x.name === activeView?.name) || views[0];
      const curOrder = Array.isArray(v.order) ? (v.order as string[]) : [...columns];
      v.order = curOrder.filter((c) => c !== col);
    });
  };

  const handleAddColumn = () => {
    const col = newColName.trim();
    if (!col) return;
    mutateBaseYaml((parsed) => {
      const views = parsed.views as Array<Record<string, unknown>>;
      const v = views.find((x) => x.name === activeView?.name) || views[0];
      const curOrder = Array.isArray(v.order) ? (v.order as string[]) : [...columns];
      if (!curOrder.includes(col)) v.order = [...curOrder, col];
    });
    setNewColName('');
  };

  const handleAddFormula = () => {
    const fname = newFormulaName.trim().replace(/[^a-zA-Z0-9_]/g, '_');
    const expr = newFormulaExpr.trim();
    if (!fname || !expr) return;
    mutateBaseYaml((parsed) => {
      const fMap = (parsed.formulas && typeof parsed.formulas === 'object'
        ? parsed.formulas
        : {}) as Record<string, string>;
      fMap[fname] = expr;
      parsed.formulas = fMap;
      const views = parsed.views as Array<Record<string, unknown>>;
      const v = views.find((x) => x.name === activeView?.name) || views[0];
      const curOrder = Array.isArray(v.order) ? (v.order as string[]) : [...columns];
      const colKey = `formula.${fname}`;
      if (!curOrder.includes(colKey)) v.order = [...curOrder, colKey];
    });
    setNewFormulaName('');
    setNewFormulaExpr('');
  };

  useEffect(() => {
    setDraftYaml(content);
  }, [content]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setEvalError(null);
    void api
      .evalBase(activeVaultId, content, selectedViewName)
      .then((res) => {
        if (!cancelled) {
          setEvaluated(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setEvalError((err as Error).message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeVaultId, content, selectedViewName, index]);

  const doc = evaluated?.document;
  const activeView = evaluated?.activeView;
  const columns = evaluated?.columns || ['file.name', 'status', 'priority', 'tags'];
  const rows = evaluated?.rows || [];
  const groups = evaluated?.groups || null;
  const summaries = evaluated?.summaries || {};

  const hasSummaries = useMemo(
    () => Object.values(summaries).some((v) => v !== null && v !== undefined && v !== ''),
    [summaries]
  );

  const handlePatchCell = async (notePath: string, propName: string, value: unknown) => {
    try {
      const saved = await api.patchProperty(activeVaultId, notePath, propName, value);
      updateFileCache(notePath, saved.content, saved.mtime);
      await refreshVaultData();
    } catch (err) {
      toast(`Ошибка обновления свойства: ${(err as Error).message}`, 'error');
    }
  };

  const handleCreateEntry = async () => {
    const folder = doc?.newItemFolder || doc?.legacy?.sourceFolder || '';
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const tag = doc?.legacy?.sourceTag ? doc.legacy.sourceTag.replace(/^#/, '') : 'проект';
    await createNewNote(
      folder,
      'Новая запись',
      `---\nstatus: backlog\npriority: 2\ndue: ${today}\ntags: [${tag}]\n---\n\n# Новая запись\n\n`
    );
  };

  const renderCell = (row: EvaluatedBaseRow, col: string) => {
    const { note, formulas } = row;

    if (col === 'file.name' || col === 'title') {
      return (
        <button
          onClick={() => void openFile(note.path)}
          className="text-left font-medium text-violet-300 hover:text-violet-200 hover:underline cursor-pointer"
        >
          {note.title}
        </button>
      );
    }
    if (col === 'file.path') return <span className="text-zinc-400 font-mono text-[11px]">{note.path}</span>;
    if (col === 'file.folder') return <span className="text-zinc-400">{note.folder || '/'}</span>;
    if (col === 'file.ext') return <span className="text-zinc-400 font-mono">{note.ext}</span>;
    if (col === 'file.words') return <span className="text-zinc-300 tabular-nums">{note.wordCount}</span>;
    if (col === 'file.size') return <span className="text-zinc-400 tabular-nums">{note.size} B</span>;
    if (col === 'file.mtime') {
      return (
        <span className="text-zinc-400 tabular-nums text-[11px]">
          {new Date(note.mtime).toLocaleDateString()}
        </span>
      );
    }
    if (col === 'file.links') return <span className="text-zinc-400 tabular-nums">{note.links.length}</span>;
    if (col === 'file.tags' || col === 'tags') {
      return (
        <div className="flex flex-wrap gap-1">
          {note.tags.slice(0, 5).map((t) => (
            <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
              #{t}
            </span>
          ))}
        </div>
      );
    }
    if (col.startsWith('formula.')) {
      const fname = col.slice(8);
      const val = formulas[fname];
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-mono text-[11px]">
          {formatCellValue(val)}
        </span>
      );
    }

    const propName = isEditablePropColumn(col);
    if (!propName) return null;
    const rawVal = note.properties[propName];
    if (typeof rawVal === 'boolean') {
      return (
        <input
          type="checkbox"
          checked={rawVal}
          onChange={(e) => void handlePatchCell(note.path, propName, e.target.checked)}
          className="h-3.5 w-3.5 accent-violet-500 cursor-pointer"
        />
      );
    }
    return (
      <input
        key={`${note.path}-${propName}-${String(rawVal ?? '')}`}
        defaultValue={formatCellValue(rawVal)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        onBlur={(e) => {
          const v = e.target.value.trim();
          const prevStr = formatCellValue(rawVal);
          if (v === prevStr) return;
          let parsed: unknown;
          if (Array.isArray(rawVal)) {
            parsed = v
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean);
          } else {
            parsed = v === '' ? '' : !Number.isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
          }
          void handlePatchCell(note.path, propName, parsed);
        }}
        className="w-full min-w-[70px] bg-transparent hover:bg-white/5 focus:bg-black/40 border border-transparent focus:border-violet-500/50 rounded px-1.5 py-0.5 text-xs text-zinc-200 outline-none"
      />
    );
  };

  const renderTableRows = (list: EvaluatedBaseRow[]) => (
    <>
      {list.map((row) => (
        <tr key={row.note.path} className="border-b border-white/5 hover:bg-white/[0.03]">
          {columns.map((col) => (
            <td key={col} className="px-3 py-2 align-middle">
              {renderCell(row, col)}
            </td>
          ))}
        </tr>
      ))}
    </>
  );

  const renderCards = (list: EvaluatedBaseRow[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {list.map((row) => (
        <div
          key={row.note.path}
          onClick={() => void openFile(row.note.path)}
          className="rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-violet-500/35 p-3.5 cursor-pointer transition space-y-2"
        >
          <div className="text-sm font-semibold text-zinc-100 truncate">{row.note.title}</div>
          <div className="space-y-1">
            {columns
              .filter((c) => c !== 'file.name' && c !== 'title' && c !== 'tags' && c !== 'file.tags')
              .slice(0, 5)
              .map((col) => {
                let display = '';
                if (col.startsWith('formula.')) display = formatCellValue(row.formulas[col.slice(8)]);
                else if (col === 'file.words') display = String(row.note.wordCount);
                else if (col === 'file.folder') display = row.note.folder || '/';
                else {
                  const p = col.startsWith('note.') ? col.slice(5) : col;
                  display = formatCellValue(row.note.properties[p]);
                }
                if (!display) return null;
                return (
                  <div key={col} className="flex items-center justify-between text-[11px] gap-2">
                    <span className="text-zinc-500 truncate">{getColumnLabel(col, doc?.properties)}</span>
                    <span className="text-zinc-200 truncate">{display}</span>
                  </div>
                );
              })}
          </div>
          {row.note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {row.note.tags.slice(0, 4).map((t) => (
                <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[var(--bg-secondary)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-violet-400 shrink-0" />
          <h2 className="text-sm font-bold text-white truncate">{doc?.name || 'База данных'}</h2>
          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 font-mono">
            {doc?.format || 'yaml'}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
            {rows.length} зап.
          </span>
          {doc?.formulas && Object.keys(doc.formulas).length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300">
              <Sigma className="w-3 h-3" /> {Object.keys(doc.formulas).length} форм.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {/* Views switcher */}
          {doc && doc.views.length > 0 && (
            <div className="flex rounded-xl border border-white/10 bg-black/30 p-0.5">
              {doc.views.map((v) => {
                const isActive = activeView?.name === v.name;
                return (
                  <button
                    key={v.name}
                    onClick={() => setSelectedViewName(v.name)}
                    className={`px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition ${
                      isActive ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {v.type === 'cards' ? <LayoutGrid className="w-3.5 h-3.5" /> : <TableIcon className="w-3.5 h-3.5" />}
                    <span>{v.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            onClick={() => setBuilderOpen(!builderOpen)}
            className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${
              builderOpen
                ? 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Конструктор
          </button>

          <button
            onClick={() => setYamlEditorOpen(!yamlEditorOpen)}
            className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${
              yamlEditorOpen
                ? 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" /> YAML / Схема
          </button>

          <button
            onClick={() => void handleCreateEntry()}
            className="px-2.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Запись
          </button>
        </div>
      </div>

      {/* Visual Builder Drawer */}
      {builderOpen && (
        <div className="border-b border-white/10 bg-black/25 px-4 py-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs shrink-0">
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Добавить фильтр
            </label>
            <div className="flex gap-1">
              <input
                value={newFilterExpr}
                onChange={(e) => setNewFilterExpr(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddFilter()}
                placeholder='status == "active"'
                className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-zinc-100 outline-none focus:border-violet-500/60"
              />
              <button
                onClick={handleAddFilter}
                className="px-2 py-1 rounded-lg bg-violet-600 text-white cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500">Группировка (groupBy)</label>
            <select
              value={
                typeof activeView?.groupBy === 'string'
                  ? activeView.groupBy
                  : activeView?.groupBy?.property || ''
              }
              onChange={(e) => handleSetGroupBy(e.target.value)}
              className="w-full rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-zinc-100 outline-none"
            >
              <option value="">Без группировки</option>
              {Array.from(new Set(['status', 'priority', 'file.folder', ...columns])).map((c) => (
                <option key={c} value={c}>
                  {getColumnLabel(c, doc?.properties)} ({c})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500">Добавить колонку</label>
            <div className="flex gap-1">
              <input
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddColumn()}
                placeholder="due / file.words"
                className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-zinc-100 outline-none focus:border-violet-500/60"
              />
              <button
                onClick={handleAddColumn}
                className="px-2 py-1 rounded-lg bg-violet-600 text-white cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
              <Sigma className="w-3 h-3" /> Добавить формулу
            </label>
            <div className="flex gap-1">
              <input
                value={newFormulaName}
                onChange={(e) => setNewFormulaName(e.target.value)}
                placeholder="имя"
                className="w-16 rounded-lg bg-black/40 border border-white/10 px-1.5 py-1 text-zinc-100 outline-none"
              />
              <input
                value={newFormulaExpr}
                onChange={(e) => setNewFormulaExpr(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddFormula()}
                placeholder="priority * 10"
                className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-zinc-100 outline-none"
              />
              <button
                onClick={handleAddFormula}
                className="px-2 py-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
              >
                ƒ
              </button>
            </div>
          </div>

          {/* Active Filters & Columns chips for easy removal */}
          <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5">
            {(() => {
              const fObj = doc?.filters as { and?: unknown[] } | undefined;
              const andList = Array.isArray(fObj?.and) ? fObj!.and : [];
              return andList.map((rule, idx) => (
                <span
                  key={`f-${idx}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px]"
                >
                  <span>Фильтр: {typeof rule === 'string' ? rule : JSON.stringify(rule)}</span>
                  <button
                    onClick={() => handleRemoveFilter(idx)}
                    className="hover:text-white cursor-pointer leading-none"
                    title="Удалить фильтр"
                  >
                    ×
                  </button>
                </span>
              ));
            })()}
            {columns.map((col) => (
              <span
                key={`c-${col}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-200 text-[11px]"
              >
                <span>{getColumnLabel(col, doc?.properties)}</span>
                {columns.length > 1 && (
                  <button
                    onClick={() => handleRemoveColumn(col)}
                    className="hover:text-white cursor-pointer leading-none"
                    title="Скрыть колонку"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* YAML / JSON Source Editor Drawer */}
      {yamlEditorOpen && (
        <div className="border-b border-white/10 bg-black/30 p-3 space-y-2 shrink-0">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>
              Синтаксис Obsidian 1.15.1 Bases (YAML: <code className="text-violet-300">filters</code>,{' '}
              <code className="text-violet-300">formulas</code>, <code className="text-violet-300">views</code>,{' '}
              <code className="text-violet-300">groupBy</code>, <code className="text-violet-300">summaries</code>) или JSON
            </span>
            <button
              onClick={() => onChange(draftYaml)}
              className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Применить
            </button>
          </div>
          <textarea
            value={draftYaml}
            onChange={(e) => setDraftYaml(e.target.value)}
            rows={10}
            spellCheck={false}
            className="w-full rounded-xl bg-[#0e0f14] border border-white/10 p-2.5 font-mono text-xs text-zinc-100 outline-none focus:border-violet-500/60"
          />
        </div>
      )}

      {evalError && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-300">
          Ошибка разбора базы: {evalError}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto p-4">
        {loading && !evaluated ? (
          <div className="text-center text-xs text-zinc-500 py-10">Вычисление базы...</div>
        ) : rows.length === 0 ? (
          <div className="text-center text-xs text-zinc-500 py-12">
            По условиям фильтров записи не найдены. Нажмите «YAML / Схема» или создайте новую запись.
          </div>
        ) : activeView?.type === 'cards' ? (
          groups ? (
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.key} className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-300 flex items-center gap-2">
                    <span>{g.key}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-400">{g.rows.length}</span>
                  </div>
                  {renderCards(g.rows)}
                </div>
              ))}
            </div>
          ) : (
            renderCards(rows)
          )
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white/[0.03] border-b border-white/10 text-zinc-400">
                  {columns.map((col) => {
                    const activeSort = activeView?.sort?.[0];
                    const isSorted = activeSort?.property === col;
                    const isDesc = isSorted && String(activeSort?.direction).toUpperCase() === 'DESC';
                    return (
                      <th
                        key={col}
                        onClick={() => handleSortByColumn(col)}
                        title="Нажмите для сортировки"
                        className="px-3 py-2.5 font-semibold whitespace-nowrap cursor-pointer hover:text-zinc-100 select-none"
                      >
                        <span className="inline-flex items-center gap-1">
                          {getColumnLabel(col, doc?.properties)}
                          {isSorted &&
                            (isDesc ? (
                              <ArrowDown className="w-3 h-3 text-violet-400" />
                            ) : (
                              <ArrowUp className="w-3 h-3 text-violet-400" />
                            ))}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {groups
                  ? groups.map((g) => (
                      <React.Fragment key={g.key}>
                        <tr className="bg-violet-500/10 border-b border-white/10">
                          <td colSpan={columns.length} className="px-3 py-1.5 font-semibold text-violet-200 text-[11px]">
                            {g.key} <span className="text-zinc-400 font-normal">({g.rows.length})</span>
                          </td>
                        </tr>
                        {renderTableRows(g.rows)}
                      </React.Fragment>
                    ))
                  : renderTableRows(rows)}
              </tbody>
              {hasSummaries && (
                <tfoot>
                  <tr className="bg-white/[0.04] border-t border-white/15 text-zinc-200 font-semibold">
                    {columns.map((col) => (
                      <td key={col} className="px-3 py-2 text-[11px] font-mono">
                        {summaries[col] !== undefined && summaries[col] !== null ? String(summaries[col]) : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
