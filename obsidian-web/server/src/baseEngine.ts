/**
 * Obsidian 1.15.1 compatible `.base` YAML + legacy JSON parser, safe formula evaluator,
 * filter tree engine (`and` / `or` / `not`), grouping, and column summaries.
 */

import yaml from 'js-yaml';
import type { BaseConfig, BaseFilterRule, NoteMeta } from './vaultService';

export type BaseFilterExpr =
  | string
  | { and: BaseFilterExpr[] }
  | { or: BaseFilterExpr[] }
  | { not: BaseFilterExpr[] | BaseFilterExpr };

export interface BaseSortSpec {
  property: string;
  direction?: 'ASC' | 'DESC' | 'asc' | 'desc';
}

export interface BaseGroupBySpec {
  property: string;
  direction?: 'ASC' | 'DESC' | 'asc' | 'desc';
}

export interface ObsidianBaseView {
  type: 'table' | 'cards';
  name: string;
  order?: string[];
  sort?: BaseSortSpec[];
  filters?: BaseFilterExpr;
  groupBy?: BaseGroupBySpec | string;
  summaries?: Record<string, string>;
  limit?: number;
}

export interface ObsidianBaseDocument {
  format: 'yaml' | 'json';
  name?: string;
  filters?: BaseFilterExpr;
  formulas?: Record<string, string>;
  properties?: Record<string, { displayName?: string }>;
  views: ObsidianBaseView[];
  newItemFolder?: string;
  newItemTemplate?: string;
  // Legacy JSON fields kept for full backward compatibility
  legacy?: BaseConfig;
}

export interface EvaluatedBaseRow {
  note: NoteMeta;
  formulas: Record<string, unknown>;
}

export interface EvaluatedBaseGroup {
  key: string;
  rows: EvaluatedBaseRow[];
}

export interface EvaluatedBaseResult {
  document: ObsidianBaseDocument;
  activeView: ObsidianBaseView;
  columns: string[];
  rows: EvaluatedBaseRow[];
  groups: EvaluatedBaseGroup[] | null;
  summaries: Record<string, string | number | null>;
}

// ---------- Safe Recursive-Descent Expression Evaluator (No eval / new Function) ----------

type TokenType = 'num' | 'str' | 'bool' | 'null' | 'id' | 'op' | 'punc' | 'eof';
interface Token {
  type: TokenType;
  value: string;
}

function tokenizeExpr(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // String literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let val = '';
      while (i < len && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < len) {
          i++;
          const esc = input[i];
          val += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
        } else {
          val += input[i];
        }
        i++;
      }
      if (i < len && input[i] === quote) i++;
      tokens.push({ type: 'str', value: val });
      continue;
    }
    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < len && /[0-9]/.test(input[i + 1]))) {
      let start = i;
      while (i < len && /[0-9.]/.test(input[i])) i++;
      tokens.push({ type: 'num', value: input.slice(start, i) });
      continue;
    }
    // Multi-char operators
    const two = input.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/%<>!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if ('(),.[]'.includes(ch)) {
      tokens.push({ type: 'punc', value: ch });
      i++;
      continue;
    }
    // Identifier (supports Unicode letters + digits + _ + -)
    if (/[\p{L}_$]/u.test(ch)) {
      let start = i;
      while (i < len && /[\p{L}\p{N}_$]/u.test(input[i])) i++;
      const word = input.slice(start, i);
      if (word === 'true' || word === 'false') tokens.push({ type: 'bool', value: word });
      else if (word === 'null') tokens.push({ type: 'null', value: word });
      else if (word === 'and') tokens.push({ type: 'op', value: '&&' });
      else if (word === 'or') tokens.push({ type: 'op', value: '||' });
      else if (word === 'not') tokens.push({ type: 'op', value: '!' });
      else tokens.push({ type: 'id', value: word });
      continue;
    }
    i++;
  }
  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

export interface EvalContext {
  note: NoteMeta;
  formulas: Record<string, unknown>;
}

