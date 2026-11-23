import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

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
  'build',
  'coverage',
  'dist',
  'generated-artifacts',
  'node_modules',
]);
const routeMethods = new Set(['all', 'delete', 'get', 'patch', 'post', 'put', 'use']);

function scriptKind(path: string): ts.ScriptKind {
  const extension = extname(path);
  if (extension === '.tsx') return ts.ScriptKind.TSX;
  if (extension === '.jsx') return ts.ScriptKind.JSX;
  if (extension === '.js' || extension === '.mjs' || extension === '.cjs') {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}

function declarationName(node: ts.Node): string[] {
  if (ts.isExportAssignment(node)) return ['default'];

  if (ts.isExportDeclaration(node)) {
    if (node.exportClause && ts.isNamedExports(node.exportClause)) {
      return node.exportClause.elements.map((element) => element.name.text);
    }
    return node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
      ? [`* from ${node.moduleSpecifier.text}`]
      : ['*'];
  }

  if (!ts.canHaveModifiers(node)) return [];
  const modifiers = ts.getModifiers(node) ?? [];
  if (!modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
    return [];
  }
  if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)) {
    return ['default'];
  }

  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations.flatMap((declaration) =>
      ts.isIdentifier(declaration.name) ? [declaration.name.text] : [],
    );
  }

  const named = node as ts.NamedDeclaration;
  return named.name && ts.isIdentifier(named.name) ? [named.name.text] : [];
}

function getRoutes(source: ts.SourceFile): string[] {
  const routes = new Set<string>();

  function visit(node: ts.Node): void {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      routeMethods.has(node.expression.name.text)
    ) {
      const firstArgument = node.arguments[0];
      if (
        firstArgument &&
        (ts.isStringLiteral(firstArgument) ||
          ts.isNoSubstitutionTemplateLiteral(firstArgument))
      ) {
        routes.add(`${node.expression.name.text.toUpperCase()} ${firstArgument.text}`);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  return [...routes].sort();
}

function areaFor(path: string): string {
  const parts = path.split('/');
  return parts.length > 2 ? parts.slice(0, 2).join('/') : `${parts[0]}/`;
}

function isTestFile(path: string): boolean {
  return /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/.test(path);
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
    const source = ts.createSourceFile(
      projectPath,
      content,
      ts.ScriptTarget.Latest,
      true,
      scriptKind(projectPath),
    );
    const lines = content === '' ? 0 : content.split(/\r?\n/).length;
    const exports = new Set<string>();

    if (lines > 300) {
      for (const statement of source.statements) {
        for (const name of declarationName(statement)) exports.add(name);
      }
    }

    modules.push({
      path: projectPath,
      area: areaFor(projectPath),
      bytes: fileStats.size,
      lines,
      exports: [...exports].sort(),
      routes: projectPath.startsWith('server/') ? getRoutes(source) : [],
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
    '## Статические серверные маршруты',
    '',
    'Динамически собранные пути могут не отображаться; проверяй реализацию через поиск.',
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

const modules = await collectModules();
const generated = renderIndex(modules);
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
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
