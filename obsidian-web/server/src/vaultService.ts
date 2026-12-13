import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { ServerFileRecovery, type RecoverySnapshotFull, type TrackedRecoveryFile } from './fileRecovery';
import {
  evaluateBaseDocument,
  parseBaseContent,
  type EvaluatedBaseResult,
} from './baseEngine';

export interface VaultInfo {
  id: string;
  name: string;
  noteCount: number;
  mtime: number;
  /** Vault-зеркало (например, «Stride»): без корзины, истории версий и публикаций. */
  mirror: boolean;
}

const MIRROR_FLAG_FILE = 'web-mirror.json';

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'folder' | 'file';
  ext?: string;
  mtime?: number;
  size?: number;
  children?: FileTreeNode[];
}

export interface HeadingInfo {
  level: number;
  text: string;
  line: number;
}

export interface BlockInfo {
  id: string;
  line: number;
}

export interface NoteTasksInfo {
  total: number;
  completed: number;
}

export interface NoteMeta {
  path: string;
  name: string;
  title: string;
  ext: string;
  folder: string;
  mtime: number;
  size: number;
  wordCount: number;
  tags: string[];
  aliases: string[];
  properties: Record<string, unknown>;
  headings: HeadingInfo[];
  links: string[];
  embeds: string[];
  frontmatterLinks?: string[];
  blocks?: BlockInfo[];
  footnotes?: string[];
  tasks?: NoteTasksInfo;
}

export interface TrashItemInfo {
  name: string;
  type: 'file' | 'folder';
  mtime: number;
  size: number;
}

export interface SavedWorkspace {
  name: string;
  updatedAt: number;
  data: unknown;
}

export interface WorkspacesDocument {
  active?: string;
  workspaces: Record<string, SavedWorkspace>;
}

export interface GraphNode {
  id: string;
  label: string;
  path: string;
  kind: 'note' | 'canvas' | 'base' | 'tag' | 'unresolved';
  tags: string[];
  folder: string;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: 'link' | 'embed' | 'tag';
}

export interface VaultIndex {
  vaultId: string;
  notes: NoteMeta[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  tags: Array<{ tag: string; count: number }>;
  propertiesSchema: Record<string, string>;
}

export interface BacklinkMatch {
  sourcePath: string;
  sourceTitle: string;
  line: number;
  snippet: string;
}

export interface BacklinksResult {
  linked: BacklinkMatch[];
  unlinked: BacklinkMatch[];
  outgoing: Array<{ target: string; resolvedPath: string | null; isEmbed: boolean }>;
}

export interface HotkeyBinding {
  modifiers: string[];
  key: string;
}

export type HotkeysMap = Record<string, HotkeyBinding[]>;

export interface GraphConfigDocument {
  search?: string;
  showTags?: boolean;
  showOrphans?: boolean;
  showUnresolved?: boolean;
  showAttachments?: boolean;
  showArrows?: boolean;
  nodeSize?: number;
  repelForce?: number;
  linkDistance?: number;
  colorGroups?: Array<{ query: string; color: string }>;
}

export interface VaultThemeInfo {
  name: string;
  content: string;
  version?: string;
  author?: string;
}

export interface VaultPropertySummary {
  key: string;
  count: number;
  type: 'text' | 'number' | 'checkbox' | 'list' | 'date' | 'mixed';
  samples: string[];
}

export interface ReplaceInVaultResult {
  dryRun: boolean;
  totalReplacements: number;
  filesChanged: number;
  files: Array<{ path: string; count: number; preview?: string }>;
}

export interface SearchFileResult {
  path: string;
  title: string;
  matches: Array<{ line: number; text: string; start: number; end: number }>;
}

export interface VaultTaskItem {
  path: string;
  title: string;
  line: number;
  text: string;
  done: boolean;
  tags: string[];
  dueDate?: string;
}

export interface BaseFilterRule {
  property: string;
  operator: 'eq' | 'neq' | 'contains' | 'not_contains' | 'gt' | 'lt' | 'is_empty' | 'is_not_empty';
  value: string;
}

export interface BaseConfig {
  name?: string;
  sourceFolder?: string;
  sourceTag?: string;
  viewMode?: 'table' | 'cards';
  columns?: string[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  filters?: BaseFilterRule[];
}

export class VaultService {
  private vaultsDir: string;
  private libraryDir: string;
  private recovery: ServerFileRecovery;
  /** Кэш «является ли корень vault зеркалом» по абсолютному пути. */
  private mirrorRoots = new Map<string, boolean>();
  private noteMetaCache = new Map<string, Map<string, { mtimeMs: number; size: number; meta: NoteMeta }>>();

  constructor(vaultsDir: string) {
    this.vaultsDir = path.resolve(vaultsDir);
    // Shared library of CSS themes/snippets, independent of any vault.
    // Which theme/snippets are active is still stored per vault (appearance.json).
    this.libraryDir = path.resolve(
      process.env.LIBRARY_DIR || path.join(path.dirname(this.vaultsDir), 'library')
    );
    this.recovery = new ServerFileRecovery();
    fs.mkdirSync(this.vaultsDir, { recursive: true });
    fs.mkdirSync(path.join(this.libraryDir, 'themes'), { recursive: true });
    fs.mkdirSync(path.join(this.libraryDir, 'snippets'), { recursive: true });
    this.ensureStarterVault();
  }

  private stripBom(text: string): string {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }

  private maskInlineCode(line: string): string {
    return line.replace(/`+[^`]*`+/g, (m) => ' '.repeat(m.length));
  }

  private extractFrontmatterWikilinks(obj: Record<string, unknown>): string[] {
    const found: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === 'string') {
        const re = /\[\[([^\[\]\r\n]+)\]\]/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(v)) !== null) {
          const target = m[1].split('|')[0].split('#')[0].trim();
          if (target) found.push(target);
        }
      } else if (Array.isArray(v)) {
        for (const item of v) walk(item);
      } else if (v && typeof v === 'object') {
        for (const val of Object.values(v as Record<string, unknown>)) walk(val);
      }
    };
    walk(obj);
    return found;
  }

  private toPosix(p: string): string {
    return p.split(path.sep).join('/');
  }

  private normalizeYamlValue(v: unknown): unknown {
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
      return v.toISOString().slice(0, 10);
    }
    if (Array.isArray(v)) {
      return v.map((item) => this.normalizeYamlValue(item));
    }
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        out[k] = this.normalizeYamlValue(val);
      }
      return out;
    }
    return v;
  }

  private normalizeProperties(data: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!data || typeof data !== 'object') return {};
    return this.normalizeYamlValue(data) as Record<string, unknown>;
  }

  private getFrontmatterLineOffset(raw: string): number {
    const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(raw);
    if (!match) return 0;
    const prefix = match[0];
    const lines = prefix.split(/\r?\n/);
    return prefix.endsWith('\n') ? lines.length - 1 : lines.length;
  }

  private replaceOutsideCodeFences(content: string, replacer: (line: string) => string): string {
    const lines = content.split(/\r?\n/);
    let fenceChar: string | null = null;
    const out = lines.map((line) => {
      const trimmed = line.trim();
      const fm = /^(`{3,}|~{3,})/.exec(trimmed);
      if (fm) {
        if (!fenceChar) fenceChar = fm[1][0];
        else if (fm[1][0] === fenceChar) fenceChar = null;
        return line;
      }
      if (fenceChar) return line;
      // Mask inline code spans (`...`) so links/tags inside code examples are preserved verbatim
      const inlineSpans: string[] = [];
      const masked = line.replace(/`+[^`]*`+/g, (span) => {
        const idx = inlineSpans.length;
        inlineSpans.push(span);
        return `\u0000INLINECODE_${idx}\u0000`;
      });
      const replaced = replacer(masked);
      if (inlineSpans.length === 0) return replaced;
      return replaced.replace(/\u0000INLINECODE_(\d+)\u0000/g, (_m, i) => inlineSpans[Number(i)] || '');
    });
    return out.join('\n');
  }

  public sanitizeVaultId(nameOrId: string): string {
    const cleaned = nameOrId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/gi, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || `vault-${Date.now()}`;
  }

  /** Vault помечен как зеркало файлом `.obsidian/web-mirror.json`. */
  public isMirrorVault(vaultId: string): boolean {
    try {
      return this.isMirrorRoot(this.getVaultRoot(vaultId));
    } catch {
      return false;
    }
  }

  private isMirrorRoot(root: string): boolean {
    const cached = this.mirrorRoots.get(root);
    if (cached !== undefined) return cached;
    let mirror = false;
    try {
      const raw = fs.readFileSync(path.join(root, '.obsidian', MIRROR_FLAG_FILE), 'utf-8');
      mirror = (JSON.parse(raw) as { mirror?: unknown }).mirror === true;
    } catch {
      mirror = false;
    }
    this.mirrorRoots.set(root, mirror);
    return mirror;
  }

  /** Снапшот File Recovery; в зеркале история не ведётся. */
  private snapshot(root: string, rel: string, content: string, opts?: { force?: boolean }): void {
    if (this.isMirrorRoot(root)) return;
    this.recovery.recordSnapshot(root, rel, content, opts);
  }

  public getVaultRoot(vaultId: string): string {
    if (!vaultId || vaultId.includes('..') || vaultId.includes('/') || vaultId.includes('\\') || vaultId.startsWith('.')) {
      throw new Error('Invalid vault id');
    }
    const resolved = path.resolve(this.vaultsDir, vaultId);
    if (!resolved.startsWith(this.vaultsDir + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    if (!fs.existsSync(resolved)) {
      throw new Error(`Vault not found: ${vaultId}`);
    }
    return resolved;
  }

  public resolveSafePath(vaultId: string, relPath: string): string {
    const root = this.getVaultRoot(vaultId);
    const cleanRel = relPath.replace(/^\/+/, '').replace(/\\/g, '/');
    const resolved = path.resolve(root, cleanRel);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    const realRoot = fs.realpathSync(root);
    let checkPath = resolved;
    while (!fs.existsSync(checkPath)) {
      const parent = path.dirname(checkPath);
      if (parent === checkPath) break;
      checkPath = parent;
    }
    if (fs.existsSync(checkPath)) {
      const realTarget = fs.realpathSync(checkPath);
      if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
        throw new Error('Path traversal rejected');
      }
    }
    return resolved;
  }

  public listVaults(): VaultInfo[] {
    if (!fs.existsSync(this.vaultsDir)) return [];
    const entries = fs.readdirSync(this.vaultsDir, { withFileTypes: true });
    const vaults: VaultInfo[] = [];
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const vp = path.join(this.vaultsDir, ent.name);
      const stat = fs.statSync(vp);
      const cfg = this.readVaultConfigInternal(ent.name);
      const noteCount = this.countMarkdownFiles(vp);
      vaults.push({
        id: ent.name,
        name: (cfg.vaultName as string) || ent.name,
        noteCount,
        mtime: stat.mtimeMs,
        mirror: this.isMirrorVault(ent.name),
      });
    }
    return vaults.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }

  private countMarkdownFiles(dir: string): number {
    let count = 0;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.obsidian' || ent.name === '.trash' || ent.name === 'node_modules') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) count += this.countMarkdownFiles(full);
      else if (ent.name.endsWith('.md')) count++;
    }
    return count;
  }

  public createVault(name: string, opts: { mirror?: boolean } = {}): VaultInfo {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Vault name is required');
    const id = this.sanitizeVaultId(trimmed);
    const vp = path.join(this.vaultsDir, id);
    if (fs.existsSync(vp)) {
      throw new Error(`Vault already exists: ${id}`);
    }
    fs.mkdirSync(path.join(vp, '.obsidian', 'snippets'), { recursive: true });
    fs.mkdirSync(path.join(vp, 'Daily Notes'), { recursive: true });
    fs.mkdirSync(path.join(vp, 'Templates'), { recursive: true });
    fs.mkdirSync(path.join(vp, 'attachments'), { recursive: true });

    const cfg = this.defaultConfig(trimmed);
    fs.writeFileSync(path.join(vp, '.obsidian', 'config.json'), JSON.stringify(cfg, null, 2), 'utf-8');
    const mirror = opts.mirror === true;
    if (mirror) {
      fs.writeFileSync(path.join(vp, '.obsidian', MIRROR_FLAG_FILE), JSON.stringify({ mirror: true }, null, 2), 'utf-8');
    }
    this.mirrorRoots.clear();
    fs.writeFileSync(path.join(vp, '.obsidian', 'bookmarks.json'), JSON.stringify([], null, 2), 'utf-8');
    if (!mirror) fs.writeFileSync(
      path.join(vp, 'Начало.md'),
      `---\ntags: [welcome]\ncreated: ${new Date().toISOString().slice(0, 10)}\n---\n\n# ${trimmed}\n\nДобро пожаловать в новое хранилище!\n`,
      'utf-8'
    );
    return {
      id,
      name: trimmed,
      noteCount: mirror ? 0 : 1,
      mtime: Date.now(),
      mirror,
    };
  }

