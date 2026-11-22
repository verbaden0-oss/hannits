/**
 * audit_stride.ts — статический аудит src/ по инвариантам CLAUDE.md §4.
 *
 *   bun scripts/dev_tools/audit_stride.ts            сводка + все находки
 *   bun scripts/dev_tools/audit_stride.ts --json     машиночитаемый вывод (для eval_gate)
 *   bun scripts/dev_tools/audit_stride.ts --strict   долг тоже валит проверку (exit 1)
 *   bun scripts/dev_tools/audit_stride.ts --rule=px-arbitrary,text-outside-ru
 *   bun scripts/dev_tools/audit_stride.ts --summary  только счётчики
 *
 * Ошибки (error) ломают гейт сразу: слои, `any`, нечистый движок, пустой catch.
 * Долг (debt) — известные открытые задачи (#61 токены, #62 тексты и слои); гейт их считает, но не валит без --strict.
 * Подавить находку осознанно: комментарий `audit-allow: <rule-id> — причина` на той же или предыдущей строке.
 *
 * TypeScript 7 в проекте нативный (без JS API), поэтому здесь свой лексер: он отделяет
 * код, строки, шаблонные строки, комментарии и регулярные выражения — этого достаточно для правил ниже.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// ───────────────────────── правила ─────────────────────────

type Severity = 'error' | 'debt'

interface RuleDef {
  severity: Severity
  /** Задача в TASKS.md, которая закрывает этот долг. */
  task: string
  title: string
}

const RULES = {
  'no-any': { severity: 'error', task: '—', title: '`any`, `as never`, `@ts-ignore`/`@ts-nocheck`' },
  'layer-screens-db': { severity: 'error', task: '—', title: 'экран/дизайн импортирует базу (не только типы)' },
  'layer-engine-import': { severity: 'error', task: '—', title: 'движок импортирует React/Zustand/Dexie/state/design/content или значения из db' },
  'layer-state-screens': { severity: 'error', task: '—', title: 'хранилище импортирует экран' },
  'layer-db-upward': { severity: 'error', task: '—', title: 'слой данных импортирует state/screens/design/React' },
  'engine-impure': { severity: 'error', task: '—', title: 'нечистый вызов в движке (часы, случайность, DOM, хранилище браузера)' },
  'empty-catch': { severity: 'error', task: '—', title: 'пустой catch без комментария' },
  'double-cast': { severity: 'debt', task: '#62', title: '`as unknown as` — нужна проверка формы или обоснование' },
  'layer-design-state': { severity: 'debt', task: '#62', title: 'компонент дизайн-системы зависит от хранилища' },
  'layer-state-design': { severity: 'debt', task: '#62', title: 'хранилище импортирует тип из дизайн-системы' },
  'screen-logic': { severity: 'debt', task: '#62', title: 'расчёты в экране (filter/reduce/sort) — место им в state/engine' },
  'text-outside-ru': { severity: 'debt', task: '#62', title: 'кириллица вне src/content/ru/' },
  'px-arbitrary': { severity: 'debt', task: '#61', title: 'произвольное значение в px вместо токена' },
  'raw-color': { severity: 'debt', task: '#61', title: 'цвет мимо токенов (hex/rgb/white/black)' },
  'inline-size': { severity: 'debt', task: '#61', title: 'числовой размер в style={{…}}' },
  'press-scale': { severity: 'debt', task: '#61', title: 'нажатие через active:scale-* вместо пресета motion.ts' },
  'css-raw-value': { severity: 'debt', task: '#61', title: 'сырое значение в CSS вне tokens.css' },
  'todo': { severity: 'debt', task: '—', title: 'TODO/FIXME в коде' },
} as const satisfies Record<string, RuleDef>

type RuleId = keyof typeof RULES

interface Finding {
  rule: RuleId
  severity: Severity
  file: string
  line: number
  text: string
}

// ───────────────────────── лексер ─────────────────────────

type SegKind = 'code' | 'string' | 'template' | 'comment' | 'regex'

interface Segment {
  kind: SegKind
  text: string
  /** Смещение начала в исходнике. */
  start: number
}

const REGEX_PREV_CHARS = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '<', '>', '~', '^'])
const REGEX_PREV_WORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await'])

