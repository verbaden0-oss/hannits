import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

interface ModuleInfo {
  path: string;
  area: string;
  bytes: number;
  lines: number;
  exports: string[];
  routes: string[];
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outputPath = resolve(root, 'docs/AGENT_INDEX.md');
const sourceRoots = ['src', 'server'];
const codeExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const skippedDirectories = new Set([
  '.cache',
  '.git',
  '.local',
  '.vite',
  '.vitest',
  '__tests__',
  'build',
  'coverage',
  'dist',
  'generated-artifacts',
  'node_modules',
  'test',
  'tests',
]);
const routeMethods = new Set(['all', 'delete', 'get', 'patch', 'post', 'put', 'route', 'use']);

function getExports(content: string): string[] {
  const exports = new Set<string>();
  const declarationPattern =
    /^\s*export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|interface|type|enum|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
  const namedExportPattern = /^\s*export\s+(?:type\s+)?\{([^}]+)\}/gm;
  const starExportPattern = /^\s*export\s+\*\s+from\s+(['"])([^'"]+)\1/gm;

  for (const match of content.matchAll(declarationPattern)) {
    exports.add(match[1] ?? 'default');
  }
  for (const match of content.matchAll(namedExportPattern)) {
    const names = match[1];
    if (!names) continue;
    for (const item of names.split(',')) {
      const parts = item.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
      const exportedName = parts.at(-1)?.trim();
      if (exportedName) exports.add(exportedName);
    }
  }
  for (const match of content.matchAll(starExportPattern)) {
    const modulePath = match[2];
    if (modulePath) exports.add(`* from ${modulePath}`);
  }
  if (/^\s*export\s+default\b/m.test(content)) exports.add('default');
  return [...exports].sort();
}

function getRoutes(projectPath: string, content: string): string[] {
  const routes = new Set<string>();
  const routePattern =
    /\b[\w$]+\.(all|delete|get|patch|post|put|route|use)\s*\(\s*(['"])(\/[^'"]*)\2/g;
  for (const match of content.matchAll(routePattern)) {
    const method = match[1];
    const path = match[3];
    if (method && path && routeMethods.has(method)) {
      routes.add(`${method.toUpperCase()} ${path}`);
    }
  }

  if (projectPath === 'server/telegram/service.js') {
    const actionPattern = /\baction\s*===\s*(['"])([^'"]+)\1/g;
    for (const match of content.matchAll(actionPattern)) {
      const action = match[2];
      if (action && !action.startsWith('coach/')) {
        routes.add(`API /api/telegram/${action}`);
      }
    }
  }

  if (projectPath === 'server/coach/routes.js') {
    const coachActionPattern = /\baction\s*===\s*(['"])(coach\/[^'"]+)\1/g;
    for (const match of content.matchAll(coachActionPattern)) {
      const action = match[2];
      if (action) routes.add(`COACH /api/telegram/${action}`);
    }
  }
  return [...routes].sort();
}

function areaFor(path: string): string {
  const parts = path.split('/');
  return parts.length > 2 ? parts.slice(0, 2).join('/') : `${parts[0]}/`;
}

function isTestFile(path: string): boolean {
  return (
    /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/.test(path) ||
    /(^|\/)check-[^/]+\.(ts|js|mjs|cjs)$/.test(path)
  );
}

async function collectModules(): Promise<ModuleInfo[]> {
  const files: string[] = [];

  async function walk(directory: string): Promise<void> {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!skippedDirectories.has(entry.name)) {
          await walk(resolve(directory, entry.name));
        }
        continue;
      }

      const absolutePath = resolve(directory, entry.name);
      const projectPath = relative(root, absolutePath).split(sep).join('/');
      if (
        entry.isFile() &&
        codeExtensions.has(extname(entry.name)) &&
        !isTestFile(projectPath)
      ) {
        files.push(absolutePath);
      }
    }
  }

  for (const sourceRoot of sourceRoots) {
    await walk(resolve(root, sourceRoot));
  }

  const modules: ModuleInfo[] = [];
  for (const absolutePath of files.sort()) {
    const [content, fileStats] = await Promise.all([
      readFile(absolutePath, 'utf8'),
      stat(absolutePath),
    ]);
    const projectPath = relative(root, absolutePath).split(sep).join('/');
    const physicalLines = content === '' ? [] : content.split(/\r?\n/);
    const lines =
      physicalLines.length -
      (content.endsWith('\n') || content.endsWith('\r') ? 1 : 0);

    modules.push({
      path: projectPath,
      area: areaFor(projectPath),
      bytes: fileStats.size,
      lines,
      exports: lines > 300 ? getExports(content) : [],
      routes: projectPath.startsWith('server/')
        ? getRoutes(projectPath, content)
        : [],
    });
  }

  return modules;
}

function renderIndex(modules: ModuleInfo[]): string {
  const areas = new Map<string, { files: number; lines: number }>();
  for (const module of modules) {
    const current = areas.get(module.area) ?? { files: 0, lines: 0 };
    current.files += 1;
    current.lines += module.lines;
    areas.set(module.area, current);
  }

  const lines = [
    '# Индекс исходников Stride',
    '',
    '<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->',
    'Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.',
    '',
    '## Области',
    '',
    '| Область | Файлов | Строк кода |',
    '| --- | ---: | ---: |',
  ];

  for (const [area, totals] of [...areas.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    lines.push(`| \`${area}\` | ${totals.files} | ${totals.lines} |`);
  }

  lines.push(
    '',
    '## Крупные модули',
    '',
    'Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.',
    '',
    '| Файл | Строк | Размер | Экспорты |',
    '| --- | ---: | ---: | --- |',
  );

  for (const module of modules.filter((item) => item.lines > 300)) {
    const exports = module.exports.length > 0 ? module.exports.join(', ') : '—';
    lines.push(
      `| \`${module.path}\` | ${module.lines} | ${(module.bytes / 1024).toFixed(1)} KB | ${exports} |`,
    );
  }

  const routes = modules.flatMap((module) =>
    module.routes.map((route) => ({ path: module.path, route })),
  );
  lines.push(
    '',
    '## Маршруты и серверные dispatch-пути',
    '',
    'Для API/dispatch указан путь без HTTP-метода; динамически собранные пути могут не отображаться.',
    '',
    '| Маршрут | Файл |',
    '| --- | --- |',
  );

  for (const { path, route } of routes.sort(
    (left, right) =>
      left.path.localeCompare(right.path) || left.route.localeCompare(right.route),
  )) {
    lines.push(`| \`${route}\` | \`${path}\` |`);
  }

  return `${lines.join('\n')}\n`;
}

function renderAreaIndex(modules: ModuleInfo[], requestedArea: string): string | null {
  const area = requestedArea.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/\/+$/, '');
  const areaModules = modules.filter(
    (module) => module.path === area || module.path.startsWith(`${area}/`),
  );
  if (areaModules.length === 0) return null;

  const totalLines = areaModules.reduce((sum, module) => sum + module.lines, 0);
  const lines = [
    '# Краткая карта области Stride',
    '',
    `Область: \`${area}\` · ${areaModules.length} файлов · ${totalLines} строк.`,
    'Показаны сигнатуры крупных модулей; исходники не включаются.',
    '',
    '| Файл | Строк | Размер | Экспорты |',
    '| --- | ---: | ---: | --- |',
  ];

  for (const module of areaModules) {
    const exports = module.exports.length > 0 ? module.exports.join(', ') : '—';
    lines.push(
      `| \`${module.path}\` | ${module.lines} | ${(module.bytes / 1024).toFixed(1)} KB | ${exports} |`,
    );
  }

  const routes = areaModules.flatMap((module) =>
    module.routes.map((route) => ({ path: module.path, route })),
  );
  if (routes.length > 0) {
    lines.push('', '## Маршруты', '', '| Маршрут | Файл |', '| --- | --- |');
    for (const { path, route } of routes) {
      lines.push(`| \`${route}\` | \`${path}\` |`);
    }
  }

  return `${lines.join('\n')}\n`;
}

const modules = await collectModules();
const generated = renderIndex(modules);
const checkOnly = process.argv.includes('--check');
const areaFlagIndex = process.argv.indexOf('--area');

if (areaFlagIndex >= 0) {
  const requestedArea = process.argv[areaFlagIndex + 1];
  if (!requestedArea || requestedArea.startsWith('--')) {
    console.error('Использование: bun scripts/dev_tools/gen_agent_map.ts --area src/screens/today');
    process.exitCode = 1;
  } else {
    const areaIndex = renderAreaIndex(modules, requestedArea);
    if (areaIndex === null) {
      console.error(`В области "${requestedArea}" не найдено исходных модулей.`);
      process.exitCode = 1;
    } else {
      process.stdout.write(areaIndex);
    }
  }
} else if (checkOnly) {
  let current = '';
  try {
    current = await readFile(outputPath, 'utf8');
  } catch {
    console.error('docs/AGENT_INDEX.md отсутствует; запусти с --write.');
    process.exitCode = 1;
  }
  if (current !== '' && current !== generated) {
    console.error('Индекс устарел; запусти bun scripts/dev_tools/gen_agent_map.ts --write.');
    process.exitCode = 1;
  } else if (current === generated) {
    console.log(`Индекс актуален: ${modules.length} модулей.`);
  }
} else {
  await writeFile(outputPath, generated, 'utf8');
  console.log(`Создан docs/AGENT_INDEX.md: ${modules.length} модулей.`);
}
