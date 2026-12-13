import React, { useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, Hash, List, Plus, ToggleLeft, Trash2, Type } from 'lucide-react';
import { parseFrontmatter, serializeFrontmatter } from '../lib/markdown';

interface PropertiesPanelProps {
  content: string;
  onChange: (nextContent: string) => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ content, onChange }) => {
  const { properties, body } = parseFrontmatter(content);
  const [collapsed, setCollapsed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState<'text' | 'number' | 'boolean' | 'date' | 'list'>('text');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const clearDraft = (key: string) => {
    setDrafts((d) => {
      if (!(key in d)) return d;
      const next = { ...d };
      delete next[key];
      return next;
    });
  };

  const entries = Object.entries(properties);

  const commitProperties = (nextProps: Record<string, unknown>) => {
    onChange(serializeFrontmatter(nextProps, body));
  };

  const updateKeyValue = (key: string, value: unknown) => {
    commitProperties({ ...properties, [key]: value });
  };

  const deleteKey = (key: string) => {
    const next = { ...properties };
    delete next[key];
    commitProperties(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const k = newKey.trim();
    if (!k) return;
    const defaultVal =
      newType === 'number'
        ? 0
        : newType === 'boolean'
        ? false
        : newType === 'date'
        ? new Date().toISOString().slice(0, 10)
        : newType === 'list'
        ? []
        : '';
    commitProperties({ ...properties, [k]: defaultVal });
    setNewKey('');
    setAdding(false);
  };

  if (entries.length === 0 && !adding) {
    return (
      <div className="mb-3 flex items-center">
        <button
          onClick={() => {
            setCollapsed(false);
            setAdding(true);
          }}
          className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/5 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить свойство</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 max-md:mb-2 rounded-2xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 max-md:px-3 max-md:py-1.5">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>Свойства ({entries.length})</span>
        </button>
        <button
          onClick={() => {
            setCollapsed(false);
            setAdding(!adding);
          }}
          className="text-xs text-zinc-400 hover:text-violet-300 flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white/5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить</span>
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2.5 space-y-1.5">
          {entries.map(([key, rawVal]) => {
            const val =
              rawVal instanceof Date
                ? rawVal.toISOString().slice(0, 10)
                : typeof rawVal === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawVal)
                ? rawVal.slice(0, 10)
                : rawVal;
            const isArr = Array.isArray(val);
            const isBool = typeof val === 'boolean';
            const isNum = typeof val === 'number';
            const isDate = typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);

            const icon = isArr ? (
              <List className="w-3.5 h-3.5 text-violet-400" />
            ) : isBool ? (
              <ToggleLeft className="w-3.5 h-3.5 text-emerald-400" />
            ) : isNum ? (
              <Hash className="w-3.5 h-3.5 text-amber-400" />
            ) : isDate ? (
              <Calendar className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <Type className="w-3.5 h-3.5 text-zinc-400" />
            );

            return (
              <div key={key} className="group flex items-center gap-2 text-xs py-0.5">
                <div className="w-36 shrink-0 flex items-center gap-1.5 text-zinc-400 truncate">
                  {icon}
                  <span className="truncate">{key}</span>
                </div>
                <div className="flex-1 min-w-0">
                  {isBool ? (
                    <input
                      type="checkbox"
                      checked={val}
                      onChange={(e) => updateKeyValue(key, e.target.checked)}
                      className="h-4 w-4 accent-violet-500 rounded cursor-pointer"
                    />
                  ) : isArr ? (
                    <input
                      value={key in drafts ? drafts[key] : val.join(', ')}
                      onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                      onBlur={(e) => {
                        const rawText = e.target.value;
                        clearDraft(key);
                        updateKeyValue(
                          key,
                          rawText
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean)
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      placeholder="значения через запятую..."
                      className="w-full bg-transparent hover:bg-white/5 focus:bg-black/30 rounded-md px-2 py-1 text-zinc-200 outline-none border border-transparent focus:border-violet-500/50"
                    />
                  ) : isNum ? (
                    <input
                      type="number"
                      value={key in drafts ? drafts[key] : String(val)}
                      onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                      onBlur={(e) => {
                        const rawText = e.target.value.trim();
                        clearDraft(key);
                        if (rawText === '') {
                          updateKeyValue(key, '');
                          return;
                        }
                        const num = Number(rawText);
                        if (!Number.isNaN(num)) {
                          updateKeyValue(key, num);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      className="w-full bg-transparent hover:bg-white/5 focus:bg-black/30 rounded-md px-2 py-1 text-zinc-200 outline-none border border-transparent focus:border-violet-500/50"
                    />
                  ) : isDate ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="date"
                        value={String(val)}
                        onChange={(e) => updateKeyValue(key, e.target.value || '')}
                        className="bg-transparent hover:bg-white/5 focus:bg-black/30 rounded-md px-2 py-1 text-zinc-200 outline-none border border-transparent focus:border-violet-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => updateKeyValue(key, '')}
                        title="Очистить дату"
                        className="opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded text-[10px] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <input
                      value={
                        key in drafts
                          ? drafts[key]
                          : val === null || val === undefined
                          ? ''
                          : typeof val === 'object'
                          ? JSON.stringify(val)
                          : String(val)
                      }
                      onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                      onBlur={(e) => {
                        const rawText = e.target.value;
                        clearDraft(key);
                        const prevStr =
                          val === null || val === undefined
                            ? ''
                            : typeof val === 'object'
                            ? JSON.stringify(val)
                            : String(val);
                        if (rawText !== prevStr) {
                          updateKeyValue(key, rawText);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      className="w-full bg-transparent hover:bg-white/5 focus:bg-black/30 rounded-md px-2 py-1 text-zinc-200 outline-none border border-transparent focus:border-violet-500/50"
                    />
                  )}
                </div>
                <button
                  onClick={() => deleteKey(key)}
                  title="Удалить свойство"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {adding && (
            <form onSubmit={handleAdd} className="flex items-center gap-2 pt-2 border-t border-white/10">
              <input
                autoFocus
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Имя свойства..."
                className="flex-1 rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-xs text-white outline-none focus:border-violet-500"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
                className="rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-xs text-zinc-200 outline-none"
              >
                <option value="text">Текст</option>
                <option value="list">Список</option>
                <option value="number">Число</option>
                <option value="boolean">Флажок</option>
                <option value="date">Дата</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-1 text-xs font-medium text-white cursor-pointer"
              >
                Ок
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