/** Делит исходник TS/TSX на сегменты. Шаблонные строки с `${}` разбираются рекурсивно. */
export function lex(src: string): Segment[] {
  const segs: Segment[] = []
  let i = 0
  let codeStart = 0
  // Стек фигурных скобок для `${ … }` внутри шаблонов: число открытых `{` на каждом уровне.
  const templateStack: number[] = []

  const flushCode = (end: number) => {
    if (end > codeStart) segs.push({ kind: 'code', text: src.slice(codeStart, end), start: codeStart })
  }

  const prevSignificant = (pos: number): { ch: string; word: string } => {
    let j = pos - 1
    while (j >= 0 && /\s/.test(src[j])) j--
    if (j < 0) return { ch: '', word: '' }
    let k = j
    while (k >= 0 && /[A-Za-z_$]/.test(src[k])) k--
    return { ch: src[j], word: src.slice(k + 1, j + 1) }
  }

  /** Читает тело шаблонной строки с позиции после «`» или «}»; возвращает индекс после конца или после «${». */
  const readTemplate = (from: number): { end: number; opensExpr: boolean } => {
    let j = from
    while (j < src.length) {
      const c = src[j]
      if (c === '\\') {
        j += 2
        continue
      }
      if (c === '`') return { end: j + 1, opensExpr: false }
      if (c === '$' && src[j + 1] === '{') return { end: j + 2, opensExpr: true }
      j++
    }
    return { end: src.length, opensExpr: false }
  }

  while (i < src.length) {
    const c = src[i]
    const n = src[i + 1]

    if (c === '/' && n === '/') {
      flushCode(i)
      const end = src.indexOf('\n', i)
      const stop = end === -1 ? src.length : end
      segs.push({ kind: 'comment', text: src.slice(i, stop), start: i })
      i = stop
      codeStart = i
      continue
    }
    if (c === '/' && n === '*') {
      flushCode(i)
      const end = src.indexOf('*/', i + 2)
      const stop = end === -1 ? src.length : end + 2
      segs.push({ kind: 'comment', text: src.slice(i, stop), start: i })
      i = stop
      codeStart = i
      continue
    }
    if (c === "'" || c === '"') {
      flushCode(i)
      let j = i + 1
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1
      segs.push({ kind: 'string', text: src.slice(i + 1, j), start: i + 1 })
      i = j + 1
      codeStart = i
      continue
    }
    if (c === '`') {
      flushCode(i)
      const { end, opensExpr } = readTemplate(i + 1)
      segs.push({ kind: 'template', text: src.slice(i + 1, opensExpr ? end - 2 : end - 1), start: i + 1 })
      i = end
      codeStart = i
      if (opensExpr) templateStack.push(0)
      continue
    }
    if (templateStack.length > 0) {
      if (c === '{') templateStack[templateStack.length - 1]++
      if (c === '}') {
        if (templateStack[templateStack.length - 1] === 0) {
          // Конец `${ … }` — продолжаем тело шаблона.
          templateStack.pop()
          flushCode(i)
          const { end, opensExpr } = readTemplate(i + 1)
          segs.push({ kind: 'template', text: src.slice(i + 1, opensExpr ? end - 2 : end - 1), start: i + 1 })
          i = end
          codeStart = i
          if (opensExpr) templateStack.push(0)
          continue
        }
        templateStack[templateStack.length - 1]--
      }
    }
    if (c === '/' && n !== '>') {
      const prev = prevSignificant(i)
      const isRegex = (prev.ch === '' || REGEX_PREV_CHARS.has(prev.ch) || REGEX_PREV_WORDS.has(prev.word)) && prev.ch !== '<'
      if (isRegex) {
        flushCode(i)
        let j = i + 1
        let inClass = false
        while (j < src.length && src[j] !== '\n') {
          if (src[j] === '\\') {
            j += 2
            continue
          }
          if (src[j] === '[') inClass = true
          else if (src[j] === ']') inClass = false
          else if (src[j] === '/' && !inClass) break
          j++
        }
        j++
        while (j < src.length && /[a-z]/.test(src[j])) j++
        segs.push({ kind: 'regex', text: src.slice(i, j), start: i })
        i = j
        codeStart = i
        continue
      }
    }
    i++
  }
  flushCode(src.length)
  return segs
}

// ───────────────────────── обход файлов ─────────────────────────

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(ROOT, 'src')

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(tsx?|css)$/.test(name)) out.push(full)
  }
  return out
}

function rel(file: string): string {
  return relative(ROOT, file).split(sep).join('/')
}

/** Слой файла: первая папка под src/ или «app» для файлов в корне src. */
function layerOf(relPath: string): string {
  const parts = relPath.split('/')
  return parts.length > 2 ? parts[1] : 'app'
}

function lineStarts(src: string): number[] {
  const starts = [0]
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1)
  return starts
}