  public deleteVault(vaultId: string): void {
    const all = this.listVaults();
    if (all.length <= 1) {
      throw new Error('Нельзя удалить единственное хранилище');
    }
    const root = this.getVaultRoot(vaultId);
    fs.rmSync(root, { recursive: true, force: true });
  }

  private defaultConfig(vaultName: string): Record<string, unknown> {
    return {
      vaultName,
      theme: 'dark',
      cssTheme: '',
      accentColor: '#8b5cf6',
      fontSize: 16,
      readableLineLength: true,
      defaultViewMode: 'live',
      showLineNumbers: false,
      autoPairBrackets: true,
      useTrash: true,
      autoUpdateLinks: true,
      dailyNotesFolder: 'Daily Notes',
      dailyNotesFormat: 'YYYY-MM-DD',
      dailyNotesTemplate: 'Templates/Ежедневная заметка.md',
      templatesFolder: 'Templates',
      attachmentsFolder: 'attachments',
      uniqueNoteFolder: '',
      uniqueNoteFormat: 'YYYYMMDDHHmm',
      enabledSnippets: ['glass-cards.css'],
      corePlugins: {
        backlinks: true,
        outgoingLinks: true,
        outline: true,
        tags: true,
        graph: true,
        canvas: true,
        bases: true,
        dailyNotes: true,
        templates: true,
        bookmarks: true,
        properties: true,
        commandPalette: true,
        quickSwitcher: true,
        fileRecovery: true,
        workspaces: true,
        noteComposer: true,
        zkPrefixer: true,
        pagePreview: true,
        slashCommand: true,
        slides: true,
        audioRecorder: true,
        propertiesView: true,
      },
    };
  }

  private ensureStarterVault(): void {
    const vaults = this.listVaults();
    if (vaults.length > 0) return;

    const id = 'main-vault';
    const root = path.join(this.vaultsDir, id);
    const dirs = [
      '',
      '.obsidian',
      '.obsidian/snippets',
      'Проекты',
      'Заметки',
      'Daily Notes',
      'Templates',
      'attachments',
    ];
    for (const d of dirs) {
      fs.mkdirSync(path.join(root, d), { recursive: true });
    }

    const today = new Date().toISOString().slice(0, 10);

    const files: Record<string, string> = {
      '.obsidian/config.json': JSON.stringify(this.defaultConfig('Main Vault'), null, 2),
      '.obsidian/bookmarks.json': JSON.stringify(
        [
          { type: 'file', path: 'Добро пожаловать.md', title: 'Добро пожаловать' },
          { type: 'file', path: 'Карта идей.canvas', title: 'Карта идей' },
          { type: 'file', path: 'Трекер проектов.base', title: 'Трекер проектов' },
        ],
        null,
        2
      ),
      '.obsidian/snippets/glass-cards.css': `/* Пользовательский CSS-сниппет ObsidianWeb */\n.obsidian-callout {\n  backdrop-filter: blur(8px);\n}\n`,
      'Добро пожаловать.md': `---
title: Добро пожаловать в ObsidianWeb
status: active
priority: 1
rating: 5
tags: [obsidian, база-знаний, vps]
aliases: [Welcome, Главная]
created: ${today}
---

# Добро пожаловать в ObsidianWeb

Это ваше личное веб-хранилище знаний, полностью совместимое с форматом **Obsidian** (\`.md\`, \`[[вики-ссылки]]\`, YAML-свойства, \`.canvas\`, \`.base\`). Все файлы хранятся прямо на диске сервера и мгновенно синхронизируются между ПК и телефоном по WebSocket.

> [!tip] Быстрые клавиши
> - \`Ctrl + O\` — Быстрый переход к любой заметке
> - \`Ctrl + P\` — Палитра команд
> - \`Ctrl + F\` — Поиск по заметке
> - Переключите режим в правом верхнем углу: **Live Preview**, **Исходный код** или **Чтение**

## Основные возможности

1. **Граф связей и обратные ссылки:** перейдите в [[Zettelkasten и связи]] или откройте **Граф** на левой панели.
2. **Бесконечный Canvas:** откройте [[Карта идей.canvas]] для визуальных схем и досок.
3. **Базы данных (Bases):** откройте [[Трекер проектов.base]] для табличного управления проектами.
4. **Доступ 24/7 с VPS:** инструкция по запуску находится в [[Запуск VPS]].

## Задачи на сегодня
- [x] Поднять ObsidianWeb и открыть стартовое хранилище
- [ ] Изучить [[Markdown шпаргалка]] и панель Properties сверху
- [ ] Настроить пароль доступа для VPS в **Настройки → VPS и Синхронизация**

## Формулы (KaTeX) и диаграммы (Mermaid)

Энергия связи в графе: $E = \\sum_{i < j} w_{ij} \\cdot \\|\\mathbf{x}_i - \\mathbf{x}_j\\|^2$

\`\`\`mermaid
flowchart LR
  A[Браузер / Телефон PWA] <-->|WebSocket Sync| B[ObsidianWeb Server]
  B <-->|Чтение и запись| C[(Vault: .md / .canvas / .base)]
\`\`\`

## Встроенная заметка (Embed)
![[Zettelkasten и связи]]
`,
      'Проекты/Запуск VPS.md': `---
title: Запуск на VPS 24/7
status: in-progress
priority: 1
rating: 5
due: ${today}
tags: [vps, docker, проект]
---

# Запуск на VPS 24/7

Проект готов к круглосуточной работе на любом Linux VPS с Ubuntu/Debian.

> [!info] Два варианта развёртывания
> 1. **Docker + Caddy** (рекомендуется) — автоматический HTTPS-сертификат Let's Encrypt и WebSocket-прокси.
> 2. **Systemd + Nginx** — запуск напрямую на Node.js 22/24.

Связанные заметки: [[Архитектура знаний]], [[Добро пожаловать]].

- [x] Собрать сервер и веб-клиент с PWA
- [ ] Включить пароль в Настройках или \`.env\` (\`APP_PASSWORD\`)
- [ ] Привязать домен и запустить \`docker compose up -d\`
`,
      'Проекты/Архитектура знаний.md': `---
title: Архитектура базы знаний
status: done
priority: 2
rating: 4
due: ${today}
tags: [архитектура, проект, zettelkasten]
---

# Архитектура базы знаний

Каждая заметка — это обычный текстовый файл Markdown с YAML-шапкой.
При переименовании заметки все \`[[ссылки]]\` во всех файлах автоматически обновляются!

Смотрите также: [[Zettelkasten и связи]], [[Идеи и задачи]].

#архитектура/система
`,
      'Проекты/Идеи и задачи.md': `---
title: Идеи и задачи
status: backlog
priority: 3
rating: 4
due: ${today}
tags: [идеи, проект]
---

# Идеи и задачи

Здесь можно тестировать **непривязанные упоминания** (Unlinked Mentions):
Например, в тексте упомянуты слова Запуск VPS или Markdown шпаргалка без квадратных скобок — посмотрите правую панель **Обратные ссылки**, чтобы связать их в один клик!

- [ ] Протестировать редактирование ячеек в [[Трекер проектов.base]]
- [ ] Добавить новую карточку на [[Карта идей.canvas]]
`,
      'Заметки/Zettelkasten и связи.md': `---
title: Zettelkasten и связи
status: active
priority: 2
tags: [zettelkasten, методология]
---

# Zettelkasten и связи

Атомарные заметки соединяются друг с другом через [[Добро пожаловать]] и [[Архитектура знаний]].
Используйте вложенные теги вида #методология/zettelkasten для структурирования дерева тегов в правой панели.
`,
      'Заметки/Markdown шпаргалка.md': `---
title: Markdown шпаргалка
status: reference
priority: 3
tags: [справка, markdown]
---

# Markdown шпаргалка

- **Жирный текст**, *курсив*, ~~зачёркнутый~~, ==выделенный маркер==
- Ссылки: \`[[Имя заметки]]\`, \`[[Имя заметки|Алиас]]\`, \`![[Встраивание]]\`
- Теги: #справка #obsidian/форматирование
- Код с подсветкой:

\`\`\`typescript
export function greet(name: string): string {
  return \`Привет, \${name}!\`;
}
\`\`\`

> [!warning] Блок предупреждения
> Вы можете сворачивать Callout-блоки с помощью значка \`-\` или \`+\` после типа: \`> [!note]-\`.
`,
      [`Daily Notes/${today}.md`]: `---
title: Ежедневная заметка ${today}
tags: [daily]
created: ${today}
---

# ${today}

## План дня
- [ ] Проверить новые идеи в [[Идеи и задачи]]
- [ ] Обновить статус в [[Трекер проектов.base]]

## Быстрые мысли
Сегодня запущен собственный веб-аналог Obsidian с синхронизацией через VPS.
`,
      'Templates/Ежедневная заметка.md': `---
tags: [daily]
created: {{date}}
---

# {{title}}

## Главные задачи
- [ ] 

## Заметки дня ({{time}})
`,
      'Templates/Заметка проекта.md': `---
title: {{title}}
status: backlog
priority: 2
rating: 3
due: {{date}}
tags: [проект]
---

# {{title}}

## Цель проекта

## Шаги
- [ ] 
`,
      'Карта идей.canvas': JSON.stringify(
        {
          nodes: [
            {
              id: 'grp-1',
              type: 'group',
              x: -40,
              y: -50,
              width: 920,
              height: 500,
              label: 'Архитектура ObsidianWeb',
              color: '6',
            },
            {
              id: 'n-welcome',
              type: 'file',
              file: 'Добро пожаловать.md',
              x: 20,
              y: 40,
              width: 280,
              height: 150,
              color: '5',
            },
            {
              id: 'n-core',
              type: 'text',
              text: '### Ядро знаний\n- Live Preview (CodeMirror 6)\n- [[Zettelkasten и связи]]\n- Обратные ссылки + Граф',
              x: 360,
              y: 30,
              width: 270,
              height: 160,
              color: '4',
            },
            {
              id: 'n-vps',
              type: 'file',
              file: 'Проекты/Запуск VPS.md',
              x: 360,
              y: 250,
              width: 270,
              height: 150,
              color: '3',
            },
            {
              id: 'n-base',
              type: 'text',
              text: '### Продвинутые виды\n- **Canvas** (JSON Canvas 1.0)\n- **Bases** (Таблицы и карточки)\n- **PWA** для телефона',
              x: 680,
              y: 130,
              width: 260,
              height: 160,
              color: '2',
            },
          ],
          edges: [
            {
              id: 'e-1',
              fromNode: 'n-welcome',
              fromSide: 'right',
              toNode: 'n-core',
              toSide: 'left',
              label: 'знания',
              color: '5',
            },
            {
              id: 'e-2',
              fromNode: 'n-welcome',
              fromSide: 'bottom',
              toNode: 'n-vps',
              toSide: 'left',
              label: 'хостинг 24/7',
              color: '3',
            },
            {
              id: 'e-3',
              fromNode: 'n-core',
              fromSide: 'right',
              toNode: 'n-base',
              toSide: 'left',
              label: 'визуализация',
              color: '4',
            },
          ],
        },
        null,
        2
      ),
      'Трекер проектов.base': JSON.stringify(
        {
          name: 'Трекер проектов',
          sourceFolder: 'Проекты',
          sourceTag: '',
          viewMode: 'table',
          columns: ['title', 'status', 'priority', 'rating', 'due', 'tags'],
          sortBy: 'priority',
          sortDir: 'asc',
          filters: [],
        },
        null,
        2
      ),
    };

    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(root, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf-8');
    }
  }

