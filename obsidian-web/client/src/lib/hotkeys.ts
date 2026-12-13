import type { HotkeyBinding, HotkeysMap } from '../types';

export interface HotkeyCommandDef {
  id: string;
  label: string;
  defaults: HotkeyBinding[];
}

export const HOTKEY_COMMANDS: HotkeyCommandDef[] = [
  { id: 'command-palette:open', label: 'Палитра команд', defaults: [{ modifiers: ['Mod'], key: 'P' }] },
  { id: 'switcher:open', label: 'Быстрый переход к файлу', defaults: [{ modifiers: ['Mod'], key: 'O' }] },
  { id: 'file-explorer:new-file', label: 'Создать новую заметку', defaults: [{ modifiers: ['Mod'], key: 'N' }] },
  { id: 'graph:open', label: 'Открыть Граф связей', defaults: [{ modifiers: ['Mod'], key: 'G' }] },
  { id: 'app:open-settings', label: 'Открыть Настройки', defaults: [{ modifiers: ['Mod'], key: ',' }] },
  { id: 'global-search:open', label: 'Поиск по хранилищу', defaults: [{ modifiers: ['Mod', 'Shift'], key: 'F' }] },
  { id: 'app:toggle-left-sidebar', label: 'Переключить левую панель', defaults: [{ modifiers: ['Mod'], key: '\\' }] },
  { id: 'daily-notes', label: 'Открыть ежедневную заметку', defaults: [{ modifiers: ['Alt'], key: 'D' }] },
  { id: 'daily-notes:calendar', label: 'Календарь ежедневных заметок', defaults: [] },
  { id: 'zk-prefixer', label: 'Unique Note (Zettelkasten)', defaults: [{ modifiers: ['Alt'], key: 'Z' }] },
  { id: 'quick-capture:open', label: 'Quick Capture: быстрая мысль / задача', defaults: [{ modifiers: ['Alt'], key: 'Q' }] },
  { id: 'tasks-hub:open', label: 'Центр задач (Tasks Hub)', defaults: [{ modifiers: ['Alt'], key: 'T' }] },
  { id: 'workspaces:open', label: 'Рабочие пространства (Workspaces)', defaults: [] },
  { id: 'file-recovery:open', label: 'Восстановление файлов и Корзина', defaults: [] },
  { id: 'note-composer:open', label: 'Note Composer (вынести/объединить)', defaults: [] },
  { id: 'slides:start', label: 'Запустить презентацию (Slides)', defaults: [] },
  { id: 'audio-recorder:open', label: 'Записать аудио (Audio Recorder)', defaults: [] },
];

export function resolveCommandBindings(cmdId: string, custom: HotkeysMap): HotkeyBinding[] {
  if (Object.prototype.hasOwnProperty.call(custom, cmdId)) {
    return custom[cmdId] || [];
  }
  return HOTKEY_COMMANDS.find((c) => c.id === cmdId)?.defaults || [];
}

const isMacPlatform =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

const KEY_TO_CODE: Record<string, string> = {
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  '\\': 'Backslash',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '-': 'Minus',
  '=': 'Equal',
  ';': 'Semicolon',
  "'": 'Quote',
  '`': 'Backquote',
};

const CODE_TO_KEY: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
};

export function formatHotkey(binding: HotkeyBinding): string {
  const mods = binding.modifiers.map((m) => (m === 'Mod' ? (isMacPlatform ? '⌘' : 'Ctrl') : m));
  const key = binding.key.length === 1 ? binding.key.toUpperCase() : binding.key;
  return [...mods, key].join('+');
}

export function formatPrimaryHotkey(cmdId: string, custom: HotkeysMap): string {
  const list = resolveCommandBindings(cmdId, custom);
  return list.length > 0 ? formatHotkey(list[0]) : '';
}

function matchesPhysicalCode(code: string | undefined, targetLower: string): boolean {
  if (!code) return false;
  if (targetLower.length === 1) {
    if (targetLower >= 'a' && targetLower <= 'z') {
      return code === `Key${targetLower.toUpperCase()}`;
    }
    if (targetLower >= '0' && targetLower <= '9') {
      return code === `Digit${targetLower}`;
    }
    if (KEY_TO_CODE[targetLower]) {
      return code === KEY_TO_CODE[targetLower];
    }
  }
  return code.toLowerCase() === targetLower;
}

export function matchesHotkey(e: KeyboardEvent, binding: HotkeyBinding): boolean {
  const wantMod = binding.modifiers.includes('Mod');
  const wantCtrl = binding.modifiers.includes('Ctrl');
  const wantAlt = binding.modifiers.includes('Alt');
  const wantShift = binding.modifiers.includes('Shift');

  const hasMod = e.ctrlKey || e.metaKey;
  if (wantMod !== hasMod && !(wantCtrl && e.ctrlKey)) return false;
  if (wantCtrl && !e.ctrlKey) return false;
  if (!wantMod && !wantCtrl && hasMod) return false;
  if (wantAlt !== e.altKey) return false;
  if (wantShift !== e.shiftKey) return false;

  const target = binding.key.toLowerCase();
  if (e.key.toLowerCase() === target) return true;
  return matchesPhysicalCode(e.code, target);
}

export function eventToHotkeyBinding(e: KeyboardEvent): HotkeyBinding | null {
  const ignored = new Set(['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Tab']);
  if (ignored.has(e.key)) return null;
  const modifiers: string[] = [];
  if (e.ctrlKey || e.metaKey) modifiers.push('Mod');
  if (e.altKey) modifiers.push('Alt');
  if (e.shiftKey) modifiers.push('Shift');
  const isFnKey = /^F([1-9]|1[0-2])$/i.test(e.key);
  if (modifiers.length === 0 && !isFnKey) return null;

  let key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (e.code?.startsWith('Key') && e.code.length === 4) {
    key = e.code.slice(3).toUpperCase();
  } else if (e.code?.startsWith('Digit') && e.code.length === 6) {
    key = e.code.slice(5);
  } else if (e.code && CODE_TO_KEY[e.code]) {
    key = CODE_TO_KEY[e.code];
  }
  return { modifiers, key };
}