function lineAt(starts: number[], offset: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= offset) lo = mid
    else hi = mid - 1
  }
  return lo + 1
}

// ───────────────────────── проверки ─────────────────────────

const CYRILLIC = /[А-Яа-яЁё]/
const PX_ARBITRARY = /[\w:!/.-]*-\[(?![^\]]*var\()[^\]\s]*?\d*\.?\d+px[^\]\s]*\]/g
const HEX = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?\b/g
const RGB = /\b(?:rgba?|hsla?)\(/g
const NAMED_COLOR_CLASS = /\b(?:bg|text|fill|stroke|border|ring|from|to|via)-(?:white|black)\b/g
const ANY_CODE = /(?::\s*any\b|\bas\s+any\b|<any>|\bany\[\]|<\s*any\s*[,>])/
const AS_NEVER = /\bas\s+never\b/
const DOUBLE_CAST = /\bas\s+unknown\s+as\b/
const ENGINE_IMPURE = /\b(Date\.now\s*\(|new\s+Date\s*\(|Math\.random\s*\(|performance\.now\s*\(|window\.|document\.|localStorage|sessionStorage|indexedDB|navigator\.)/
const ENGINE_FORBIDDEN_PKG = /^(react|react-dom|zustand|dexie|framer-motion|react-router|react-router-dom|lucide-react)(\/|$)/
/** Агрегация данных в экране. Math.* не считаем: округление для показа — забота экрана. */
const SCREEN_LOGIC = /\.(reduce|filter|sort)\s*\(/
const INLINE_SIZE = /\b(width|height|minWidth|minHeight|maxWidth|maxHeight|fontSize|top|left|right|bottom|margin\w*|padding\w*|gap|borderRadius)\s*:\s*-?\d/
const PRESS_SCALE = /\bactive:scale-\d+/g
const EMPTY_CATCH = /catch\s*(\([^)]*\))?\s*\{\s*\}/g
const TODO = /\b(TODO|FIXME|XXX)\b/

interface ImportInfo {
  spec: string
  typeOnly: boolean
  offset: number
}

/** Импорты (статические, побочные и динамические) — по тексту без комментариев. */
function importsOf(src: string, segs: Segment[]): ImportInfo[] {
  // Комментарии заменяем пробелами той же длины, чтобы смещения не сдвинулись.
  let clean = src
  for (const s of segs) if (s.kind === 'comment') clean = clean.slice(0, s.start) + ' '.repeat(s.text.length) + clean.slice(s.start + s.text.length)
  const out: ImportInfo[] = []
  const stat = /\bimport\s+(type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g
  for (let m = stat.exec(clean); m; m = stat.exec(clean)) {
    const specifiers = m[2]
    const inlineTypeOnly = /^\{[\s\S]*\}$/.test(specifiers.trim()) && specifiers.replace(/[{}\s]/g, '').split(',').filter(Boolean).every((s) => s.startsWith('type'))
    out.push({ spec: m[3], typeOnly: Boolean(m[1]) || inlineTypeOnly, offset: m.index })
  }
  const side = /\bimport\s+['"]([^'"]+)['"]/g
  for (let m = side.exec(clean); m; m = side.exec(clean)) out.push({ spec: m[1], typeOnly: false, offset: m.index })
  const dyn = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g
  for (let m = dyn.exec(clean); m; m = dyn.exec(clean)) out.push({ spec: m[1], typeOnly: false, offset: m.index })
  return out
}

/** Слой, в который ведёт относительный импорт (или null для пакетов). */
function targetLayer(fromRel: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const abs = resolve(ROOT, dirname(fromRel), spec)
  const r = rel(abs)
  if (!r.startsWith('src/')) return null
  return layerOf(r.includes('.') ? r : `${r}/index.ts`)
}

function auditTs(relPath: string, src: string, push: (rule: RuleId, offset: number, text: string) => void): void {
  const segs = lex(src)
  const layer = layerOf(relPath)
  const isTest = /\.test\.tsx?$/.test(relPath)
  const isRu =
    relPath === 'src/content/ru.ts' || /^src\/content\/ru\/[^/]+\.ts$/.test(relPath)
  const isComponent = relPath.endsWith('.tsx')
  const uiLayer = layer === 'screens' || layer === 'design' || layer === 'app'

  for (const s of segs) {
    if (s.kind === 'comment') {
      const m = /@ts-(ignore|nocheck)/.exec(s.text)
      if (m) push('no-any', s.start + m.index, m[0])
      const t = TODO.exec(s.text)
      if (t) push('todo', s.start + t.index, s.text.trim())
      continue
    }
    if (s.kind === 'regex') continue

    if (s.kind === 'code') {
      for (const [re, rule] of [[ANY_CODE, 'no-any'], [AS_NEVER, 'no-any'], [DOUBLE_CAST, 'double-cast']] as const) {
        const g = new RegExp(re.source, 'g')
        for (let m = g.exec(s.text); m; m = g.exec(s.text)) push(rule, s.start + m.index, m[0])
      }
      if (layer === 'engine' && !isTest && relPath !== 'src/engine/dates.ts') {
        const g = new RegExp(ENGINE_IMPURE.source, 'g')
        for (let m = g.exec(s.text); m; m = g.exec(s.text)) push('engine-impure', s.start + m.index, m[0])
      }
      if (layer === 'screens' && !isTest) {
        const g = new RegExp(SCREEN_LOGIC.source, 'g')
        for (let m = g.exec(s.text); m; m = g.exec(s.text)) push('screen-logic', s.start + m.index, m[0])
      }
      // JSX-текст живёт в «коде»: кириллица здесь — строка интерфейса мимо словаря ru.
      if (!isRu && !isTest && CYRILLIC.test(s.text)) {
        const idx = s.text.search(CYRILLIC)
        const lineEnd = s.text.indexOf('\n', idx)
        push('text-outside-ru', s.start + idx, s.text.slice(idx, lineEnd === -1 ? undefined : lineEnd).trim())
      }
      continue
    }

    // string / template
    if (!isRu && !isTest && CYRILLIC.test(s.text)) push('text-outside-ru', s.start, s.text.trim())
    if (uiLayer && isComponent) {
      for (const [re, rule] of [[PX_ARBITRARY, 'px-arbitrary'], [HEX, 'raw-color'], [RGB, 'raw-color'], [NAMED_COLOR_CLASS, 'raw-color'], [PRESS_SCALE, 'press-scale']] as const) {
        const g = new RegExp(re.source, 'g')
        for (let m = g.exec(s.text); m; m = g.exec(s.text)) push(rule, s.start + m.index, m[0])
      }
      if (s.kind === 'string' && /^(white|black)$/.test(s.text)) push('raw-color', s.start, s.text)
    }
  }

  // Числовые размеры — только внутри style={{ … }} (dragConstraints, scrollTo и т. п. — не стили).
  if (uiLayer && isComponent) {
    const style = /style=\{\{([\s\S]*?)\}\}/g
    for (let m = style.exec(src); m; m = style.exec(src)) {
      const body = m[1]
      const g = new RegExp(INLINE_SIZE.source, 'g')
      for (let k = g.exec(body); k; k = g.exec(body)) push('inline-size', m.index + 'style={{'.length + k.index, k[0])
    }
  }

  const empty = new RegExp(EMPTY_CATCH.source, 'g')
  for (let m = empty.exec(src); m; m = empty.exec(src)) push('empty-catch', m.index, m[0])

  for (const imp of importsOf(src, segs)) {
    const to = targetLayer(relPath, imp.spec)
    const pkg = imp.spec
    if ((layer === 'screens' || layer === 'design') && (to === 'db' || pkg === 'dexie') && !imp.typeOnly) push('layer-screens-db', imp.offset, imp.spec)
    if (layer === 'engine' && !isTest) {
      if (ENGINE_FORBIDDEN_PKG.test(pkg) && !imp.typeOnly) push('layer-engine-import', imp.offset, pkg)
      if (to && ['state', 'screens', 'design', 'content', 'app'].includes(to)) push('layer-engine-import', imp.offset, imp.spec)
      if (to === 'db' && !imp.typeOnly) push('layer-engine-import', imp.offset, imp.spec)
    }
    if (layer === 'state' && to === 'screens') push('layer-state-screens', imp.offset, imp.spec)
    if (layer === 'state' && to === 'design' && !isTest) push(imp.typeOnly ? 'layer-state-design' : 'layer-state-screens', imp.offset, imp.spec)
    if (layer === 'design' && to === 'state') push('layer-design-state', imp.offset, imp.spec)
    if (layer === 'db' && !isTest && ((to && ['state', 'screens', 'design'].includes(to)) || /^(react|zustand)/.test(pkg))) push('layer-db-upward', imp.offset, imp.spec)
  }
}

function auditCss(relPath: string, src: string, push: (rule: RuleId, offset: number, text: string) => void): void {
  if (relPath === 'src/design/tokens.css') return
  // Без комментариев и без определений своих свойств (`--x: …` — это проводка токенов, например в @theme).
  const clean = src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length))
    .replace(/^\s*--[\w-]+\s*:[^;]*;/gm, (m) => ' '.repeat(m.length))
  for (const re of [HEX, RGB]) {
    const g = new RegExp(re.source, 'g')
    for (let m = g.exec(clean); m; m = g.exec(clean)) push('css-raw-value', m.index, m[0])
  }
  // px от 3 и больше (1–2 px — волосяные линии и обводка фокуса — допустимы).
  const px = /(?<![\w-])(\d*\.?\d+)px\b/g
  for (let m = px.exec(clean); m; m = px.exec(clean)) {
    if (Number(m[1]) >= 3) push('css-raw-value', m.index, m[0])
  }
}

// ───────────────────────── запуск ─────────────────────────

export interface AuditResult {
  files: number
  errors: number
  debt: number
  byRule: Partial<Record<RuleId, number>>
  findings: Finding[]
}

/** Проверка одного файла (путь вида `src/screens/x.tsx` — от него зависят слой и исключения). */
export function auditSource(relPath: string, src: string, onlyRules?: ReadonlySet<string>): Finding[] {
  const findings: Finding[] = []
  const starts = lineStarts(src)
  const lines = src.split('\n')
  const push = (rule: RuleId, offset: number, text: string) => {
    if (onlyRules && !onlyRules.has(rule)) return
    const line = lineAt(starts, offset)
    const allow = new RegExp(`audit-allow:\\s*[\\w,-]*\\b${rule}\\b`)
    if (allow.test(lines[line - 1] ?? '') || allow.test(lines[line - 2] ?? '')) return
    const def: RuleDef = RULES[rule]
    findings.push({ rule, severity: def.severity, file: relPath, line, text: text.replace(/\s+/g, ' ').slice(0, 90) })
  }
  if (relPath.endsWith('.css')) auditCss(relPath, src, push)
  else auditTs(relPath, src, push)
  // Одна находка одного правила на строку — достаточно, чтобы найти место.
  const seen = new Set<string>()
  return findings.filter((f) => {
    const key = `${f.rule}|${f.line}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function runAudit(onlyRules?: ReadonlySet<string>): AuditResult {
  const files = walk(SRC)
  const unique: Finding[] = []
  for (const file of files) unique.push(...auditSource(rel(file), readFileSync(file, 'utf8'), onlyRules))
  const byRule: Partial<Record<RuleId, number>> = {}
  for (const f of unique) byRule[f.rule] = (byRule[f.rule] ?? 0) + 1
  return {
    files: files.length,
    errors: unique.filter((f) => f.severity === 'error').length,
    debt: unique.filter((f) => f.severity === 'debt').length,
    byRule,
    findings: unique,
  }
}

function printReport(result: AuditResult, summaryOnly: boolean): void {
  const out: string[] = []
  out.push(`audit_stride · файлов ${result.files} · ошибок ${result.errors} · долг ${result.debt}`)
  const ruleIds = Object.keys(RULES) as RuleId[]
  for (const severity of ['error', 'debt'] as const) {
    const ids = ruleIds.filter((id) => RULES[id].severity === severity && (result.byRule[id] ?? 0) > 0)
    if (ids.length === 0) continue
    out.push('')
    out.push(severity === 'error' ? '■ ОШИБКИ — ломают гейт' : '□ ДОЛГ — открытые задачи')
    for (const id of ids) {
      const def: RuleDef = RULES[id]
      out.push(`  [${id}] ${def.title} · ${result.byRule[id]}${def.task !== '—' ? ` · задача ${def.task}` : ''}`)
      if (summaryOnly) continue
      for (const f of result.findings.filter((x) => x.rule === id)) out.push(`    ${f.file}:${f.line}  ${f.text}`)
    }
  }
  if (result.errors === 0 && result.debt === 0) out.push('Нарушений нет.')
  console.log(out.join('\n'))
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  const ruleArg = args.find((a) => a.startsWith('--rule='))
  const only = ruleArg ? new Set(ruleArg.slice('--rule='.length).split(',')) : undefined
  const unknown = only ? [...only].filter((r) => !(r in RULES)) : []
  if (unknown.length > 0) {
    console.error(`Неизвестные правила: ${unknown.join(', ')}. Есть: ${Object.keys(RULES).join(', ')}`)
    process.exit(2)
  }
  const result = runAudit(only)
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else printReport(result, args.includes('--summary'))
  const strict = args.includes('--strict')
  process.exit(result.errors > 0 || (strict && result.debt > 0) ? 1 : 0)
}