  private readJsonSafe(vaultId: string, rel: string): Record<string, unknown> | null {
    try {
      const p = this.resolveSafePath(vaultId, rel);
      if (!fs.existsSync(p)) return null;
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  private mergeWriteJson(vaultId: string, rel: string, patch: Record<string, unknown>): void {
    const existing = this.readJsonSafe(vaultId, rel) || {};
    const next = { ...existing, ...patch };
    const p = this.resolveSafePath(vaultId, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(next, null, 2), 'utf-8');
  }

  private static readonly CORE_PLUGIN_NATIVE_MAP: Array<[string, string]> = [
    ['backlinks', 'backlink'],
    ['outgoingLinks', 'outgoing-link'],
    ['outline', 'outline'],
    ['tags', 'tag-pane'],
    ['graph', 'graph'],
    ['canvas', 'canvas'],
    ['bases', 'bases'],
    ['dailyNotes', 'daily-notes'],
    ['templates', 'templates'],
    ['bookmarks', 'bookmarks'],
    ['properties', 'properties'],
    ['commandPalette', 'command-palette'],
    ['quickSwitcher', 'switcher'],
    ['fileRecovery', 'file-recovery'],
    ['workspaces', 'workspaces'],
    ['noteComposer', 'note-composer'],
    ['zkPrefixer', 'zk-prefixer'],
    ['pagePreview', 'page-preview'],
    ['slashCommand', 'slash-command'],
    ['slides', 'slides'],
    ['audioRecorder', 'audio-recorder'],
  ];

  public readVaultConfigInternal(vaultId: string): Record<string, unknown> {
    const base = this.defaultConfig(vaultId);
    const legacy = this.readJsonSafe(vaultId, '.obsidian/config.json') || {};
    const merged: Record<string, unknown> = {
      ...base,
      ...legacy,
      corePlugins: {
        ...((base.corePlugins as Record<string, boolean>) || {}),
        ...((legacy.corePlugins as Record<string, boolean>) || {}),
      },
    };

    // Overlay desktop Obsidian native .obsidian/ split configs when present
    const appJson = this.readJsonSafe(vaultId, '.obsidian/app.json');
    if (appJson) {
      if (typeof appJson.alwaysUpdateLinks === 'boolean') merged.autoUpdateLinks = appJson.alwaysUpdateLinks;
      if (typeof appJson.attachmentFolderPath === 'string') merged.attachmentsFolder = appJson.attachmentFolderPath;
      if (typeof appJson.readableLineLength === 'boolean') merged.readableLineLength = appJson.readableLineLength;
      if (typeof appJson.showLineNumber === 'boolean') merged.showLineNumbers = appJson.showLineNumber;
      if (typeof appJson.autoPairBrackets === 'boolean') merged.autoPairBrackets = appJson.autoPairBrackets;
      if (appJson.trashOption === 'none') merged.useTrash = false;
      else if (appJson.trashOption === 'local' || appJson.trashOption === 'system') merged.useTrash = true;
      if (appJson.defaultViewMode === 'preview') merged.defaultViewMode = 'reading';
      else if (appJson.defaultViewMode === 'source' && appJson.livePreview === false) merged.defaultViewMode = 'source';
      else if (appJson.livePreview === true) merged.defaultViewMode = 'live';
    }

    const appearance = this.readJsonSafe(vaultId, '.obsidian/appearance.json');
    if (appearance) {
      if (appearance.theme === 'moonstone') merged.theme = 'light';
      else if (appearance.theme === 'obsidian') merged.theme = 'dark';
      if (typeof appearance.accentColor === 'string' && appearance.accentColor) {
        merged.accentColor = appearance.accentColor;
      }
      if (typeof appearance.baseFontSize === 'number') merged.fontSize = appearance.baseFontSize;
      if (typeof appearance.cssTheme === 'string') merged.cssTheme = appearance.cssTheme;
      if (Array.isArray(appearance.enabledCssSnippets)) {
        merged.enabledSnippets = (appearance.enabledCssSnippets as unknown[])
          .filter((x): x is string => typeof x === 'string')
          .map((s) => (s.endsWith('.css') ? s : `${s}.css`));
      }
    }

    const nativePlugins = this.readJsonSafe(vaultId, '.obsidian/core-plugins.json');
    if (nativePlugins) {
      const cp = { ...((merged.corePlugins as Record<string, boolean>) || {}) };
      for (const [webKey, obsKey] of VaultService.CORE_PLUGIN_NATIVE_MAP) {
        if (typeof nativePlugins[obsKey] === 'boolean') {
          cp[webKey] = nativePlugins[obsKey] as boolean;
        }
      }
      merged.corePlugins = cp;
    }

    const daily = this.readJsonSafe(vaultId, '.obsidian/daily-notes.json');
    if (daily) {
      if (typeof daily.folder === 'string') merged.dailyNotesFolder = daily.folder;
      if (typeof daily.format === 'string') merged.dailyNotesFormat = daily.format;
      if (typeof daily.template === 'string') merged.dailyNotesTemplate = daily.template;
    }

    const templates = this.readJsonSafe(vaultId, '.obsidian/templates.json');
    if (templates && typeof templates.folder === 'string') {
      merged.templatesFolder = templates.folder;
    }

    const zk = this.readJsonSafe(vaultId, '.obsidian/zk-prefixer.json');
    if (zk) {
      if (typeof zk.folder === 'string') merged.uniqueNoteFolder = zk.folder;
      if (typeof zk.format === 'string') merged.uniqueNoteFormat = zk.format;
    }

    return merged;
  }

  public getVaultConfig(vaultId: string): Record<string, unknown> {
    return this.readVaultConfigInternal(vaultId);
  }

  public saveVaultConfig(vaultId: string, config: Record<string, unknown>): Record<string, unknown> {
    const p = this.resolveSafePath(vaultId, '.obsidian/config.json');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const current = this.readVaultConfigInternal(vaultId);
    const merged: Record<string, unknown> = {
      ...current,
      ...config,
      corePlugins: {
        ...((current.corePlugins as Record<string, boolean>) || {}),
        ...((config.corePlugins as Record<string, boolean>) || {}),
      },
    };
    fs.writeFileSync(p, JSON.stringify(merged, null, 2), 'utf-8');

    // Sync to native desktop Obsidian .obsidian/*.json files (preserving unknown desktop keys)
    this.mergeWriteJson(vaultId, '.obsidian/app.json', {
      alwaysUpdateLinks: Boolean(merged.autoUpdateLinks ?? true),
      attachmentFolderPath: String(merged.attachmentsFolder ?? 'attachments'),
      readableLineLength: Boolean(merged.readableLineLength ?? true),
      showLineNumber: Boolean(merged.showLineNumbers ?? false),
      autoPairBrackets: Boolean(merged.autoPairBrackets ?? true),
      trashOption: merged.useTrash === false ? 'none' : 'local',
      defaultViewMode: merged.defaultViewMode === 'reading' ? 'preview' : 'source',
      livePreview: merged.defaultViewMode !== 'source',
    });

    const enabledSnippets = Array.isArray(merged.enabledSnippets)
      ? (merged.enabledSnippets as string[]).map((s) => s.replace(/\.css$/i, ''))
      : [];
    this.mergeWriteJson(vaultId, '.obsidian/appearance.json', {
      theme: merged.theme === 'light' ? 'moonstone' : 'obsidian',
      accentColor: String(merged.accentColor || '#8b5cf6'),
      baseFontSize: Number(merged.fontSize || 16),
      cssTheme: String(merged.cssTheme || ''),
      enabledCssSnippets: enabledSnippets,
    });

    const cp = (merged.corePlugins as Record<string, boolean>) || {};
    const nativeCorePatch: Record<string, boolean> = {};
    for (const [webKey, obsKey] of VaultService.CORE_PLUGIN_NATIVE_MAP) {
      if (typeof cp[webKey] === 'boolean') nativeCorePatch[obsKey] = cp[webKey];
    }
    this.mergeWriteJson(vaultId, '.obsidian/core-plugins.json', nativeCorePatch);

    this.mergeWriteJson(vaultId, '.obsidian/daily-notes.json', {
      folder: String(merged.dailyNotesFolder ?? 'Daily Notes'),
      format: String(merged.dailyNotesFormat ?? 'YYYY-MM-DD'),
      template: String(merged.dailyNotesTemplate ?? ''),
    });

    this.mergeWriteJson(vaultId, '.obsidian/templates.json', {
      folder: String(merged.templatesFolder ?? 'Templates'),
    });

    this.mergeWriteJson(vaultId, '.obsidian/zk-prefixer.json', {
      folder: String(merged.uniqueNoteFolder ?? ''),
      format: String(merged.uniqueNoteFormat ?? 'YYYYMMDDHHmm'),
    });

    return merged;
  }

  public getBookmarks(vaultId: string): unknown[] {
    try {
      const p = this.resolveSafePath(vaultId, '.obsidian/bookmarks.json');
      if (!fs.existsSync(p)) return [];
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as unknown;
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
        return (parsed as { items: unknown[] }).items;
      }
      return [];
    } catch {
      return [];
    }
  }

  public saveBookmarks(vaultId: string, bookmarks: unknown[]): unknown[] {
    const p = this.resolveSafePath(vaultId, '.obsidian/bookmarks.json');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    // Desktop Obsidian 1.15.1 format: { items: [...] }
    fs.writeFileSync(p, JSON.stringify({ items: bookmarks }, null, 2), 'utf-8');
    return bookmarks;
  }

  private readSnippetDir(dir: string, into: Map<string, string>): void {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isFile() && ent.name.endsWith('.css')) {
        into.set(ent.name, fs.readFileSync(path.join(dir, ent.name), 'utf-8'));
      }
    }
  }

  private checkCssName(name: string, what: string): void {
    if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || name.includes('\0')) {
      throw new Error(`Invalid ${what} name`);
    }
  }

  /** Shared library snippets plus any legacy snippets stored inside the vault (vault copy wins). */
  public listSnippets(vaultId: string): Array<{ name: string; content: string }> {
    const map = new Map<string, string>();
    this.readSnippetDir(path.join(this.libraryDir, 'snippets'), map);
    this.readSnippetDir(this.resolveSafePath(vaultId, '.obsidian/snippets'), map);
    return [...map.entries()]
      .map(([name, content]) => ({ name, content }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  public saveSnippet(vaultId: string, name: string, content: string): void {
    const safeName = name.endsWith('.css') ? name : `${name}.css`;
    this.checkCssName(safeName, 'snippet');
    const legacy = this.resolveSafePath(vaultId, `.obsidian/snippets/${safeName}`);
    if (fs.existsSync(legacy)) fs.writeFileSync(legacy, content, 'utf-8');
    fs.mkdirSync(path.join(this.libraryDir, 'snippets'), { recursive: true });
    fs.writeFileSync(path.join(this.libraryDir, 'snippets', safeName), content, 'utf-8');
  }

  public deleteSnippet(vaultId: string, name: string): void {
    this.checkCssName(name, 'snippet');
    const lib = path.join(this.libraryDir, 'snippets', name);
    if (fs.existsSync(lib)) fs.unlinkSync(lib);
    const legacy = this.resolveSafePath(vaultId, `.obsidian/snippets/${name}`);
    if (fs.existsSync(legacy)) fs.unlinkSync(legacy);
  }

  public getTree(vaultId: string): FileTreeNode[] {
    const root = this.getVaultRoot(vaultId);
    const walk = (dir: string, relBase: string): FileTreeNode[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const folders: FileTreeNode[] = [];
      const files: FileTreeNode[] = [];

      for (const ent of entries) {
        if (ent.name === '.obsidian' || ent.name === '.trash' || ent.name === '.DS_Store') continue;
        const full = path.join(dir, ent.name);
        const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
        const stat = fs.statSync(full);
        if (ent.isDirectory()) {
          folders.push({
            name: ent.name,
            path: rel,
            type: 'folder',
            mtime: stat.mtimeMs,
            children: walk(full, rel),
          });
        } else {
          files.push({
            name: ent.name,
            path: rel,
            type: 'file',
            ext: path.extname(ent.name).toLowerCase(),
            mtime: stat.mtimeMs,
            size: stat.size,
          });
        }
      }

      folders.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      files.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      return [...folders, ...files];
    };

    return walk(root, '');
  }

  public readFile(vaultId: string, relPath: string): {
    path: string;
    content: string;
    properties: Record<string, unknown>;
    body: string;
    mtime: number;
    size: number;
  } {
    const full = this.resolveSafePath(vaultId, relPath);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      throw new Error(`File not found: ${relPath}`);
    }
    const stat = fs.statSync(full);
    const content = this.stripBom(fs.readFileSync(full, 'utf-8'));
    let properties: Record<string, unknown> = {};
    let body = content;
    if (relPath.endsWith('.md')) {
      try {
        const parsed = matter(content);
        properties = this.normalizeProperties(parsed.data as Record<string, unknown>);
        body = parsed.content;
      } catch {
        // invalid YAML frontmatter stays raw
      }
    }
    return {
      path: this.toPosix(relPath.replace(/^\/+/, '')),
      content,
      properties,
      body,
      mtime: stat.mtimeMs,
      size: stat.size,
    };
  }

  public writeFile(
    vaultId: string,
    relPath: string,
    content: string,
    options?: { baseMtime?: number; onConflict?: 'copy' | 'error' }
  ): { path: string; mtime: number; size: number; conflictCopy?: boolean; originalPath?: string } {
    const root = this.getVaultRoot(vaultId);
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    const full = this.resolveSafePath(vaultId, cleanRel);
    const cleanContent = this.stripBom(content);
    let prev: string | null = null;
    let existingMtime = 0;

    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      try {
        const existingStat = fs.statSync(full);
        existingMtime = existingStat.mtimeMs;
        prev = this.stripBom(fs.readFileSync(full, 'utf-8'));
      } catch {
        // ignore read error during snapshot/conflict check
      }
    }

    if (
      options?.baseMtime &&
      options.baseMtime > 0 &&
      prev !== null &&
      existingMtime > options.baseMtime + 1500 &&
      prev !== cleanContent
    ) {
      this.snapshot(root, cleanRel, prev, { force: true });
      if (options.onConflict === 'copy') {
        const dir = path.posix.dirname(cleanRel);
        const ext = path.posix.extname(cleanRel);
        const stem = path.posix.basename(cleanRel, ext);
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
        let conflictRel = dir === '.' ? `${stem} (conflict ${stamp})${ext}` : `${dir}/${stem} (conflict ${stamp})${ext}`;
        let idx = 2;
        while (fs.existsSync(this.resolveSafePath(vaultId, conflictRel))) {
          conflictRel =
            dir === '.' ? `${stem} (conflict ${stamp} ${idx})${ext}` : `${dir}/${stem} (conflict ${stamp} ${idx})${ext}`;
          idx += 1;
        }
        const conflictFull = this.resolveSafePath(vaultId, conflictRel);
        fs.mkdirSync(path.dirname(conflictFull), { recursive: true });
        fs.writeFileSync(conflictFull, cleanContent, 'utf-8');
        this.snapshot(root, conflictRel, cleanContent);
        const cStat = fs.statSync(conflictFull);
        return {
          path: conflictRel,
          mtime: cStat.mtimeMs,
          size: cStat.size,
          conflictCopy: true,
          originalPath: cleanRel,
        };
      }
      const conflictErr = new Error('Conflict: file was modified on another device') as Error & {
        statusCode?: number;
        serverMtime?: number;
        serverContent?: string;
      };
      conflictErr.statusCode = 409;
      conflictErr.serverMtime = existingMtime;
      conflictErr.serverContent = prev;
      throw conflictErr;
    }

    // Capture prior version before overwrite if file existed, then snapshot current
    if (prev !== null && prev !== cleanContent) {
      this.snapshot(root, cleanRel, prev);
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, cleanContent, 'utf-8');
    this.snapshot(root, cleanRel, cleanContent);
    const stat = fs.statSync(full);
    return {
      path: cleanRel,
      mtime: stat.mtimeMs,
      size: stat.size,
    };
  }

  public createFolder(vaultId: string, relPath: string): void {
    const full = this.resolveSafePath(vaultId, relPath);
    fs.mkdirSync(full, { recursive: true });
  }

  public deletePath(vaultId: string, relPath: string): void {
    const root = this.getVaultRoot(vaultId);
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    const full = this.resolveSafePath(vaultId, cleanRel);
    if (!fs.existsSync(full)) return;

    // Зеркало пересобирается из источника: удаление окончательное, без корзины и снапшота.
    if (this.isMirrorRoot(root)) {
      fs.rmSync(full, { recursive: true, force: true });
      return;
    }

    // Force-capture final File Recovery snapshot before deleting a text note
    if (fs.statSync(full).isFile()) {
      try {
        const prev = this.stripBom(fs.readFileSync(full, 'utf-8'));
        this.snapshot(root, cleanRel, prev, { force: true });
      } catch {
        // ignore binary/unreadable
      }
    }

    const cfg = this.readVaultConfigInternal(vaultId);
    if (cfg.useTrash !== false) {
      // Obsidian 1.15.1 `.trash` collision numbering (app.js @ 0x5f185): name.ext, name 2.ext, name 3.ext
      const trashDir = this.resolveSafePath(vaultId, '.trash');
      fs.mkdirSync(trashDir, { recursive: true });
      const ext = path.extname(full);
      const base = path.basename(full, ext);
      let candidate = path.join(trashDir, `${base}${ext}`);
      let counter = 1;
      while (fs.existsSync(candidate)) {
        counter += 1;
        candidate = path.join(trashDir, `${base} ${counter}${ext}`);
      }
      fs.renameSync(full, candidate);
    } else {
      fs.rmSync(full, { recursive: true, force: true });
    }
    // Remove deleted file/folder from bookmarks
    const bms = this.getBookmarks(vaultId) as Array<{ type?: string; path?: string }>;
    const filtered = bms.filter(
      (b) => !(b.type === 'file' && b.path && (b.path === cleanRel || b.path.startsWith(`${cleanRel}/`)))
    );
    if (filtered.length !== bms.length) {
      this.saveBookmarks(vaultId, filtered);
    }
  }

  public duplicateFile(vaultId: string, relPath: string): string {
    const full = this.resolveSafePath(vaultId, relPath);
    if (!fs.existsSync(full)) throw new Error('File not found');
    const dir = path.posix.dirname(relPath);
    const ext = path.posix.extname(relPath);
    const base = path.posix.basename(relPath, ext);
    let idx = 1;
    let candidate = dir === '.' ? `${base} ${idx}${ext}` : `${dir}/${base} ${idx}${ext}`;
    while (fs.existsSync(this.resolveSafePath(vaultId, candidate))) {
      idx++;
      candidate = dir === '.' ? `${base} ${idx}${ext}` : `${dir}/${base} ${idx}${ext}`;
    }
    fs.copyFileSync(full, this.resolveSafePath(vaultId, candidate));
    return candidate;
  }

  public renamePath(
    vaultId: string,
    oldRel: string,
    newRel: string,
    updateLinks = true
  ): { updatedFiles: string[] } {
    const oldNorm = this.toPosix(oldRel.replace(/^\/+/, ''));
    const newNorm = this.toPosix(newRel.replace(/^\/+/, ''));
    if (oldNorm === newNorm) return { updatedFiles: [] };
    const oldFull = this.resolveSafePath(vaultId, oldNorm);
    const newFull = this.resolveSafePath(vaultId, newNorm);
    if (!fs.existsSync(oldFull)) throw new Error(`Not found: ${oldNorm}`);
    const isCaseOnlyRename = oldFull.toLowerCase() === newFull.toLowerCase();
    if (!isCaseOnlyRename && fs.existsSync(newFull)) {
      throw new Error(`Target already exists: ${newNorm}`);
    }

    fs.mkdirSync(path.dirname(newFull), { recursive: true });
    const isDir = fs.statSync(oldFull).isDirectory();
    const root = this.getVaultRoot(vaultId);
    const oldNotes: NoteMeta[] = [];
    if (updateLinks && !isDir) {
      for (const f of this.collectAllFiles(root, '')) {
        const ext = path.posix.extname(f).toLowerCase();
        if (['.md', '.canvas', '.base'].includes(ext)) {
          oldNotes.push(this.extractNoteMeta(root, f));
        }
      }
    }
    if (isCaseOnlyRename) {
      const tempFull = `${oldFull}.__rename_tmp_${Date.now()}`;
      fs.renameSync(oldFull, tempFull);
      fs.renameSync(tempFull, newFull);
    } else {
      fs.renameSync(oldFull, newFull);
    }

    // Update bookmarks pointing to renamed file or folder
    const bms = this.getBookmarks(vaultId) as Array<{ type?: string; path?: string; title?: string }>;
    let bmChanged = false;
    const nextBms = bms.map((b) => {
      if (b.type !== 'file' || !b.path) return b;
      if (b.path === oldNorm) {
        bmChanged = true;
        return {
          ...b,
          path: newNorm,
          title: path.posix.basename(newNorm).replace(/\.md$/i, ''),
        };
      }
      if (isDir && b.path.startsWith(`${oldNorm}/`)) {
        bmChanged = true;
        return {
          ...b,
          path: `${newNorm}${b.path.slice(oldNorm.length)}`,
        };
      }
      return b;
    });
    if (bmChanged) {
      this.saveBookmarks(vaultId, nextBms);
    }

    const updatedFiles: string[] = [];
    const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    if (updateLinks && isDir) {
      const allFiles = this.collectAllFiles(root, '');
      const folderRe = new RegExp(`(!?\\[\\[)${escapeRe(oldNorm)}/([^\\]]+\\]\\])`, 'g');
      const mdFolderRe = new RegExp(`(!?\\[[^\\]\\r\\n]*\\]\\()(?:\\./)?${escapeRe(oldNorm)}/([^)\\r\\n]+\\))`, 'g');
      for (const f of allFiles) {
        if (f.endsWith('.md')) {
          const fp = path.join(root, f);
          const content = fs.readFileSync(fp, 'utf-8');
          const next = this.replaceOutsideCodeFences(content, (line) =>
            line
              .replace(folderRe, (_m, p1: string, p2: string) => `${p1}${newNorm}/${p2}`)
              .replace(mdFolderRe, (_m, p1: string, p2: string) => `${p1}${newNorm}/${p2}`)
          );
          if (next !== content) {
            fs.writeFileSync(fp, next, 'utf-8');
            updatedFiles.push(f);
          }
        } else if (f.endsWith('.canvas')) {
          const fp = path.join(root, f);
          const content = fs.readFileSync(fp, 'utf-8');
          try {
            const canvas = JSON.parse(content) as { nodes?: Array<{ type?: string; file?: string; text?: string }> };
            let changed = false;
            for (const n of canvas.nodes || []) {
              if (n.type === 'file' && n.file && n.file.startsWith(`${oldNorm}/`)) {
                n.file = `${newNorm}${n.file.slice(oldNorm.length)}`;
                changed = true;
              } else if (n.type === 'text' && typeof n.text === 'string') {
                const nextText = this.replaceOutsideCodeFences(n.text, (line) =>
                  line.replace(folderRe, (_m, p1: string, p2: string) => `${p1}${newNorm}/${p2}`)
                );
                if (nextText !== n.text) {
                  n.text = nextText;
                  changed = true;
                }
              }
            }
            if (changed) {
              fs.writeFileSync(fp, JSON.stringify(canvas, null, 2), 'utf-8');
              updatedFiles.push(f);
            }
          } catch {
            // skip invalid json
          }
        }
      }
    } else if (updateLinks && !isDir) {
      const oldTitle = path.posix.basename(oldNorm, path.posix.extname(oldNorm));
      const newTitle = path.posix.basename(newNorm, path.posix.extname(newNorm));
      const oldNoExt = oldNorm.replace(/\.md$/i, '');
      const newNoExt = newNorm.replace(/\.md$/i, '');

      if (oldTitle !== newTitle || oldNoExt !== newNoExt) {
        const allFiles = this.collectAllFiles(root, '');
        const wikiRe = /(!?\[\[)([^\]|#\r\n]+)((?:#[^\]|]+)?(?:\|[^\]]+)?\]\])/g;
        const mdLinkRe = /(!?\[[^\]\r\n]*\]\()([^)#\r\n]+)((?:#[^)\r\n]*)?\))/g;

        const rewriteWikiLine = (line: string, sourceRel: string): string =>
          line.replace(wikiRe, (full, p1: string, targetRaw: string, p3: string) => {
            const resolved = this.resolveWikiTarget(oldNotes, targetRaw, sourceRel);
            if (!resolved || resolved.path !== oldNorm) return full;
            const cleanT = targetRaw.trim().replace(/^\/+/, '');
            const isExplicitPath = cleanT.includes('/');
            const wantsExt = /\.md$/i.test(cleanT);
            const replacement = isExplicitPath
              ? wantsExt
                ? newNorm
                : newNoExt
              : wantsExt && path.posix.extname(newNorm)
                ? path.posix.basename(newNorm)
                : newTitle;
            return `${p1}${replacement}${p3}`;
          });

        const rewriteMdLinkLine = (line: string, sourceRel: string): string =>
          line.replace(mdLinkRe, (full, p1: string, hrefRaw: string, p3: string) => {
            const trimmed = hrefRaw.trim();
            if (!trimmed || /^[a-z]+:/i.test(trimmed)) return full;
            let decoded = trimmed;
            try {
              decoded = decodeURI(trimmed);
            } catch {
              // keep raw
            }
            const resolved = this.resolveWikiTarget(oldNotes, decoded, sourceRel);
            if (!resolved || resolved.path !== oldNorm) return full;
            const replacement = encodeURI(newNorm);
            return `${p1}${replacement}${p3}`;
          });

        for (const f of allFiles) {
          if (f.endsWith('.md')) {
            const fp = path.join(root, f);
            const content = fs.readFileSync(fp, 'utf-8');
            const next = this.replaceOutsideCodeFences(content, (line) =>
              rewriteMdLinkLine(rewriteWikiLine(line, f), f)
            );
            if (next !== content) {
              fs.writeFileSync(fp, next, 'utf-8');
              updatedFiles.push(f);
            }
          } else if (f.endsWith('.canvas')) {
            const fp = path.join(root, f);
            const content = fs.readFileSync(fp, 'utf-8');
            try {
              const canvas = JSON.parse(content) as { nodes?: Array<{ type?: string; file?: string; text?: string }> };
              let changed = false;
              for (const n of canvas.nodes || []) {
                if (n.type === 'file' && n.file === oldNorm) {
                  n.file = newNorm;
                  changed = true;
                } else if (n.type === 'text' && typeof n.text === 'string') {
                  const nextText = this.replaceOutsideCodeFences(n.text, (line) =>
                    rewriteMdLinkLine(rewriteWikiLine(line, f), f)
                  );
                  if (nextText !== n.text) {
                    n.text = nextText;
                    changed = true;
                  }
                }
              }
              if (changed) {
                fs.writeFileSync(fp, JSON.stringify(canvas, null, 2), 'utf-8');
                updatedFiles.push(f);
              }
            } catch {
              // skip invalid json
            }
          }
        }
      }
    }
    return { updatedFiles };
  }

  private collectAllFiles(dir: string, relBase: string): string[] {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.obsidian' || ent.name === '.trash' || ent.name === '.DS_Store') continue;
      const full = path.join(dir, ent.name);
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        out.push(...this.collectAllFiles(full, rel));
      } else {
        out.push(rel);
      }
    }
    return out;
  }

  private extractNoteMeta(root: string, relPath: string): NoteMeta {
    const full = path.join(root, relPath);
    const stat = fs.statSync(full);
    const ext = path.posix.extname(relPath).toLowerCase();
    const name = path.posix.basename(relPath);
    const baseTitle = path.posix.basename(relPath, ext);
    const folder = path.posix.dirname(relPath) === '.' ? '' : path.posix.dirname(relPath);

    let properties: Record<string, unknown> = {};
    let body = '';
    let frontmatterOffset = 0;
    if (ext === '.md') {
      const raw = this.stripBom(fs.readFileSync(full, 'utf-8'));
      frontmatterOffset = this.getFrontmatterLineOffset(raw);
      try {
        const parsed = matter(raw);
        properties = this.normalizeProperties(parsed.data as Record<string, unknown>);
        body = parsed.content;
      } catch {
        body = raw;
        frontmatterOffset = 0;
      }
    }

    const tagsSet = new Set<string>();
    const propTags = properties.tags ?? properties.tag;
    if (Array.isArray(propTags)) {
      for (const t of propTags) {
        if (typeof t === 'string' && t.trim()) tagsSet.add(t.replace(/^#/, '').trim());
      }
    } else if (typeof propTags === 'string') {
      for (const t of propTags.split(/[,\s]+/)) {
        if (t.trim()) tagsSet.add(t.replace(/^#/, '').trim());
      }
    }

    const aliases: string[] = [];
    const propAliases = properties.aliases ?? properties.alias;
    if (Array.isArray(propAliases)) {
      for (const a of propAliases) {
        if (typeof a === 'string' && a.trim()) aliases.push(a.trim());
      }
    } else if (typeof propAliases === 'string' && propAliases.trim()) {
      aliases.push(propAliases.trim());
    }

    const headings: HeadingInfo[] = [];
    const linksSet = new Set<string>();
    const embedsSet = new Set<string>();
    const frontmatterLinks = this.extractFrontmatterWikilinks(properties);
    for (const fl of frontmatterLinks) linksSet.add(fl);
    const blocks: BlockInfo[] = [];
    const footnotesSet = new Set<string>();
    let totalTasks = 0;
    let completedTasks = 0;

    if (ext === '.md') {
      const lines = body.split(/\r?\n/);
      let fenceChar: string | null = null;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const fm = /^(`{3,}|~{3,})/.exec(line.trim());
        if (fm) {
          if (!fenceChar) fenceChar = fm[1][0];
          else if (fm[1][0] === fenceChar) fenceChar = null;
          continue;
        }
        if (fenceChar) continue;

        const lineNumber = i + 1 + frontmatterOffset;
        const masked = this.maskInlineCode(line);

        const hm = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
        if (hm) {
          const cleanH = hm[2].replace(/\s+\^[A-Za-z0-9-]+\s*$/, '').trim();
          headings.push({ level: hm[1].length, text: cleanH, line: lineNumber });
        }

        // Block IDs `^block-id` at end of line
        const bm = /(?:^|\s)\^([A-Za-z0-9-]+)\s*$/.exec(masked);
        if (bm) {
          blocks.push({ id: bm[1], line: lineNumber });
        }

        // Footnote definitions `[^id]:`
        const fnm = /^\[\^([^\]\s]+)\]:/.exec(line);
        if (fnm) {
          footnotesSet.add(fnm[1]);
        }

        // Tasks `- [ ]` / `- [x]`
        const taskm = /^\s*(?:[-*+]|\d+[.)])\s+\[(.)\]\s+/.exec(line);
        if (taskm) {
          totalTasks++;
          if (taskm[1] !== ' ') completedTasks++;
        }

        // Wikilinks & Embeds `[[...]]` / `![[...]]` (outside inline code)
        const linkRe = /(!?)\[\[([^\[\]\r\n]+)\]\]/g;
        let lm: RegExpExecArray | null;
        while ((lm = linkRe.exec(masked)) !== null) {
          const isEmbed = lm[1] === '!';
          const rawTarget = lm[2].split('|')[0].split('#')[0].trim();
          if (rawTarget) {
            if (isEmbed) embedsSet.add(rawTarget);
            linksSet.add(rawTarget);
          }
        }

        // Internal Markdown links `[label](target.md)` / `![alt](img.png)` (matching worker.js)
        const mdLinkRe = /(!?)\[([^\]\r\n]*)\]\(([^)\r\n]+)\)/g;
        let mm: RegExpExecArray | null;
        while ((mm = mdLinkRe.exec(masked)) !== null) {
          const rawHref = mm[3].trim().replace(/^<|>$/g, '').split(/\s+"/)[0];
          const isInternal = rawHref.startsWith('./') || rawHref.startsWith('../') || !rawHref.includes(':');
          if (!isInternal || !rawHref) continue;
          let decoded = rawHref;
          try {
            decoded = decodeURI(rawHref);
          } catch {
            // keep raw
          }
          const target = decoded.split('#')[0].trim();
          if (target) {
            if (mm[1] === '!') embedsSet.add(target);
            linksSet.add(target);
          }
        }

        const tagRe = /(?:^|[\s(])#([a-zA-Zа-яА-ЯёЁ0-9_/-]+)/g;
        let tm: RegExpExecArray | null;
        while ((tm = tagRe.exec(masked)) !== null) {
          if (!/^\d+$/.test(tm[1])) tagsSet.add(tm[1]);
        }
      }
    } else if (ext === '.canvas') {
      try {
        const c = JSON.parse(fs.readFileSync(full, 'utf-8')) as { nodes?: Array<{ type?: string; file?: string }> };
        for (const n of c.nodes || []) {
          if (n.type === 'file' && n.file) linksSet.add(n.file);
        }
      } catch {
        // ignore
      }
    }

    const words = body.trim() ? body.trim().split(/\s+/).length : 0;
    const title = typeof properties.title === 'string' && properties.title.trim() ? properties.title.trim() : baseTitle;

    return {
      path: relPath,
      name,
      title,
      ext,
      folder,
      mtime: stat.mtimeMs,
      size: stat.size,
      wordCount: words,
      tags: Array.from(tagsSet),
      aliases,
      properties,
      headings,
      links: Array.from(linksSet),
      embeds: Array.from(embedsSet),
      frontmatterLinks,
      blocks,
      footnotes: Array.from(footnotesSet),
      tasks: { total: totalTasks, completed: completedTasks },
    };
  }

  public resolveWikiTarget(notes: NoteMeta[], target: string, fromPath?: string): NoteMeta | null {
    const clean = target.trim().replace(/^\/+/, '');
    const lower = clean.toLowerCase();
    const withMd = lower.endsWith('.md') ? lower : `${lower}.md`;

    // 1. Exact path match
    const exact = notes.find((n) => n.path.toLowerCase() === lower || n.path.toLowerCase() === withMd);
    if (exact) return exact;

    // 2. Relative folder match if fromPath provided
    if (fromPath) {
      const dir = path.posix.dirname(fromPath);
      if (dir !== '.') {
        const rel = `${dir}/${clean}`.toLowerCase();
        const relMd = rel.endsWith('.md') ? rel : `${rel}.md`;
        const hit = notes.find((n) => n.path.toLowerCase() === rel || n.path.toLowerCase() === relMd);
        if (hit) return hit;
      }
    }

    // 3. Basename without extension match
    const byName = notes.find((n) => {
      const base = path.posix.basename(n.path, path.posix.extname(n.path)).toLowerCase();
      return base === lower || n.name.toLowerCase() === lower;
    });
    if (byName) return byName;

    // 4. Alias match
    const byAlias = notes.find((n) => n.aliases.some((a) => a.toLowerCase() === lower));
    return byAlias || null;
  }

  public getVaultIndex(vaultId: string): VaultIndex {
    const root = this.getVaultRoot(vaultId);
    const files = this.collectAllFiles(root, '');
    const notes: NoteMeta[] = [];

    let vaultCache = this.noteMetaCache.get(vaultId);
    if (!vaultCache) {
      vaultCache = new Map();
      this.noteMetaCache.set(vaultId, vaultCache);
    }
    const activeRelSet = new Set<string>();

    for (const f of files) {
      const ext = path.posix.extname(f).toLowerCase();
      if (['.md', '.canvas', '.base'].includes(ext)) {
        activeRelSet.add(f);
        const full = path.join(root, f);
        try {
          const stat = fs.statSync(full);
          const cached = vaultCache.get(f);
          if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
            notes.push(cached.meta);
            continue;
          }
          const meta = this.extractNoteMeta(root, f);
          vaultCache.set(f, { mtimeMs: stat.mtimeMs, size: stat.size, meta });
          notes.push(meta);
        } catch {
          const meta = this.extractNoteMeta(root, f);
          notes.push(meta);
        }
      }
    }
    for (const cachedKey of vaultCache.keys()) {
      if (!activeRelSet.has(cachedKey)) vaultCache.delete(cachedKey);
    }

    // Build O(1) lookup tables for edge resolution instead of O(N^2 * L) linear scans
    const byPathLower = new Map<string, NoteMeta>();
    const byBasenameLower = new Map<string, NoteMeta>();
    const byAliasLower = new Map<string, NoteMeta>();
    for (const n of notes) {
      const pathLow = n.path.toLowerCase();
      if (!byPathLower.has(pathLow)) byPathLower.set(pathLow, n);
      const baseLow = path.posix.basename(n.path, path.posix.extname(n.path)).toLowerCase();
      if (!byBasenameLower.has(baseLow)) byBasenameLower.set(baseLow, n);
      const nameLow = n.name.toLowerCase();
      if (!byBasenameLower.has(nameLow)) byBasenameLower.set(nameLow, n);
      for (const a of n.aliases) {
        const aLow = a.toLowerCase();
        if (!byAliasLower.has(aLow)) byAliasLower.set(aLow, n);
      }
    }
    const fastResolveTarget = (target: string, fromPath: string): NoteMeta | null => {
      const clean = target.trim().replace(/^\/+/, '');
      const lower = clean.toLowerCase();
      const withMd = lower.endsWith('.md') ? lower : `${lower}.md`;
      const exact = byPathLower.get(lower) || byPathLower.get(withMd);
      if (exact) return exact;
      const dir = path.posix.dirname(fromPath);
      if (dir !== '.') {
        const rel = `${dir}/${clean}`.toLowerCase();
        const relMd = rel.endsWith('.md') ? rel : `${rel}.md`;
        const hit = byPathLower.get(rel) || byPathLower.get(relMd);
        if (hit) return hit;
      }
      return byBasenameLower.get(lower) || byAliasLower.get(lower) || null;
    };

    const nodeMap = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];
    const tagCounts = new Map<string, number>();
    const propertiesSchema: Record<string, string> = {};

    for (const n of notes) {
      const kind = n.ext === '.canvas' ? 'canvas' : n.ext === '.base' ? 'base' : 'note';
      nodeMap.set(n.path, {
        id: n.path,
        label: path.posix.basename(n.path, n.ext),
        path: n.path,
        kind,
        tags: n.tags,
        folder: n.folder,
        degree: 0,
      });

      for (const t of n.tags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }

      for (const [k, v] of Object.entries(n.properties)) {
        if (!propertiesSchema[k]) {
          if (typeof v === 'number') propertiesSchema[k] = 'number';
          else if (typeof v === 'boolean') propertiesSchema[k] = 'boolean';
          else if (Array.isArray(v)) propertiesSchema[k] = 'list';
          else if (v instanceof Date || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v))) propertiesSchema[k] = 'date';
          else propertiesSchema[k] = 'text';
        }
      }
    }

    for (const n of notes) {
      const embedSet = new Set(n.embeds);
      for (const link of n.links) {
        const resolved = fastResolveTarget(link, n.path);
        const targetId = resolved ? resolved.path : `unresolved:${link}`;
        if (!resolved && !nodeMap.has(targetId)) {
          nodeMap.set(targetId, {
            id: targetId,
            label: link,
            path: link,
            kind: 'unresolved',
            tags: [],
            folder: '',
            degree: 0,
          });
        }
        edges.push({
          source: n.path,
          target: targetId,
          kind: embedSet.has(link) ? 'embed' : 'link',
        });
      }
      for (const t of n.tags) {
        const tagId = `tag:${t}`;
        if (!nodeMap.has(tagId)) {
          nodeMap.set(tagId, {
            id: tagId,
            label: `#${t}`,
            path: `#${t}`,
            kind: 'tag',
            tags: [t],
            folder: '',
            degree: 0,
          });
        }
        edges.push({ source: n.path, target: tagId, kind: 'tag' });
      }
    }

    for (const e of edges) {
      const s = nodeMap.get(e.source);
      const t = nodeMap.get(e.target);
      if (s) s.degree++;
      if (t) t.degree++;
    }

    const tags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

    return {
      vaultId,
      notes,
      nodes: Array.from(nodeMap.values()),
      edges,
      tags,
      propertiesSchema,
    };
  }

  public getBacklinks(vaultId: string, targetPath: string): BacklinksResult {
    const index = this.getVaultIndex(vaultId);
    const root = this.getVaultRoot(vaultId);
    const targetMeta = index.notes.find((n) => n.path === targetPath);
    if (!targetMeta) {
      return { linked: [], unlinked: [], outgoing: [] };
    }

    const baseName = path.posix.basename(targetPath, path.posix.extname(targetPath));
    const namesToMatch = Array.from(new Set([baseName, ...targetMeta.aliases])).filter((x) => x.length >= 2);
    const linked: BacklinkMatch[] = [];
    const unlinked: BacklinkMatch[] = [];

    for (const n of index.notes) {
      if (n.path === targetPath || n.ext !== '.md') continue;
      const content = this.stripBom(fs.readFileSync(path.join(root, n.path), 'utf-8'));
      const fmOffset = this.getFrontmatterLineOffset(content);
      const lines = content.split(/\r?\n/);

      // Also detect frontmatter wikilinks (lines 0..fmOffset-1)
      for (let i = 0; i < fmOffset; i++) {
        const line = lines[i];
        const linkRe = /\[\[([^\[\]\r\n]+)\]\]/g;
        let m: RegExpExecArray | null;
        while ((m = linkRe.exec(line)) !== null) {
          const target = m[1].split('|')[0].split('#')[0].trim();
          const resolved = this.resolveWikiTarget(index.notes, target, n.path);
          if (resolved?.path === targetPath) {
            linked.push({
              sourcePath: n.path,
              sourceTitle: path.posix.basename(n.path, '.md'),
              line: i + 1,
              snippet: `[YAML] ${line.trim()}`,
            });
            break;
          }
        }
      }

      let fenceChar: string | null = null;
      for (let i = fmOffset; i < lines.length; i++) {
        const line = lines[i];
        const fm = /^(`{3,}|~{3,})/.exec(line.trim());
        if (fm) {
          if (!fenceChar) fenceChar = fm[1][0];
          else if (fm[1][0] === fenceChar) fenceChar = null;
          continue;
        }
        if (fenceChar) continue;

        const masked = this.maskInlineCode(line);
        let hasLinkedOnLine = false;
        const linkRe = /!?\[\[([^\[\]\r\n]+)\]\]/g;
        let m: RegExpExecArray | null;
        while ((m = linkRe.exec(masked)) !== null) {
          const target = m[1].split('|')[0].split('#')[0].trim();
          const resolved = this.resolveWikiTarget(index.notes, target, n.path);
          if (resolved?.path === targetPath) {
            hasLinkedOnLine = true;
            linked.push({
              sourcePath: n.path,
              sourceTitle: path.posix.basename(n.path, '.md'),
              line: i + 1,
              snippet: line.trim(),
            });
            break;
          }
        }
        // Also detect internal Markdown links [label](Target.md)
        if (!hasLinkedOnLine) {
          const mdRe = /!?\[[^\]\r\n]*\]\(([^)\r\n]+)\)/g;
          let mm: RegExpExecArray | null;
          while ((mm = mdRe.exec(masked)) !== null) {
            const rawHref = mm[1].trim().replace(/^<|>$/g, '').split(/\s+"/)[0];
            if (rawHref.includes(':') && !rawHref.startsWith('./') && !rawHref.startsWith('../')) continue;
            let decoded = rawHref;
            try {
              decoded = decodeURI(rawHref);
            } catch {
              // keep raw
            }
            const target = decoded.split('#')[0].trim();
            const resolved = target ? this.resolveWikiTarget(index.notes, target, n.path) : null;
            if (resolved?.path === targetPath) {
              hasLinkedOnLine = true;
              linked.push({
                sourcePath: n.path,
                sourceTitle: path.posix.basename(n.path, '.md'),
                line: i + 1,
                snippet: line.trim(),
              });
              break;
            }
          }
        }
        if (!hasLinkedOnLine && !line.trim().startsWith('---')) {
          const stripped = masked.replace(/!?\[\[[^\]]+\]\]/g, '').replace(/!?\[[^\]]*\]\([^)]+\)/g, '');
          for (const candidate of namesToMatch) {
            const esc = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`(^|[^\\p{L}\\p{N}_])${esc}([^\\p{L}\\p{N}_]|$)`, 'iu');
            if (re.test(stripped)) {
              unlinked.push({
                sourcePath: n.path,
                sourceTitle: path.posix.basename(n.path, '.md'),
                line: i + 1,
                snippet: line.trim(),
              });
              break;
            }
          }
        }
      }
    }

    const outgoing = targetMeta.links.map((l) => {
      const res = this.resolveWikiTarget(index.notes, l, targetPath);
      return {
        target: l,
        resolvedPath: res ? res.path : null,
        isEmbed: targetMeta.embeds.includes(l),
      };
    });

    return { linked, unlinked, outgoing };
  }

  public searchVault(
    vaultId: string,
    rawQuery: string,
    options: { caseSensitive?: boolean; regex?: boolean } = {}
  ): SearchFileResult[] {
    const query = rawQuery.trim();
    if (!query) return [];

    const index = this.getVaultIndex(vaultId);
    const root = this.getVaultRoot(vaultId);

    const tagFilters: string[] = [];
    const excludeTagFilters: string[] = [];
    const pathFilters: string[] = [];
    const excludePathFilters: string[] = [];
    const fileFilters: string[] = [];
    const propFilters: Array<{ key: string; value?: string }> = [];
    const taskFilters: Array<{ mode: 'any' | 'todo' | 'done'; text: string }> = [];
    const excludeTerms: string[] = [];
    const textTokens: string[] = [];

    const rawParts = query.match(/(?:[^\s"\[]+|"[^"]*"|\[[^\]]*\])+/g) || [];
    for (const part of rawParts) {
      const low = part.toLowerCase();
      if (part.startsWith('[') && part.endsWith(']') && part.length > 2) {
        const inner = part.slice(1, -1);
        const colon = inner.indexOf(':');
        if (colon > 0) {
          propFilters.push({
            key: inner.slice(0, colon).trim().toLowerCase(),
            value: inner.slice(colon + 1).trim().replace(/^"|"$/g, '').toLowerCase(),
          });
        } else {
          propFilters.push({ key: inner.trim().toLowerCase() });
        }
      } else if (low.startsWith('-tag:')) {
        const t = part.slice(5).replace(/^"|"$/g, '').replace(/^#/, '').toLowerCase();
        if (t) excludeTagFilters.push(t);
      } else if (low.startsWith('tag:')) {
        const t = part.slice(4).replace(/^"|"$/g, '').replace(/^#/, '').toLowerCase();
        if (t) tagFilters.push(t);
      } else if (low.startsWith('-path:')) {
        const p = part.slice(6).replace(/^"|"$/g, '').toLowerCase();
        if (p) excludePathFilters.push(p);
      } else if (low.startsWith('path:')) {
        const p = part.slice(5).replace(/^"|"$/g, '').toLowerCase();
        if (p) pathFilters.push(p);
      } else if (low.startsWith('file:')) {
        const f = part.slice(5).replace(/^"|"$/g, '').toLowerCase();
        if (f) fileFilters.push(f);
      } else if (low.startsWith('task-todo:')) {
        taskFilters.push({ mode: 'todo', text: part.slice(10).replace(/^"|"$/g, '').toLowerCase() });
      } else if (low.startsWith('task-done:')) {
        taskFilters.push({ mode: 'done', text: part.slice(10).replace(/^"|"$/g, '').toLowerCase() });
      } else if (low.startsWith('task:')) {
        taskFilters.push({ mode: 'any', text: part.slice(5).replace(/^"|"$/g, '').toLowerCase() });
      } else if (part.startsWith('-') && part.length > 1) {
        excludeTerms.push(part.slice(1).replace(/^"|"$/g, '').toLowerCase());
      } else {
        textTokens.push(part.replace(/^"|"$/g, ''));
      }
    }

    const textQuery = textTokens.join(' ');
    let regexMatcher: RegExp | null = null;
    if (textQuery && options.regex) {
      // Guard against ReDoS (overly long patterns or nested quantifiers)
      if (textQuery.length > 200 || /\([^)]*[+*][^)]*\)[+*?]/.test(textQuery)) {
        return [];
      }
      try {
        regexMatcher = new RegExp(textQuery, options.caseSensitive ? 'g' : 'gi');
      } catch {
        return [];
      }
    }

    const results: SearchFileResult[] = [];
    for (const n of index.notes) {
      if (tagFilters.length > 0 && !tagFilters.every((tf) => n.tags.some((t) => t.toLowerCase().includes(tf)))) {
        continue;
      }
      if (excludeTagFilters.length > 0 && excludeTagFilters.some((tf) => n.tags.some((t) => t.toLowerCase().includes(tf)))) {
        continue;
      }
      if (pathFilters.length > 0 && !pathFilters.every((pf) => n.path.toLowerCase().includes(pf))) {
        continue;
      }
      if (excludePathFilters.length > 0 && excludePathFilters.some((pf) => n.path.toLowerCase().includes(pf))) {
        continue;
      }
      if (fileFilters.length > 0 && !fileFilters.every((ff) => n.name.toLowerCase().includes(ff))) {
        continue;
      }
      if (propFilters.length > 0) {
        const propEntries = Object.entries(n.properties);
        const ok = propFilters.every((pf) =>
          propEntries.some(([k, v]) => {
            if (k.toLowerCase() !== pf.key) return false;
            if (pf.value === undefined) return v !== undefined && v !== null && v !== '';
            const str = Array.isArray(v) ? v.join(' ') : String(v ?? '');
            return str.toLowerCase().includes(pf.value);
          })
        );
        if (!ok) continue;
      }

      const content = this.stripBom(fs.readFileSync(path.join(root, n.path), 'utf-8'));
      if (excludeTerms.length > 0) {
        const lowContent = content.toLowerCase();
        if (excludeTerms.some((term) => lowContent.includes(term))) continue;
      }

      if (taskFilters.length > 0) {
        const lines = content.split(/\r?\n/);
        const taskMatches: SearchFileResult['matches'] = [];
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const tm = /^\s*(?:[-*+]|\d+[.)])\s+\[(.)\]\s+(.*)$/.exec(line);
          if (!tm) continue;
          const isDone = tm[1] !== ' ';
          const bodyLow = tm[2].toLowerCase();
          const ok = taskFilters.every((tf) => {
            if (tf.mode === 'todo' && isDone) return false;
            if (tf.mode === 'done' && !isDone) return false;
            return !tf.text || bodyLow.includes(tf.text);
          });
          if (ok) {
            taskMatches.push({ line: i + 1, text: line, start: 0, end: line.length });
          }
        }
        if (taskMatches.length === 0) continue;
        if (!textQuery) {
          results.push({
            path: n.path,
            title: path.posix.basename(n.path, n.ext),
            matches: taskMatches.slice(0, 20),
          });
          continue;
        }
      }

      if (!textQuery) {
        results.push({
          path: n.path,
          title: path.posix.basename(n.path, n.ext),
          matches: [{ line: 1, text: `${n.tags.map((t) => `#${t}`).join(' ') || n.path}`, start: 0, end: 0 }],
        });
        continue;
      }

      const lines = content.split(/\r?\n/);
      const matches: SearchFileResult['matches'] = [];
      const needle = options.caseSensitive ? textQuery : textQuery.toLowerCase();

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (regexMatcher) {
          regexMatcher.lastIndex = 0;
          const m = regexMatcher.exec(line);
          if (m) {
            matches.push({ line: i + 1, text: line, start: m.index, end: m.index + m[0].length });
          }
        } else {
          const hay = options.caseSensitive ? line : line.toLowerCase();
          const idx = hay.indexOf(needle);
          if (idx !== -1) {
            matches.push({ line: i + 1, text: line, start: idx, end: idx + textQuery.length });
          }
        }
        if (matches.length >= 20) break;
      }

      const titleMatch = (options.caseSensitive ? n.name : n.name.toLowerCase()).includes(needle);
      if (matches.length > 0 || titleMatch) {
        results.push({
          path: n.path,
          title: path.posix.basename(n.path, n.ext),
          matches: matches.length > 0 ? matches : [{ line: 1, text: n.path, start: 0, end: 0 }],
        });
      }
    }

    return results;
  }

  public queryBase(vaultId: string, cfg: BaseConfig): NoteMeta[] {
    const index = this.getVaultIndex(vaultId);
    let rows = index.notes.filter((n) => n.ext === '.md');

    if (cfg.sourceFolder && cfg.sourceFolder.trim()) {
      const folder = cfg.sourceFolder.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
      rows = rows.filter((n) => n.path.toLowerCase().startsWith(`${folder}/`) || n.folder.toLowerCase() === folder);
    }

    if (cfg.sourceTag && cfg.sourceTag.trim()) {
      const tag = cfg.sourceTag.trim().replace(/^#/, '').toLowerCase();
      rows = rows.filter((n) => n.tags.some((t) => t.toLowerCase() === tag || t.toLowerCase().startsWith(`${tag}/`)));
    }

    for (const rule of cfg.filters || []) {
      if (!rule.property) continue;
      rows = rows.filter((n) => {
        const rawVal = rule.property === 'title'
          ? n.title
          : rule.property === 'tags'
          ? n.tags.join(', ')
          : n.properties[rule.property];
        const normVal = this.normalizeYamlValue(rawVal);
        const strVal =
          normVal === undefined || normVal === null
            ? ''
            : Array.isArray(normVal)
            ? normVal.join(', ')
            : String(normVal);
        const lowVal = strVal.toLowerCase();
        const target = (rule.value || '').toLowerCase();
        const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(strVal) && /^\d{4}-\d{2}-\d{2}$/.test(rule.value || '');
        switch (rule.operator) {
          case 'eq': return lowVal === target;
          case 'neq': return lowVal !== target;
          case 'contains': return lowVal.includes(target);
          case 'not_contains': return !lowVal.includes(target);
          case 'gt': return isIsoDate ? strVal > rule.value : Number(strVal) > Number(rule.value);
          case 'lt': return isIsoDate ? strVal < rule.value : Number(strVal) < Number(rule.value);
          case 'is_empty': return strVal.trim() === '';
          case 'is_not_empty': return strVal.trim() !== '';
          default: return true;
        }
      });
    }

    if (cfg.sortBy) {
      const dir = cfg.sortDir === 'desc' ? -1 : 1;
      const key = cfg.sortBy;
      rows.sort((a, b) => {
        const va = key === 'title' ? a.title : key === 'mtime' ? a.mtime : a.properties[key] ?? '';
        const vb = key === 'title' ? b.title : key === 'mtime' ? b.mtime : b.properties[key] ?? '';
        if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
        return String(va).localeCompare(String(vb), 'ru') * dir;
      });
    }

    return rows;
  }

  public patchNoteProperty(vaultId: string, relPath: string, key: string, value: unknown): { content: string; mtime: number } {
    const full = this.resolveSafePath(vaultId, relPath);
    if (!fs.existsSync(full)) throw new Error('Note not found');
    const raw = fs.readFileSync(full, 'utf-8');
    let parsedData: Record<string, unknown> = {};
    let parsedBody = raw;
    try {
      const parsed = matter(raw);
      parsedData = this.normalizeProperties(parsed.data as Record<string, unknown>);
      parsedBody = parsed.content;
    } catch {
      parsedData = {};
      parsedBody = raw;
    }
    const data = { ...parsedData };
    if (value === undefined || value === null || value === '') {
      delete data[key];
    } else {
      data[key] = this.normalizeYamlValue(value);
    }
    const next = Object.keys(data).length > 0 ? matter.stringify(parsedBody, data) : parsedBody;
    const root = this.getVaultRoot(vaultId);
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    this.snapshot(root, cleanRel, this.stripBom(raw));
    fs.writeFileSync(full, next, 'utf-8');
    this.snapshot(root, cleanRel, next);
    return { content: next, mtime: fs.statSync(full).mtimeMs };
  }

  // ---------- Obsidian 1.15.1 YAML/JSON Bases Evaluation ----------

  public evaluateBase(vaultId: string, rawContent: string, viewName?: string): EvaluatedBaseResult {
    const index = this.getVaultIndex(vaultId);
    const doc = parseBaseContent(rawContent);
    return evaluateBaseDocument(doc, index.notes, viewName);
  }

  // ---------- File Recovery (.obsidian/file-recovery/) ----------

  public listRecoveryFiles(vaultId: string): TrackedRecoveryFile[] {
    return this.recovery.listTrackedFiles(this.getVaultRoot(vaultId));
  }

  public getRecoverySnapshots(vaultId: string, relPath: string): RecoverySnapshotFull[] {
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    return this.recovery.getSnapshots(this.getVaultRoot(vaultId), cleanRel);
  }

  public restoreRecoverySnapshot(
    vaultId: string,
    relPath: string,
    snapshotId: string
  ): { path: string; content: string; mtime: number } {
    const root = this.getVaultRoot(vaultId);
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    const snap = this.recovery.getSnapshotById(root, cleanRel, snapshotId);
    if (!snap) throw new Error(`Snapshot not found: ${snapshotId}`);
    const saved = this.writeFile(vaultId, cleanRel, snap.content);
    return { path: saved.path, content: snap.content, mtime: saved.mtime };
  }

  // ---------- Trash Management (.trash/) ----------

  public listTrash(vaultId: string): TrashItemInfo[] {
    const trashDir = this.resolveSafePath(vaultId, '.trash');
    if (!fs.existsSync(trashDir)) return [];
    const items: TrashItemInfo[] = [];
    for (const ent of fs.readdirSync(trashDir, { withFileTypes: true })) {
      const full = path.join(trashDir, ent.name);
      const stat = fs.statSync(full);
      items.push({
        name: ent.name,
        type: ent.isDirectory() ? 'folder' : 'file',
        mtime: stat.mtimeMs,
        size: stat.size,
      });
    }
    return items.sort((a, b) => b.mtime - a.mtime);
  }

  public restoreFromTrash(vaultId: string, trashName: string, targetFolder = ''): { restoredPath: string } {
    if (!trashName || trashName.includes('/') || trashName.includes('\\') || trashName.includes('..')) {
      throw new Error('Invalid trash item name');
    }
    const src = this.resolveSafePath(vaultId, `.trash/${trashName}`);
    if (!fs.existsSync(src)) throw new Error('Trash item not found');
    const cleanName = trashName.replace(/^\d{10,14}_/, '');
    const cleanFolder = targetFolder.replace(/^\/+|\/+$/g, '');
    const ext = path.extname(cleanName);
    const base = path.basename(cleanName, ext);
    let candidateRel = cleanFolder ? `${cleanFolder}/${cleanName}` : cleanName;
    let counter = 1;
    while (fs.existsSync(this.resolveSafePath(vaultId, candidateRel))) {
      counter++;
      candidateRel = cleanFolder ? `${cleanFolder}/${base} ${counter}${ext}` : `${base} ${counter}${ext}`;
    }
    const dst = this.resolveSafePath(vaultId, candidateRel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.renameSync(src, dst);
    return { restoredPath: candidateRel };
  }

  public emptyTrash(vaultId: string): number {
    const trashDir = this.resolveSafePath(vaultId, '.trash');
    if (!fs.existsSync(trashDir)) return 0;
    const entries = fs.readdirSync(trashDir);
    for (const ent of entries) {
      fs.rmSync(path.join(trashDir, ent), { recursive: true, force: true });
    }
    return entries.length;
  }

  // ---------- Workspaces (.obsidian/workspaces.json) ----------

  public getWorkspaces(vaultId: string): WorkspacesDocument {
    try {
      const p = this.resolveSafePath(vaultId, '.obsidian/workspaces.json');
      if (!fs.existsSync(p)) return { workspaces: {} };
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as WorkspacesDocument;
      return parsed && typeof parsed.workspaces === 'object' ? parsed : { workspaces: {} };
    } catch {
      return { workspaces: {} };
    }
  }

  public saveWorkspaces(vaultId: string, doc: WorkspacesDocument): WorkspacesDocument {
    const p = this.resolveSafePath(vaultId, '.obsidian/workspaces.json');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const normalized: WorkspacesDocument = {
      active: doc.active,
      workspaces: doc.workspaces && typeof doc.workspaces === 'object' ? doc.workspaces : {},
    };
    fs.writeFileSync(p, JSON.stringify(normalized, null, 2), 'utf-8');
    return normalized;
  }

  // ---------- Note Composer: Merge Notes ----------

  public mergeNotes(
    vaultId: string,
    sourcePath: string,
    targetPath: string,
    deleteSource = true
  ): { targetPath: string; content: string; mtime: number; updatedFiles: string[] } {
    const srcNorm = this.toPosix(sourcePath.replace(/^\/+/, ''));
    const dstNorm = this.toPosix(targetPath.replace(/^\/+/, ''));
    if (srcNorm === dstNorm) throw new Error('Нельзя объединить заметку саму с собой');

    const src = this.readFile(vaultId, srcNorm);
    const dst = this.readFile(vaultId, dstNorm);
    const srcTitle = path.posix.basename(srcNorm, path.posix.extname(srcNorm));
    const mergedBody = `${dst.body.trimEnd()}\n\n## ${srcTitle}\n\n${src.body.trimStart()}`;

    const mergedProps: Record<string, unknown> = { ...dst.properties };
    const dstTags = Array.isArray(dst.properties.tags) ? dst.properties.tags : [];
    const srcTags = Array.isArray(src.properties.tags) ? src.properties.tags : [];
    const combinedTags = Array.from(new Set([...dstTags, ...srcTags]));
    if (combinedTags.length > 0) mergedProps.tags = combinedTags;

    const nextContent =
      Object.keys(mergedProps).length > 0 ? matter.stringify(mergedBody, mergedProps) : mergedBody;
    const saved = this.writeFile(vaultId, dstNorm, nextContent);

    // Redirect wikilinks pointing to sourcePath -> targetPath
    const root = this.getVaultRoot(vaultId);
    const updatedFiles: string[] = [];
    const srcNoExt = srcNorm.replace(/\.md$/i, '');
    const dstTitle = path.posix.basename(dstNorm, path.posix.extname(dstNorm));
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const targets = Array.from(new Set([srcNorm, srcNoExt, srcTitle])).sort((a, b) => b.length - a.length);

    for (const f of this.collectAllFiles(root, '')) {
      if (!f.endsWith('.md') || f === srcNorm) continue;
      const fp = path.join(root, f);
      const raw = this.stripBom(fs.readFileSync(fp, 'utf-8'));
      const next = this.replaceOutsideCodeFences(raw, (line) => {
        let outLine = line;
        for (const t of targets) {
          const re = new RegExp(`(!?\\[\\[)${esc(t)}((?:#[^\\]|]+)?(?:\\|[^\\]]+)?\\]\\])`, 'g');
          outLine = outLine.replace(re, (_m, p1: string, p2: string) => `${p1}${dstTitle}${p2}`);
        }
        return outLine;
      });
      if (next !== raw) {
        fs.writeFileSync(fp, next, 'utf-8');
        updatedFiles.push(f);
      }
    }

    if (deleteSource) {
      this.deletePath(vaultId, srcNorm);
    }

    return { targetPath: dstNorm, content: nextContent, mtime: saved.mtime, updatedFiles };
  }

  // ---------- Native .obsidian/hotkeys.json ----------

  public getHotkeys(vaultId: string): HotkeysMap {
    const raw = this.readJsonSafe(vaultId, '.obsidian/hotkeys.json');
    if (!raw) return {};
    const out: HotkeysMap = {};
    for (const [cmdId, bindings] of Object.entries(raw)) {
      if (Array.isArray(bindings)) {
        out[cmdId] = bindings
          .filter((b): b is HotkeyBinding => !!b && typeof b === 'object' && typeof (b as HotkeyBinding).key === 'string')
          .map((b) => ({
            modifiers: Array.isArray(b.modifiers) ? b.modifiers.map(String) : [],
            key: String(b.key),
          }));
      }
    }
    return out;
  }

  public saveHotkeys(vaultId: string, hotkeys: HotkeysMap): HotkeysMap {
    const p = this.resolveSafePath(vaultId, '.obsidian/hotkeys.json');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(hotkeys, null, 2), 'utf-8');
    return hotkeys;
  }

  // ---------- Native .obsidian/graph.json ----------

  public getGraphConfig(vaultId: string): GraphConfigDocument {
    const raw = this.readJsonSafe(vaultId, '.obsidian/graph.json');
    if (!raw) return {};
    return raw as unknown as GraphConfigDocument;
  }

  public saveGraphConfig(vaultId: string, cfg: GraphConfigDocument): GraphConfigDocument {
    this.mergeWriteJson(vaultId, '.obsidian/graph.json', cfg as unknown as Record<string, unknown>);
    return this.getGraphConfig(vaultId);
  }

  // ---------- Native .obsidian/themes/ ----------

  private readThemeDir(dir: string, into: Map<string, VaultThemeInfo>): void {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        const cssPath = path.join(dir, ent.name, 'theme.css');
        if (!fs.existsSync(cssPath)) continue;
        let version: string | undefined;
        let author: string | undefined;
        const manifestPath = path.join(dir, ent.name, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            const m = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
            if (typeof m.version === 'string') version = m.version;
            if (typeof m.author === 'string') author = m.author;
          } catch {
            // ignore invalid manifest
          }
        }
        into.set(ent.name, {
          name: ent.name,
          content: fs.readFileSync(cssPath, 'utf-8'),
          version,
          author,
        });
      } else if (ent.isFile() && ent.name.endsWith('.css')) {
        const name = ent.name.replace(/\.css$/i, '');
        into.set(name, {
          name,
          content: fs.readFileSync(path.join(dir, ent.name), 'utf-8'),
        });
      }
    }
  }

  /** Shared library themes plus any legacy themes stored inside the vault (vault copy wins). */
  public listThemes(vaultId: string): VaultThemeInfo[] {
    const map = new Map<string, VaultThemeInfo>();
    this.readThemeDir(path.join(this.libraryDir, 'themes'), map);
    this.readThemeDir(this.resolveSafePath(vaultId, '.obsidian/themes'), map);
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  public saveTheme(vaultId: string, name: string, content: string): void {
    const cleanName = name.trim().replace(/\.css$/i, '');
    this.checkCssName(cleanName, 'theme');
    const legacy = this.resolveSafePath(vaultId, `.obsidian/themes/${cleanName}/theme.css`);
    if (fs.existsSync(legacy)) fs.writeFileSync(legacy, content, 'utf-8');
    const dir = path.join(this.libraryDir, 'themes', cleanName);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'theme.css'), content, 'utf-8');
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      fs.writeFileSync(
        manifestPath,
        JSON.stringify({ name: cleanName, version: '1.0.0', minAppVersion: '1.0.0', author: 'ObsidianWeb' }, null, 2),
        'utf-8'
      );
    }
  }

  public deleteTheme(vaultId: string, name: string): void {
    const cleanName = name.trim().replace(/\.css$/i, '');
    this.checkCssName(cleanName, 'theme');
    const roots = [path.join(this.libraryDir, 'themes'), this.resolveSafePath(vaultId, '.obsidian/themes')];
    for (const root of roots) {
      const folder = path.join(root, cleanName);
      if (fs.existsSync(folder)) fs.rmSync(folder, { recursive: true, force: true });
      const file = path.join(root, `${cleanName}.css`);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
  }

  // ---------- Global Search & Replace ----------

  public replaceInVault(
    vaultId: string,
    opts: {
      query: string;
      replacement: string;
      caseSensitive?: boolean;
      regex?: boolean;
      paths?: string[];
      dryRun?: boolean;
    }
  ): ReplaceInVaultResult {
    const query = opts.query;
    if (!query) {
      return { dryRun: Boolean(opts.dryRun), totalReplacements: 0, filesChanged: 0, files: [] };
    }
    const flags = opts.caseSensitive ? 'g' : 'gi';
    let re: RegExp;
    if (opts.regex) {
      re = new RegExp(query, flags);
    } else {
      re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    }

    const root = this.getVaultRoot(vaultId);
    const allowed = opts.paths && opts.paths.length > 0 ? new Set(opts.paths) : null;
    const allFiles = this.collectAllFiles(root, '').filter(
      (f) => f.endsWith('.md') && (!allowed || allowed.has(f))
    );

    let totalReplacements = 0;
    const matchedFiles: Array<{ path: string; count: number; preview?: string }> = [];

    for (const rel of allFiles) {
      const full = path.join(root, rel);
      const raw = this.stripBom(fs.readFileSync(full, 'utf-8'));
      re.lastIndex = 0;
      let count = 0;
      let firstPreview: string | undefined;
      const replaced = raw.replace(re, (...args) => {
        count++;
        const offset = args[args.length - 2] as number;
        if (!firstPreview) {
          const lineStart = raw.lastIndexOf('\n', offset) + 1;
          const lineEndIdx = raw.indexOf('\n', offset);
          const lineEnd = lineEndIdx === -1 ? raw.length : lineEndIdx;
          firstPreview = raw.slice(lineStart, lineEnd).trim().slice(0, 140);
        }
        if (opts.regex) {
          const matchStr = args[0] as string;
          return matchStr.replace(new RegExp(query, opts.caseSensitive ? '' : 'i'), opts.replacement);
        }
        return opts.replacement;
      });

      if (count > 0) {
        totalReplacements += count;
        matchedFiles.push({ path: rel, count, preview: firstPreview });
        if (!opts.dryRun && replaced !== raw) {
          this.snapshot(root, rel, raw, { force: true });
          fs.writeFileSync(full, replaced, 'utf-8');
          this.snapshot(root, rel, replaced, { force: false });
        }
      }
    }

    return {
      dryRun: Boolean(opts.dryRun),
      totalReplacements,
      filesChanged: matchedFiles.length,
      files: matchedFiles,
    };
  }

  // ---------- Global Properties View & Key Rename ----------

  public listVaultProperties(vaultId: string): VaultPropertySummary[] {
    const index = this.getVaultIndex(vaultId);
    const map = new Map<
      string,
      { count: number; types: Set<string>; samples: Set<string> }
    >();

    for (const note of index.notes) {
      if (note.ext !== '.md') continue;
      for (const [key, val] of Object.entries(note.properties || {})) {
        let entry = map.get(key);
        if (!entry) {
          entry = { count: 0, types: new Set(), samples: new Set() };
          map.set(key, entry);
        }
        entry.count++;
        if (Array.isArray(val)) {
          entry.types.add('list');
          for (const item of val.slice(0, 3)) {
            if (entry.samples.size < 5) entry.samples.add(String(item));
          }
        } else if (typeof val === 'boolean') {
          entry.types.add('checkbox');
          if (entry.samples.size < 5) entry.samples.add(String(val));
        } else if (typeof val === 'number') {
          entry.types.add('number');
          if (entry.samples.size < 5) entry.samples.add(String(val));
        } else if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
          entry.types.add('date');
          if (entry.samples.size < 5) entry.samples.add(val);
        } else if (val !== null && val !== undefined && val !== '') {
          entry.types.add('text');
          if (entry.samples.size < 5) entry.samples.add(String(val).slice(0, 40));
        }
      }
    }

    const res: VaultPropertySummary[] = [];
    for (const [key, info] of map.entries()) {
      const typesArr = Array.from(info.types);
      const type =
        typesArr.length === 1
          ? (typesArr[0] as VaultPropertySummary['type'])
          : typesArr.length === 0
          ? 'text'
          : 'mixed';
      res.push({ key, count: info.count, type, samples: Array.from(info.samples) });
    }
    return res.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }

  public renameVaultProperty(vaultId: string, oldKey: string, newKey: string): { updatedFiles: string[] } {
    const cleanOld = oldKey.trim();
    const cleanNew = newKey.trim();
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) {
      throw new Error('Укажите разные старое и новое имя свойства');
    }
    const root = this.getVaultRoot(vaultId);
    const updatedFiles: string[] = [];

    for (const rel of this.collectAllFiles(root, '')) {
      if (!rel.endsWith('.md')) continue;
      const full = path.join(root, rel);
      const raw = this.stripBom(fs.readFileSync(full, 'utf-8'));
      const parsed = matter(raw);
      const data = (parsed.data || {}) as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(data, cleanOld)) continue;

      const nextData: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (k === cleanOld) {
          if (!Object.prototype.hasOwnProperty.call(data, cleanNew)) {
            nextData[cleanNew] = v;
          }
        } else {
          nextData[k] = v;
        }
      }
      const nextContent = matter.stringify(parsed.content, nextData);
      this.snapshot(root, rel, raw, { force: true });
      fs.writeFileSync(full, nextContent, 'utf-8');
      this.snapshot(root, rel, nextContent, { force: false });
      updatedFiles.push(rel);
    }

    return { updatedFiles };
  }

  public listTasks(vaultId: string): VaultTaskItem[] {
    const root = this.getVaultRoot(vaultId);
    const out: VaultTaskItem[] = [];
    for (const rel of this.collectAllFiles(root, '')) {
      if (!rel.endsWith('.md')) continue;
      const full = path.join(root, rel);
      let raw = '';
      try {
        raw = this.stripBom(fs.readFileSync(full, 'utf-8'));
      } catch {
        continue;
      }
      const fmLines = this.getFrontmatterLineOffset(raw);
      const lines = raw.split(/\r?\n/);
      const title = path.posix.basename(rel, '.md');
      let fenceChar: string | null = null;
      for (let i = 0; i < lines.length; i++) {
        if (i < fmLines) continue;
        const lineStr = lines[i];
        const fm = /^(`{3,}|~{3,})/.exec(lineStr.trim());
        if (fm) {
          if (!fenceChar) fenceChar = fm[1][0];
          else if (fm[1][0] === fenceChar) fenceChar = null;
          continue;
        }
        if (fenceChar) continue;
        const m = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.*)$/.exec(lineStr);
        if (!m) continue;
        const done = m[1] !== ' ';
        const text = m[2].trim();
        const tags = Array.from(text.matchAll(/(?:^|[\s(])#([a-zA-Zа-яА-ЯёЁ0-9_/-]+)/g)).map((t) => t[1]);
        const dueM = /(?:📅\s*|due::?\s*|\b)(\d{4}-\d{2}-\d{2})\b/.exec(text);
        out.push({
          path: rel,
          title,
          line: i + 1,
          text,
          done,
          tags,
          dueDate: dueM ? dueM[1] : undefined,
        });
      }
    }
    return out;
  }

  public toggleTask(
    vaultId: string,
    relPath: string,
    lineNum: number
  ): { path: string; line: number; done: boolean; mtime: number; content: string } {
    const cleanRel = this.toPosix(relPath.replace(/^\/+/, ''));
    const full = this.resolveSafePath(vaultId, cleanRel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      throw new Error('File not found');
    }
    const raw = this.stripBom(fs.readFileSync(full, 'utf-8'));
    const lines = raw.split(/\r?\n/);
    const idx = lineNum - 1;
    if (idx < 0 || idx >= lines.length) {
      throw new Error('Line out of range');
    }
    const m = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s*.*)$/.exec(lines[idx]);
    if (!m) {
      throw new Error('Task checkbox not found at line');
    }
    const nextDone = m[2] === ' ';
    lines[idx] = `${m[1]}${nextDone ? 'x' : ' '}${m[3]}`;
    const nextContent = lines.join('\n');
    const saved = this.writeFile(vaultId, cleanRel, nextContent);
    return {
      path: saved.path,
      line: lineNum,
      done: nextDone,
      mtime: saved.mtime,
      content: nextContent,
    };
  }
}