function makeFileObject(note: NoteMeta): Record<string, unknown> {
  return {
    name: note.name.replace(/\.[^/.]+$/, ''),
    fullname: note.name,
    basename: note.name.replace(/\.[^/.]+$/, ''),
    path: note.path,
    folder: note.folder,
    ext: note.ext.replace(/^\./, ''),
    size: note.size,
    mtime: note.mtime,
    tags: note.tags,
    links: note.links,
    embeds: note.embeds,
    aliases: note.aliases,
    wordCount: note.wordCount,
    title: note.title,
    hasTag: (tag: unknown) => {
      const clean = String(tag ?? '').replace(/^#/, '').toLowerCase();
      return note.tags.some((t) => {
        const low = t.toLowerCase();
        return low === clean || low.startsWith(`${clean}/`);
      });
    },
    inFolder: (folder: unknown) => {
      const clean = String(folder ?? '').replace(/^\/+|\/+$/g, '').toLowerCase();
      if (!clean) return true;
      const lowPath = note.path.toLowerCase();
      return lowPath.startsWith(`${clean}/`) || note.folder.toLowerCase() === clean;
    },
    hasLink: (target: unknown) => {
      const clean = String(target ?? '').replace(/^\[\[|\]\]$/g, '').toLowerCase();
      return note.links.some((l) => l.toLowerCase() === clean || l.toLowerCase().endsWith(`/${clean}`));
    },
    hasProperty: (key: unknown) => {
      const k = String(key ?? '');
      return Object.prototype.hasOwnProperty.call(note.properties, k) && note.properties[k] !== undefined;
    },
  };
}

class ExprParser {
  private readonly tokens: Token[];
  private pos = 0;
  private readonly ctx: EvalContext;
  private readonly fileObj: Record<string, unknown>;

  constructor(tokens: Token[], ctx: EvalContext) {
    this.tokens = tokens;
    this.ctx = ctx;
    this.fileObj = makeFileObject(ctx.note);
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'eof', value: '' };
  }

  private consume(): Token {
    return this.tokens[this.pos++] ?? { type: 'eof', value: '' };
  }

  public parse(): unknown {
    return this.parseOr();
  }

  private parseOr(): unknown {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  private parseAnd(): unknown {
    let left = this.parseEquality();
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  private parseEquality(): unknown {
    let left = this.parseComparison();
    while (this.peek().type === 'op' && (this.peek().value === '==' || this.peek().value === '!=')) {
      const op = this.consume().value;
      const right = this.parseComparison();
      const eq =
        typeof left === 'string' && typeof right === 'string'
          ? left.toLowerCase() === right.toLowerCase()
          : left == right; // eslint-disable-line eqeqeq
      left = op === '==' ? eq : !eq;
    }
    return left;
  }

  private parseComparison(): unknown {
    let left = this.parseAdditive();
    while (this.peek().type === 'op' && ['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      const bothNum = typeof left === 'number' && typeof right === 'number';
      if (bothNum) {
        const l = left as number;
        const r = right as number;
        if (op === '<') left = l < r;
        else if (op === '<=') left = l <= r;
        else if (op === '>') left = l > r;
        else left = l >= r;
      } else {
        const l = String(left ?? '');
        const r = String(right ?? '');
        if (op === '<') left = l < r;
        else if (op === '<=') left = l <= r;
        else if (op === '>') left = l > r;
        else left = l >= r;
      }
    }
    return left;
  }

  private parseAdditive(): unknown {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      if (op === '+') {
        left = typeof left === 'string' || typeof right === 'string'
          ? `${left ?? ''}${right ?? ''}`
          : Number(left ?? 0) + Number(right ?? 0);
      } else {
        left = Number(left ?? 0) - Number(right ?? 0);
      }
    }
    return left;
  }

  private parseMultiplicative(): unknown {
    let left = this.parseUnary();
    while (this.peek().type === 'op' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseUnary();
      const a = Number(left ?? 0);
      const b = Number(right ?? 0);
      if (op === '*') left = a * b;
      else if (op === '/') left = b === 0 ? null : a / b;
      else left = b === 0 ? null : a % b;
    }
    return left;
  }

  private parseUnary(): unknown {
    if (this.peek().type === 'op' && this.peek().value === '!') {
      this.consume();
      return !this.parseUnary();
    }
    if (this.peek().type === 'op' && this.peek().value === '-') {
      this.consume();
      return -Number(this.parseUnary() ?? 0);
    }
    return this.parsePostfix();
  }

  private parseArgs(): unknown[] {
    const args: unknown[] = [];
    if (this.peek().type === 'punc' && this.peek().value === ')') {
      this.consume();
      return args;
    }
    while (this.peek().type !== 'eof') {
      args.push(this.parseOr());
      if (this.peek().type === 'punc' && this.peek().value === ',') {
        this.consume();
      } else {
        break;
      }
    }
    if (this.peek().type === 'punc' && this.peek().value === ')') this.consume();
    return args;
  }

  private parsePostfix(): unknown {
    let val = this.parsePrimary();
    while (true) {
      if (this.peek().type === 'punc' && this.peek().value === '.') {
        this.consume();
        const propTok = this.consume();
        const prop = propTok.value;
        if (this.peek().type === 'punc' && this.peek().value === '(') {
          this.consume();
          const args = this.parseArgs();
          val = this.invokeMethod(val, prop, args);
        } else {
          val = this.readMember(val, prop);
        }
      } else if (this.peek().type === 'punc' && this.peek().value === '[') {
        this.consume();
        const idx = this.parseOr();
        if (this.peek().type === 'punc' && this.peek().value === ']') this.consume();
        if (Array.isArray(val) && typeof idx === 'number') val = val[idx];
        else if (val && typeof val === 'object') val = (val as Record<string, unknown>)[String(idx)];
        else val = undefined;
      } else {
        break;
      }
    }
    return val;
  }

  private readMember(target: unknown, prop: string): unknown {
    if (target === null || target === undefined) return undefined;
    if (Array.isArray(target)) {
      if (prop === 'length') return target.length;
      return undefined;
    }
    if (typeof target === 'string') {
      if (prop === 'length') return target.length;
      return undefined;
    }
    if (typeof target === 'object') {
      const rec = target as Record<string, unknown>;
      return Object.prototype.hasOwnProperty.call(rec, prop) ? rec[prop] : undefined;
    }
    return undefined;
  }

  private invokeMethod(target: unknown, method: string, args: unknown[]): unknown {
    if (target && typeof target === 'object' && !Array.isArray(target)) {
      const fn = (target as Record<string, unknown>)[method];
      if (typeof fn === 'function') {
        return (fn as (...a: unknown[]) => unknown)(...args);
      }
    }
    if (typeof target === 'string') {
      const arg0 = String(args[0] ?? '');
      switch (method) {
        case 'contains': return target.toLowerCase().includes(arg0.toLowerCase());
        case 'startsWith': return target.toLowerCase().startsWith(arg0.toLowerCase());
        case 'endsWith': return target.toLowerCase().endsWith(arg0.toLowerCase());
        case 'lower': return target.toLowerCase();
        case 'upper': return target.toUpperCase();
        case 'trim': return target.trim();
        case 'replace': return target.split(arg0).join(String(args[1] ?? ''));
        case 'isEmpty': return target.trim().length === 0;
        default: return undefined;
      }
    }
    if (Array.isArray(target)) {
      switch (method) {
        case 'contains': {
          const needle = String(args[0] ?? '').toLowerCase();
          return target.some((item) => String(item ?? '').toLowerCase() === needle);
        }
        case 'containsAny':
          return args.some((a) => target.some((item) => String(item ?? '').toLowerCase() === String(a ?? '').toLowerCase()));
        case 'containsAll':
          return args.every((a) => target.some((item) => String(item ?? '').toLowerCase() === String(a ?? '').toLowerCase()));
        case 'join': return target.join(String(args[0] ?? ', '));
        case 'isEmpty': return target.length === 0;
        default: return undefined;
      }
    }
    if (target === null || target === undefined) {
      if (method === 'isEmpty') return true;
      if (method === 'contains') return false;
    }
    return undefined;
  }

  private invokeBuiltin(name: string, args: unknown[]): unknown {
    switch (name) {
      case 'if': return args[0] ? args[1] : args[2];
      case 'min': {
        const nums = args.map(Number).filter((n) => !Number.isNaN(n));
        return nums.length ? Math.min(...nums) : null;
      }
      case 'max': {
        const nums = args.map(Number).filter((n) => !Number.isNaN(n));
        return nums.length ? Math.max(...nums) : null;
      }
      case 'round': {
        const n = Number(args[0]);
        const digits = Number(args[1] ?? 0);
        const factor = Math.pow(10, digits);
        return Number.isNaN(n) ? null : Math.round(n * factor) / factor;
      }
      case 'abs': return Math.abs(Number(args[0] ?? 0));
      case 'concat': return args.map((a) => (a == null ? '' : String(a))).join('');
      case 'empty': {
        const v = args[0];
        if (v === null || v === undefined || v === '') return true;
        if (Array.isArray(v)) return v.length === 0;
        return false;
      }
      case 'number': {
        const n = Number(args[0]);
        return Number.isNaN(n) ? null : n;
      }
      case 'string': return args[0] == null ? '' : String(args[0]);
      case 'now': return new Date().toISOString().slice(0, 10);
      case 'today': return new Date().toISOString().slice(0, 10);
      default: return undefined;
    }
  }

  private parsePrimary(): unknown {
    const tok = this.peek();
    if (tok.type === 'num') {
      this.consume();
      return Number(tok.value);
    }
    if (tok.type === 'str') {
      this.consume();
      return tok.value;
    }
    if (tok.type === 'bool') {
      this.consume();
      return tok.value === 'true';
    }
    if (tok.type === 'null') {
      this.consume();
      return null;
    }
    if (tok.type === 'punc' && tok.value === '(') {
      this.consume();
      const inner = this.parseOr();
      if (this.peek().type === 'punc' && this.peek().value === ')') this.consume();
      return inner;
    }
    if (tok.type === 'id') {
      this.consume();
      if (this.peek().type === 'punc' && this.peek().value === '(') {
        this.consume();
        const args = this.parseArgs();
        return this.invokeBuiltin(tok.value, args);
      }
      if (tok.value === 'file') return this.fileObj;
      if (tok.value === 'note') return this.ctx.note.properties;
      if (tok.value === 'formula') return this.ctx.formulas;
      // Direct note property or built-in shortcut
      if (tok.value === 'title') return this.ctx.note.title;
      if (tok.value === 'tags') return this.ctx.note.tags;
      return this.ctx.note.properties[tok.value];
    }
    return undefined;
  }
}

export function evaluateBaseExpression(expr: string, ctx: EvalContext): unknown {
  try {
    const tokens = tokenizeExpr(expr);
    return new ExprParser(tokens, ctx).parse();
  } catch {
    return null;
  }
}

export function evaluateFilterTree(filter: BaseFilterExpr | undefined, ctx: EvalContext): boolean {
  if (!filter) return true;
  if (typeof filter === 'string') {
    const trimmed = filter.trim();
    if (!trimmed) return true;
    return Boolean(evaluateBaseExpression(trimmed, ctx));
  }
  if ('and' in filter && Array.isArray(filter.and)) {
    return filter.and.every((sub) => evaluateFilterTree(sub, ctx));
  }
  if ('or' in filter && Array.isArray(filter.or)) {
    return filter.or.some((sub) => evaluateFilterTree(sub, ctx));
  }
  if ('not' in filter) {
    const sub = filter.not;
    if (Array.isArray(sub)) return !sub.every((s) => evaluateFilterTree(s, ctx));
    return !evaluateFilterTree(sub, ctx);
  }
  return true;
}

// ---------- Parser (Obsidian 1.15.1 YAML `.base` + Legacy JSON `.base`) ----------

export function parseBaseContent(rawContent: string, fallbackName = 'База'): ObsidianBaseDocument {
  const trimmed = rawContent.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return {
      format: 'yaml',
      name: fallbackName,
      views: [{ type: 'table', name: 'Таблица', order: ['file.name', 'status', 'priority', 'tags'] }],
    };
  }

  // Detect legacy JSON format vs Obsidian YAML format
  if (trimmed.startsWith('{')) {
    try {
      const legacy = JSON.parse(trimmed) as BaseConfig;
      const filtersList: BaseFilterExpr[] = [];
      if (legacy.sourceFolder?.trim()) {
        filtersList.push(`file.inFolder(${JSON.stringify(legacy.sourceFolder.trim())})`);
      }
      if (legacy.sourceTag?.trim()) {
        filtersList.push(`file.hasTag(${JSON.stringify(legacy.sourceTag.trim())})`);
      }
      const view: ObsidianBaseView = {
        type: legacy.viewMode === 'cards' ? 'cards' : 'table',
        name: legacy.name || fallbackName,
        order: legacy.columns && legacy.columns.length > 0 ? legacy.columns : ['title', 'status', 'priority', 'tags'],
        sort: legacy.sortBy ? [{ property: legacy.sortBy, direction: legacy.sortDir === 'desc' ? 'DESC' : 'ASC' }] : undefined,
      };
      return {
        format: 'json',
        name: legacy.name || fallbackName,
        filters: filtersList.length > 0 ? { and: filtersList } : undefined,
        views: [view],
        newItemFolder: legacy.sourceFolder || undefined,
        legacy,
      };
    } catch {
      // fall through to YAML parse
    }
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    const loaded = yaml.load(trimmed);
    if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) {
      parsed = loaded as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return {
      format: 'yaml',
      name: fallbackName,
      views: [{ type: 'table', name: 'Таблица', order: ['file.name', 'status', 'priority', 'tags'] }],
    };
  }

  const rawViews = Array.isArray(parsed.views) ? parsed.views : [];
  const views: ObsidianBaseView[] = rawViews
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map((v, idx) => ({
      type: v.type === 'cards' ? 'cards' : 'table',
      name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : `View ${idx + 1}`,
      order: Array.isArray(v.order) ? v.order.map(String) : undefined,
      sort: Array.isArray(v.sort)
        ? v.sort
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object' && s.property))
            .map((s) => ({
              property: String(s.property),
              direction: String(s.direction || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC',
            }))
        : undefined,
      filters: v.filters as BaseFilterExpr | undefined,
      groupBy: v.groupBy as BaseGroupBySpec | string | undefined,
      summaries:
        v.summaries && typeof v.summaries === 'object'
          ? Object.fromEntries(Object.entries(v.summaries as Record<string, unknown>).map(([k, val]) => [k, String(val)]))
          : undefined,
      limit: typeof v.limit === 'number' && v.limit > 0 ? v.limit : undefined,
    }));

  if (views.length === 0) {
    views.push({ type: 'table', name: 'Таблица', order: ['file.name', 'status', 'priority', 'tags'] });
  }

  const formulas: Record<string, string> = {};
  if (parsed.formulas && typeof parsed.formulas === 'object') {
    for (const [k, v] of Object.entries(parsed.formulas as Record<string, unknown>)) {
      if (typeof v === 'string') formulas[k] = v;
    }
  }

  return {
    format: 'yaml',
    name: typeof parsed.name === 'string' ? parsed.name : fallbackName,
    filters: parsed.filters as BaseFilterExpr | undefined,
    formulas: Object.keys(formulas).length > 0 ? formulas : undefined,
    properties: parsed.properties as Record<string, { displayName?: string }> | undefined,
    views,
    newItemFolder: typeof parsed.newItemFolder === 'string' ? parsed.newItemFolder : undefined,
    newItemTemplate: typeof parsed.newItemTemplate === 'string' ? parsed.newItemTemplate : undefined,
  };
}

export function serializeBaseDocumentToYaml(doc: ObsidianBaseDocument): string {
  const out: Record<string, unknown> = {};
  if (doc.filters) out.filters = doc.filters;
  if (doc.formulas && Object.keys(doc.formulas).length > 0) out.formulas = doc.formulas;
  if (doc.properties && Object.keys(doc.properties).length > 0) out.properties = doc.properties;
  out.views = doc.views.map((v) => {
    const viewOut: Record<string, unknown> = { type: v.type, name: v.name };
    if (v.filters) viewOut.filters = v.filters;
    if (v.order && v.order.length > 0) viewOut.order = v.order;
    if (v.sort && v.sort.length > 0) viewOut.sort = v.sort;
    if (v.groupBy) viewOut.groupBy = v.groupBy;
    if (v.summaries && Object.keys(v.summaries).length > 0) viewOut.summaries = v.summaries;
    if (v.limit) viewOut.limit = v.limit;
    return viewOut;
  });
  if (doc.newItemFolder) out.newItemFolder = doc.newItemFolder;
  if (doc.newItemTemplate) out.newItemTemplate = doc.newItemTemplate;
  return yaml.dump(out, { lineWidth: -1, noRefs: true });
}

function readRowColumnValue(row: EvaluatedBaseRow, col: string): unknown {
  if (col.startsWith('formula.')) {
    return row.formulas[col.slice('formula.'.length)];
  }
  if (col === 'file.name' || col === 'title') return row.note.title;
  if (col === 'file.path') return row.note.path;
  if (col === 'file.folder') return row.note.folder;
  if (col === 'file.mtime' || col === 'mtime') return row.note.mtime;
  if (col === 'file.size') return row.note.size;
  if (col === 'file.tags' || col === 'tags') return row.note.tags;
  if (col === 'file.links') return row.note.links;
  if (col.startsWith('note.')) return row.note.properties[col.slice('note.'.length)];
  return row.note.properties[col];
}

function applyLegacyFilters(rows: EvaluatedBaseRow[], rules: BaseFilterRule[] | undefined): EvaluatedBaseRow[] {
  if (!rules || rules.length === 0) return rows;
  return rows.filter((row) => {
    for (const rule of rules) {
      if (!rule.property) continue;
      const rawVal = readRowColumnValue(row, rule.property);
      const strVal =
        rawVal === undefined || rawVal === null
          ? ''
          : Array.isArray(rawVal)
            ? rawVal.join(', ')
            : String(rawVal);
      const lowVal = strVal.toLowerCase();
      const target = (rule.value || '').toLowerCase();
      const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(strVal) && /^\d{4}-\d{2}-\d{2}$/.test(rule.value || '');
      let pass = true;
      switch (rule.operator) {
        case 'eq': pass = lowVal === target; break;
        case 'neq': pass = lowVal !== target; break;
        case 'contains': pass = lowVal.includes(target); break;
        case 'not_contains': pass = !lowVal.includes(target); break;
        case 'gt': pass = isIsoDate ? strVal > rule.value : Number(strVal) > Number(rule.value); break;
        case 'lt': pass = isIsoDate ? strVal < rule.value : Number(strVal) < Number(rule.value); break;
        case 'is_empty': pass = strVal.trim() === ''; break;
        case 'is_not_empty': pass = strVal.trim() !== ''; break;
      }
      if (!pass) return false;
    }
    return true;
  });
}

function computeSummary(kind: string, values: unknown[]): string | number | null {
  const nonEmpty = values.filter((v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0));
  const nums = nonEmpty.map(Number).filter((n) => !Number.isNaN(n));
  switch (kind.toLowerCase()) {
    case 'count': return values.length;
    case 'filled': return nonEmpty.length;
    case 'empty': return values.length - nonEmpty.length;
    case 'sum': return nums.reduce((a, b) => a + b, 0);
    case 'average':
    case 'avg':
      return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
    case 'min': return nums.length ? Math.min(...nums) : null;
    case 'max': return nums.length ? Math.max(...nums) : null;
    case 'unique': return new Set(nonEmpty.map((v) => JSON.stringify(v))).size;
    default: return null;
  }
}

export function evaluateBaseDocument(
  doc: ObsidianBaseDocument,
  allNotes: NoteMeta[],
  viewName?: string
): EvaluatedBaseResult {
  const activeView =
    (viewName ? doc.views.find((v) => v.name === viewName) : undefined) ?? doc.views[0];
  const mdNotes = allNotes.filter((n) => n.ext === '.md');

  // 1. Evaluate formulas & apply top-level + view-level filter trees
  let rows: EvaluatedBaseRow[] = [];
  for (const note of mdNotes) {
    const computed: Record<string, unknown> = {};
    const ctx: EvalContext = { note, formulas: computed };
    if (doc.formulas) {
      for (const [fName, fExpr] of Object.entries(doc.formulas)) {
        computed[fName] = evaluateBaseExpression(fExpr, ctx);
      }
    }
    if (!evaluateFilterTree(doc.filters, ctx)) continue;
    if (!evaluateFilterTree(activeView.filters, ctx)) continue;
    rows.push({ note, formulas: computed });
  }

  // Apply legacy JSON filter rules if present
  if (doc.legacy?.filters) {
    rows = applyLegacyFilters(rows, doc.legacy.filters);
  }

  // 2. Sort rows
  if (activeView.sort && activeView.sort.length > 0) {
    rows.sort((a, b) => {
      for (const s of activeView.sort!) {
        const dir = String(s.direction || 'ASC').toUpperCase() === 'DESC' ? -1 : 1;
        const va = readRowColumnValue(a, s.property) ?? '';
        const vb = readRowColumnValue(b, s.property) ?? '';
        let cmp = 0;
        if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
        else cmp = String(va).localeCompare(String(vb), 'ru');
        if (cmp !== 0) return cmp * dir;
      }
      return 0;
    });
  }

  // 3. Apply limit
  if (activeView.limit && activeView.limit > 0) {
    rows = rows.slice(0, activeView.limit);
  }

  // 4. Determine columns
  const formulaCols = Object.keys(doc.formulas || {}).map((f) => `formula.${f}`);
  const columns =
    activeView.order && activeView.order.length > 0
      ? activeView.order
      : ['file.name', 'status', 'priority', 'tags', ...formulaCols];

  // 5. GroupBy
  let groups: EvaluatedBaseGroup[] | null = null;
  if (activeView.groupBy) {
    const gbProp = typeof activeView.groupBy === 'string' ? activeView.groupBy : activeView.groupBy.property;
    const gbDir =
      typeof activeView.groupBy === 'object' && String(activeView.groupBy.direction || 'ASC').toUpperCase() === 'DESC'
        ? -1
        : 1;
    const map = new Map<string, EvaluatedBaseRow[]>();
    for (const row of rows) {
      const val = readRowColumnValue(row, gbProp);
      const key =
        val === undefined || val === null || val === ''
          ? '(пусто)'
          : Array.isArray(val)
            ? val.join(', ')
            : String(val);
      const bucket = map.get(key) ?? [];
      bucket.push(row);
      map.set(key, bucket);
    }
    groups = Array.from(map.entries())
      .map(([key, bucket]) => ({ key, rows: bucket }))
      .sort((a, b) => a.key.localeCompare(b.key, 'ru') * gbDir);
  }

  // 6. Summaries
  const summaries: Record<string, string | number | null> = {};
  if (activeView.summaries) {
    for (const [col, summaryKind] of Object.entries(activeView.summaries)) {
      const colValues = rows.map((r) => readRowColumnValue(r, col));
      summaries[col] = computeSummary(summaryKind, colValues);
    }
  }

  return {
    document: doc,
    activeView,
    columns,
    rows,
    groups,
    summaries,
  };
}
