import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FolderKanban,
  Keyboard,
  Lock,
  Palette,
  Plus,
  Puzzle,
  RotateCcw,
  Server,
  Shield,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, appUrl, getAuthToken, setAuthToken } from '../lib/api';
import {
  eventToHotkeyBinding,
  formatHotkey,
  HOTKEY_COMMANDS,
  resolveCommandBindings,
} from '../lib/hotkeys';
import { useAppStore } from '../store/useAppStore';

export const SettingsAndVaultModals: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const config = useAppStore((s) => s.config);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const snippets = useAppStore((s) => s.snippets);
  const saveSnippet = useAppStore((s) => s.saveSnippet);
  const deleteSnippet = useAppStore((s) => s.deleteSnippet);
  const themes = useAppStore((s) => s.themes);
  const saveTheme = useAppStore((s) => s.saveTheme);
  const deleteTheme = useAppStore((s) => s.deleteTheme);
  const hotkeys = useAppStore((s) => s.hotkeys);
  const saveHotkeys = useAppStore((s) => s.saveHotkeys);
  const vaults = useAppStore((s) => s.vaults);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const selectVault = useAppStore((s) => s.selectVault);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const authEnabled = useAppStore((s) => s.authEnabled);
  const envLocked = useAppStore((s) => s.envLocked);
  const connectedClients = useAppStore((s) => s.connectedClients);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const toast = useAppStore((s) => s.toast);

  const [tab, setTab] = useState<'appearance' | 'editor' | 'hotkeys' | 'plugins' | 'community' | 'snippets' | 'vps'>('appearance');
  const [newSnippetName, setNewSnippetName] = useState('');
  const [editingSnippet, setEditingSnippet] = useState<{ name: string; content: string } | null>(null);
  const [newThemeName, setNewThemeName] = useState('');
  const [recordingCmdId, setRecordingCmdId] = useState<string | null>(null);
  const [hotkeyFilter, setHotkeyFilter] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newVaultName, setNewVaultName] = useState('');
  const [communityPlugins, setCommunityPlugins] = useState<Array<{ id: string; name: string; version: string; enabled: boolean }>>([]);
  const [communityLoading, setCommunityLoading] = useState(false);

  useEffect(() => {
    if (tab === 'community' && activeVaultId) {
      setCommunityLoading(true);
      void api.listCommunityPlugins(activeVaultId).then((res) => {
        setCommunityPlugins(res.plugins);
        setCommunityLoading(false);
      }).catch(() => setCommunityLoading(false));
    }
  }, [tab, activeVaultId]);

  if (modal === 'vaults') {
    const handleCreateVault = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newVaultName.trim()) return;
      try {
        const res = await api.createVault(newVaultName.trim());
        setNewVaultName('');
        const list = await api.listVaults();
        useAppStore.setState({ vaults: list.vaults });
        await selectVault(res.vault.id);
        setModal(null);
      } catch (err) {
        toast((err as Error).message, 'error');
      }
    };

    return (
      <div
        onClick={() => setModal(null)}
        className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4 max-md:p-2"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#181920]/95 md:backdrop-blur-xl p-6 shadow-2xl space-y-4 anim-modal-in"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <FolderKanban className="w-5 h-5 text-violet-400" />
              <h2 className="text-base font-bold">Хранилища (Vaults)</h2>
            </div>
            <button onClick={() => setModal(null)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {vaults.map((v) => (
              <div
                key={v.id}
                onClick={() => {
                  void selectVault(v.id);
                  setModal(null);
                }}
                className={`flex items-center justify-between px-4 py-3 rounded-2xl border cursor-pointer transition ${
                  v.id === activeVaultId
                    ? 'border-violet-500/60 bg-violet-500/15'
                    : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.06]'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-zinc-100">{v.name}</div>
                  <div className="text-xs text-zinc-400">{v.noteCount} заметок · ID: {v.id}</div>
                </div>
                <div className="flex items-center gap-2">
                  {v.id === activeVaultId && <Check className="w-4 h-4 text-violet-400" />}
                  {vaults.length > 1 && (
                    <button
                      type="button"
                      title="Удалить хранилище"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (!window.confirm(`Удалить хранилище «${v.name}» со всеми файлами?`)) return;
                        try {
                          await api.deleteVault(v.id);
                          const list = await api.listVaults();
                          useAppStore.setState({ vaults: list.vaults });
                          if (v.id === activeVaultId && list.vaults[0]) {
                            await selectVault(list.vaults[0].id);
                          }
                          toast(`Хранилище удалено: ${v.name}`, 'info');
                        } catch (err) {
                          toast((err as Error).message, 'error');
                        }
                      }}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateVault} className="flex gap-2 pt-2 border-t border-white/10">
            <input
              value={newVaultName}
              onChange={(e) => setNewVaultName(e.target.value)}
              placeholder="Название нового хранилища..."
              className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Создать
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (modal !== 'settings' || !config) return null;

  const handleSaveVpsPassword = async (pwd: string | null) => {
    try {
      const res = await api.setPassword(pwd);
      if (res.token) setAuthToken(res.token);
      else setAuthToken(null);
      useAppStore.setState({ authEnabled: res.authEnabled });
      setNewPassword('');
      toast(res.authEnabled ? 'Пароль VPS установлен!' : 'Пароль VPS отключён', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const handleImportMd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    try {
      const res = await api.importFiles(activeVaultId, e.target.files);
      await refreshVaultData();
      toast(`Импортировано файлов: ${res.imported.length}`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
    e.target.value = '';
  };

  return (
    <div
      onClick={() => setModal(null)}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4 max-md:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-[82vh] max-h-[640px] rounded-3xl border border-white/10 bg-[#16171d]/95 md:backdrop-blur-xl shadow-2xl flex overflow-hidden anim-slide-right-in max-md:flex-col max-md:w-full max-md:h-[100dvh] max-md:max-h-none max-md:max-w-none max-md:rounded-none max-md:border-0 safe-top safe-bottom"
      >
        {/* Sidebar nav */}
        <div className="w-48 shrink-0 border-r border-white/10 bg-black/20 p-3 flex flex-col gap-1 text-xs max-md:w-full max-md:border-r-0 max-md:border-b max-md:flex-row max-md:items-center max-md:overflow-x-auto max-md:p-2 max-md:no-scrollbar">
          <div className="px-2.5 py-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500 max-md:hidden">
            Настройки
          </div>
          {[
            { id: 'appearance' as const, label: 'Оформление', icon: Palette },
            { id: 'editor' as const, label: 'Редактор и файлы', icon: Sliders },
            { id: 'hotkeys' as const, label: 'Горячие клавиши', icon: Keyboard },
            { id: 'plugins' as const, label: 'Модули ядра', icon: Plus },
            { id: 'community' as const, label: 'Community Plugins', icon: Puzzle },
            { id: 'snippets' as const, label: 'CSS-сниппеты', icon: Sliders },
            { id: 'vps' as const, label: 'VPS и Бэкап', icon: Server },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-left cursor-pointer transition max-md:shrink-0 ${
                  tab === item.id ? 'bg-violet-600 text-white font-medium' : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
            <h2 className="text-base font-bold">
              {tab === 'appearance'
                ? 'Оформление и Темы'
                : tab === 'editor'
                ? 'Редактор, файлы и папки'
                : tab === 'hotkeys'
                ? 'Горячие клавиши (.obsidian/hotkeys.json)'
                : tab === 'plugins'
                ? 'Встроенные модули'
                : tab === 'community'
                ? 'Community Plugins (.obsidian/plugins)'
                : tab === 'snippets'
                ? 'Пользовательские CSS-сниппеты'
                : 'VPS, Безопасность и Бэкапы'}
            </h2>
            <button onClick={() => setModal(null)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
            {tab === 'appearance' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-zinc-100">Тема оформления</div>
                    <div className="text-zinc-400">Тёмная или светлая палитра интерфейса</div>
                  </div>
                  <select
                    value={config.theme}
                    onChange={(e) => void updateConfig({ theme: e.target.value as 'dark' | 'light' })}
                    className="rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100"
                  >
                    <option value="dark">Тёмная (Obsidian)</option>
                    <option value="light">Светлая</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-zinc-100">Акцентный цвет</div>
                    <div className="text-zinc-400">Цвет ссылок, выделений и активных кнопок</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {['#8b5cf6', '#6366f1', '#10b981', '#06b6d4', '#f59e0b', '#ec4899'].map((c) => (
                      <button
                        key={c}
                        onClick={() => void updateConfig({ accentColor: c })}
                        style={{ backgroundColor: c }}
                        className={`w-6 h-6 rounded-full cursor-pointer ${
                          config.accentColor === c ? 'ring-2 ring-white' : ''
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={(e) => void updateConfig({ accentColor: e.target.value })}
                      className="w-7 h-7 bg-transparent border-none cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-semibold text-zinc-100 mb-2">
                    <span>Размер шрифта редактора</span>
                    <span>{config.fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={24}
                    value={config.fontSize}
                    onChange={(e) => void updateConfig({ fontSize: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </div>

                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-zinc-100">Читаемая длина строки</div>
                    <div className="text-zinc-400">Ограничивать ширину текста для удобного чтения</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.readableLineLength}
                    onChange={(e) => void updateConfig({ readableLineLength: e.target.checked })}
                    className="accent-violet-500 h-4 w-4"
                  />
                </label>

                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-zinc-100">Тема из .obsidian/themes/</div>
                      <div className="text-zinc-400">Совместимые CSS-темы десктопного Obsidian</div>
                    </div>
                    <select
                      value={config.cssTheme || ''}
                      onChange={(e) => void updateConfig({ cssTheme: e.target.value })}
                      className="rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100 max-w-48"
                    >
                      <option value="">По умолчанию</option>
                      {themes.map((t) => (
                        <option key={t.name} value={t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newThemeName}
                      onChange={(e) => setNewThemeName(e.target.value)}
                      placeholder="Имя новой CSS-темы..."
                      className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100 outline-none"
                    />
                    <label className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" /> .css
                      <input
                        type="file"
                        accept=".css"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const name = newThemeName.trim() || file.name.replace(/\.css$/i, '');
                          void file.text().then(async (css) => {
                            await saveTheme(name, css);
                            await updateConfig({ cssTheme: name });
                            setNewThemeName('');
                            toast(`Тема установлена: ${name}`, 'success');
                          });
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {config.cssTheme && (
                      <button
                        onClick={() => {
                          const name = config.cssTheme!;
                          void updateConfig({ cssTheme: '' }).then(() => deleteTheme(name));
                        }}
                        title="Удалить активную тему"
                        className="p-1.5 rounded-xl hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {tab === 'editor' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-zinc-100">Режим по умолчанию</div>
                    <div className="text-zinc-400">При открытии новых заметок</div>
                  </div>
                  <select
                    value={config.defaultViewMode}
                    onChange={(e) =>
                      void updateConfig({ defaultViewMode: e.target.value as 'live' | 'source' | 'reading' })
                    }
                    className="rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100"
                  >
                    <option value="live">Live Preview</option>
                    <option value="source">Исходный код</option>
                    <option value="reading">Чтение</option>
                  </select>
                </div>

                {[
                  { key: 'showLineNumbers' as const, title: 'Номера строк', desc: 'Показывать нумерацию в редакторе' },
                  { key: 'autoPairBrackets' as const, title: 'Автозакрытие скобок', desc: 'Автоматически закрывать скобки и кавычки при вводе' },
                  { key: 'vimMode' as const, title: 'Vim Mode', desc: 'Включить Vim-раскладку для редактора (hjkl, режимы Normal/Insert/Visual)' },
                  { key: 'autoUpdateLinks' as const, title: 'Обновлять внутренние ссылки', desc: 'Автоматически обновлять [[ссылки]] при переименовании' },
                  { key: 'useTrash' as const, title: 'Перемещать в .trash', desc: 'При удалении сохранять копию в .trash вместо удаления навсегда' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-semibold text-zinc-100">{item.title}</div>
                      <div className="text-zinc-400">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(config[item.key])}
                      onChange={(e) => void updateConfig({ [item.key]: e.target.checked })}
                      className="accent-violet-500 h-4 w-4"
                    />
                  </label>
                ))}

                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="font-semibold text-zinc-200">Папки и форматы (синхронизируется с .obsidian/*.json)</div>
                  {[
                    { key: 'dailyNotesFolder' as const, label: 'Папка Daily Notes', placeholder: 'Daily Notes' },
                    { key: 'dailyNotesFormat' as const, label: 'Формат даты Daily Notes', placeholder: 'YYYY-MM-DD' },
                    { key: 'dailyNotesTemplate' as const, label: 'Шаблон Daily Notes', placeholder: 'Templates/Ежедневная заметка.md' },
                    { key: 'templatesFolder' as const, label: 'Папка шаблонов (Templates)', placeholder: 'Templates' },
                    { key: 'attachmentsFolder' as const, label: 'Папка вложений (Attachments)', placeholder: 'attachments' },
                    { key: 'uniqueNoteFolder' as const, label: 'Папка Unique Note (ZK)', placeholder: '' },
                    { key: 'uniqueNoteFormat' as const, label: 'Формат ID Unique Note', placeholder: 'YYYYMMDDHHmm' },
                  ].map((field) => (
                    <div key={field.key} className="flex items-center justify-between gap-3">
                      <span className="text-zinc-300 shrink-0">{field.label}</span>
                      <input
                        defaultValue={String(config[field.key] ?? '')}
                        placeholder={field.placeholder}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v !== String(config[field.key] ?? '')) {
                            void updateConfig({ [field.key]: v });
                          }
                        }}
                        className="w-56 max-md:w-40 max-md:min-w-0 shrink rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-zinc-100 outline-none focus:border-violet-500/60"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {tab === 'hotkeys' && (
              <div className="space-y-3">
                <input
                  value={hotkeyFilter}
                  onChange={(e) => setHotkeyFilter(e.target.value)}
                  placeholder="Фильтр команд..."
                  className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100 outline-none focus:border-violet-500/60"
                />
                <div className="space-y-1.5">
                  {HOTKEY_COMMANDS.filter((c) =>
                    c.label.toLowerCase().includes(hotkeyFilter.trim().toLowerCase())
                  ).map((cmd) => {
                    const bindings = resolveCommandBindings(cmd.id, hotkeys);
                    const isRecording = recordingCmdId === cmd.id;
                    const isCustomized = Object.prototype.hasOwnProperty.call(hotkeys, cmd.id);
                    return (
                      <div
                        key={cmd.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-200 truncate">{cmd.label}</div>
                          <div className="text-[10px] text-zinc-500 font-mono">{cmd.id}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isRecording ? (
                            <input
                              autoFocus
                              readOnly
                              data-hotkey-capture="true"
                              value="Нажмите сочетание..."
                              onBlur={() => setRecordingCmdId(null)}
                              onKeyDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (e.key === 'Escape') {
                                  setRecordingCmdId(null);
                                  return;
                                }
                                const b = eventToHotkeyBinding(e.nativeEvent);
                                if (!b) return;
                                setRecordingCmdId(null);
                                void saveHotkeys({ ...hotkeys, [cmd.id]: [b] });
                              }}
                              className="w-36 px-2 py-1 rounded-lg bg-violet-600/30 border border-violet-400 text-violet-100 text-center text-[11px] outline-none"
                            />
                          ) : (
                            <button
                              onClick={() => setRecordingCmdId(cmd.id)}
                              className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 hover:border-violet-500/60 text-zinc-200 font-mono text-[11px] cursor-pointer"
                            >
                              {bindings.length > 0 ? bindings.map(formatHotkey).join(', ') : 'Не задано'}
                            </button>
                          )}
                          {isCustomized && (
                            <button
                              title="Сбросить по умолчанию"
                              onClick={() => {
                                const next = { ...hotkeys };
                                delete next[cmd.id];
                                void saveHotkeys(next);
                              }}
                              className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {bindings.length > 0 && (
                            <button
                              title="Очистить клавишу"
                              onClick={() => void saveHotkeys({ ...hotkeys, [cmd.id]: [] })}
                              className="p-1 rounded-lg hover:bg-red-500/20 text-zinc-500 hover:text-red-400 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'plugins' && (
              <div className="space-y-2.5">
                {[
                  { key: 'graph', label: 'Граф связей (Graph View)' },
                  { key: 'canvas', label: 'Canvas (Бесконечные доски)' },
                  { key: 'bases', label: 'Bases (Базы данных .base YAML)' },
                  { key: 'backlinks', label: 'Обратные ссылки (Backlinks)' },
                  { key: 'outgoingLinks', label: 'Исходящие ссылки (Outgoing Links)' },
                  { key: 'outline', label: 'Структура заголовков (Outline)' },
                  { key: 'tags', label: 'Панель тегов (Tags)' },
                  { key: 'propertiesView', label: 'Глобальные свойства (Properties View)' },
                  { key: 'dailyNotes', label: 'Ежедневные заметки и Календарь (Daily Notes)' },
                  { key: 'templates', label: 'Шаблоны (Templates)' },
                  { key: 'bookmarks', label: 'Закладки и группы (Bookmarks)' },
                  { key: 'properties', label: 'Визуальные YAML-свойства в заметке' },
                  { key: 'commandPalette', label: 'Палитра команд' },
                  { key: 'quickSwitcher', label: 'Быстрый переход (Quick Switcher)' },
                  { key: 'fileRecovery', label: 'Восстановление файлов и Корзина (File Recovery)' },
                  { key: 'workspaces', label: 'Рабочие пространства (Workspaces)' },
                  { key: 'noteComposer', label: 'Note Composer (вынос / слияние)' },
                  { key: 'zkPrefixer', label: 'Unique Note / Zettelkasten' },
                  { key: 'pagePreview', label: 'Превью страниц при наведении (Page Preview)' },
                  { key: 'slashCommand', label: 'Slash-команды (/) в редакторе' },
                  { key: 'slides', label: 'Презентации (Slides)' },
                  { key: 'audioRecorder', label: 'Диктофон (Audio Recorder)' },
                ].map((pl) => (
                  <label key={pl.key} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5 cursor-pointer">
                    <span className="font-medium text-zinc-200">{pl.label}</span>
                    <input
                      type="checkbox"
                      checked={config.corePlugins?.[pl.key] !== false}
                      onChange={(e) =>
                        void updateConfig({
                          corePlugins: { ...(config.corePlugins || {}), [pl.key]: e.target.checked },
                        })
                      }
                      className="accent-violet-500 h-4 w-4"
                    />
                  </label>
                ))}
              </div>
            )}

            {tab === 'community' && (
              <div className="space-y-4">
                <div className="text-zinc-400 leading-relaxed">
                  Плагины сообщества загружаются из папки <code className="text-violet-400">.obsidian/plugins/</code>.
                  Каждый плагин должен содержать <code>manifest.json</code> и <code>main.js</code>.
                </div>

                {communityLoading ? (
                  <div className="text-zinc-500 py-8 text-center">Загрузка плагинов...</div>
                ) : communityPlugins.length === 0 ? (
                  <div className="text-zinc-500 py-8 text-center border border-dashed border-white/10 rounded-xl">
                    Плагины сообщества не установлены.<br />
                    Скопируйте папку плагина в <code>.obsidian/plugins/</code> и перезагрузите страницу.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {communityPlugins.map((pl) => (
                      <label key={pl.id} className="flex items-center justify-between p-3 rounded-xl border border-white/10 bg-black/20 cursor-pointer hover:bg-white/5">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-zinc-100 truncate">{pl.name}</div>
                          <div className="text-zinc-500 text-[11px]">
                            {pl.id} • v{pl.version}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={pl.enabled}
                          onChange={async (e) => {
                            const enabled = e.target.checked;
                            try {
                              await api.toggleCommunityPlugin(activeVaultId, pl.id, enabled);
                              setCommunityPlugins((prev) =>
                                prev.map((p) => (p.id === pl.id ? { ...p, enabled } : p))
                              );
                              toast(enabled ? `Плагин ${pl.name} включён` : `Плагин ${pl.name} выключен`, 'success');
                            } catch (err) {
                              toast((err as Error).message, 'error');
                            }
                          }}
                          className="accent-violet-500 h-4 w-4"
                        />
                      </label>
                    ))}
                  </div>
                )}

                <div className="text-zinc-500 text-[11px] leading-relaxed pt-2 border-t border-white/10">
                  <strong>Примечание:</strong> ObsidianWeb поддерживает базовую загрузку плагинов.
                  Не все плагины Obsidian могут работать корректно в веб-среде.
                </div>
              </div>
            )}

            {tab === 'snippets' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    value={newSnippetName}
                    onChange={(e) => setNewSnippetName(e.target.value)}
                    placeholder="Имя нового CSS-сниппета (напр. custom)..."
                    className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3 py-1.5 text-zinc-100 outline-none"
                  />
                  <button
                    onClick={() => {
                      if (!newSnippetName.trim()) return;
                      const name = newSnippetName.endsWith('.css') ? newSnippetName : `${newSnippetName}.css`;
                      void saveSnippet(name, '/* Ваш CSS */\n');
                      setEditingSnippet({ name, content: '/* Ваш CSS */\n' });
                      setNewSnippetName('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-violet-600 text-white cursor-pointer"
                  >
                    Создать
                  </button>
                </div>

                {snippets.map((s) => {
                  const enabled = config.enabledSnippets?.includes(s.name);
                  return (
                    <div key={s.name} className="rounded-xl border border-white/10 bg-black/20 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200">{s.name}</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setEditingSnippet(s)}
                            className="text-violet-400 hover:underline cursor-pointer"
                          >
                            Редактировать
                          </button>
                          <input
                            type="checkbox"
                            checked={Boolean(enabled)}
                            onChange={(e) => {
                              const curr = config.enabledSnippets || [];
                              const next = e.target.checked
                                ? Array.from(new Set([...curr, s.name]))
                                : curr.filter((x) => x !== s.name);
                              void updateConfig({ enabledSnippets: next });
                            }}
                            className="accent-violet-500 cursor-pointer"
                          />
                          <button
                            onClick={() => void deleteSnippet(s.name)}
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {editingSnippet?.name === s.name && (
                        <div className="space-y-2 pt-2">
                          <textarea
                            rows={5}
                            value={editingSnippet.content}
                            onChange={(e) => setEditingSnippet({ ...editingSnippet, content: e.target.value })}
                            className="w-full rounded-lg bg-black/50 border border-white/10 p-2 font-mono text-[11px] text-zinc-200 outline-none"
                          />
                          <button
                            onClick={() => {
                              void saveSnippet(editingSnippet.name, editingSnippet.content);
                              setEditingSnippet(null);
                              toast('CSS-сниппет сохранён', 'success');
                            }}
                            className="px-3 py-1 rounded-lg bg-violet-600 text-white cursor-pointer"
                          >
                            Сохранить CSS
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'vps' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-zinc-100">Статус WebSocket-синхронизации</div>
                    <div className="text-zinc-400">
                      {wsConnected ? `Подключено к серверу (${connectedClients} активных устройств)` : 'Ожидание подключения...'}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      wsConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {wsConnected ? 'Онлайн' : 'Офлайн'}
                  </span>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div className="flex items-center gap-2 font-semibold text-zinc-100">
                    <Shield className="w-4 h-4 text-violet-400" />
                    <span>Пароль доступа (для публичного VPS)</span>
                  </div>
                  <div className="text-zinc-400">
                    Статус: {authEnabled ? 'Защита паролем ВКЛЮЧЕНА' : 'Открытый режим (без пароля)'}
                  </div>
                  {envLocked ? (
                    <div className="text-amber-300">
                      Пароль задан через переменную окружения APP_PASSWORD на сервере.
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Новый пароль для входа с любых устройств..."
                          className="w-full rounded-xl bg-black/40 border border-white/10 pl-8 pr-3 py-2 text-zinc-100 outline-none"
                        />
                      </div>
                      <button
                        onClick={() => newPassword.trim() && void handleSaveVpsPassword(newPassword)}
                        className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
                      >
                        Установить
                      </button>
                      {authEnabled && (
                        <button
                          onClick={() => void handleSaveVpsPassword(null)}
                          className="px-3 py-2 rounded-xl border border-red-500/30 text-red-300 hover:bg-red-500/10 cursor-pointer"
                        >
                          Отключить
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div className="font-semibold text-zinc-100">Резервная копия и импорт</div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={(() => {
                        const base = appUrl(`/api/vaults/${encodeURIComponent(activeVaultId)}/export-zip`);
                        const tok = getAuthToken();
                        return tok ? `${base}?token=${encodeURIComponent(tok)}` : base;
                      })()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Скачать весь Vault (.zip)
                    </a>
                    <label className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200 font-medium flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Импорт .md / .canvas файлов
                      <input type="file" multiple accept=".md,.canvas,.base" className="hidden" onChange={handleImportMd} />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
