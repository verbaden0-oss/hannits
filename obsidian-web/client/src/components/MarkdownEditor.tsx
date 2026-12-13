import React, { useEffect, useRef, useState } from 'react';
import { EditorState, RangeSetBuilder, Compartment } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { defaultHighlightStyle, foldGutter, foldKeymap, syntaxHighlighting } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { searchKeymap, openSearchPanel } from '@codemirror/search';
import katex from 'katex';
import {
  Bold,
  CheckSquare,
  Code,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  Quote,
  Sigma,
  Table,
} from 'lucide-react';
import { api, appUrl } from '../lib/api';
import {
  clearActiveEditorView,
  insertLinePrefixInView,
  setActiveEditorView,
  toggleTaskInView,
  toggleWrapInView,
} from '../lib/editorBridge';
import { flattenTreeFilePaths, resolveAttachmentPath } from '../lib/markdown';
import { useIsPhone } from '../lib/useIsPhone';
import { useAppStore } from '../store/useAppStore';
import type { NoteMeta } from '../types';
import { PagePreviewPopover, type PagePreviewTarget } from './PagePreviewPopover';

interface MarkdownEditorProps {
  filePath: string;
  content: string;
  livePreview: boolean;
  scrollToLine?: number;
  scrollNonce?: number;
  onChange: (next: string) => void;
  onOpenWikilink: (target: string) => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
  onScrollRatio?: (ratio: number) => void;
}

function ensureCaretVisible(view: EditorView): void {
  if (!view.hasFocus) return;
  const head = view.state.selection.main.head;
  const coords = view.coordsAtPos(head);
  if (!coords) return;
  const rect = view.scrollDOM.getBoundingClientRect();
  if (rect.height <= 0) return;
  const bottomLimit = rect.bottom - 28;
  const topLimit = rect.top + 12;
  if (coords.bottom > bottomLimit) {
    view.scrollDOM.scrollTop += coords.bottom - bottomLimit;
  } else if (coords.top < topLimit) {
    view.scrollDOM.scrollTop -= topLimit - coords.top;
  }
}

class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean, readonly pos: number) {
    super();
  }
  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked && other.pos === this.pos;
  }
  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = this.checked;
    input.className = 'cm-lp-checkbox align-middle mr-1.5 h-3.5 w-3.5 accent-violet-500 cursor-pointer rounded';
    input.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const nextChar = this.checked ? ' ' : 'x';
      view.dispatch({
        changes: { from: this.pos + 1, to: this.pos + 2, insert: nextChar },
      });
    });
    return input;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

class InlineMathWidget extends WidgetType {
  constructor(readonly expr: string, readonly displayMode: boolean) {
    super();
  }
  eq(other: InlineMathWidget): boolean {
    return other.expr === this.expr && other.displayMode === this.displayMode;
  }
  toDOM(): HTMLElement {
    const span = document.createElement(this.displayMode ? 'div' : 'span');
    span.className = this.displayMode ? 'cm-lp-math-block my-1.5 text-center' : 'cm-lp-math-inline';
    try {
      span.innerHTML = katex.renderToString(this.expr, {
        displayMode: this.displayMode,
        throwOnError: false,
      });
    } catch {
      span.textContent = this.expr;
    }
    return span;
  }
}

class InlineImageWidget extends WidgetType {
  constructor(readonly src: string, readonly alt: string, readonly width?: number) {
    super();
  }
  eq(other: InlineImageWidget): boolean {
    return other.src === this.src && other.alt === this.alt && other.width === this.width;
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-image-wrap my-2';
    const img = document.createElement('img');
    img.src = this.src;
    img.alt = this.alt;
    img.loading = 'lazy';
    img.className = 'max-w-full max-h-96 rounded-xl border border-white/10 shadow-lg';
    if (this.width && this.width > 0) img.style.width = `${this.width}px`;
    wrap.appendChild(img);
    return wrap;
  }
}

function handleSmartMarkdownEnter(view: EditorView): boolean {
  const { state } = view;
  const sel = state.selection.main;
  if (!sel.empty) return false;
  const line = state.doc.lineAt(sel.from);
  // Only trigger when cursor is at/near end of line
  if (sel.from < line.from) return false;
  const beforeCursor = line.text.slice(0, sel.from - line.from);

  // Task list: `- [ ] text` or `- [x] text`
  const afterCursor = line.text.slice(sel.from - line.from);
  const taskM = /^(\s*[-*+]\s+)\[[ xX]\]\s*(.*)$/.exec(beforeCursor);
  if (taskM) {
    if (!taskM[2].trim() && !afterCursor.trim()) {
      view.dispatch({ changes: { from: line.from, to: sel.from, insert: '' } });
    } else {
      const insert = `\n${taskM[1]}[ ] `;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert },
        selection: { anchor: sel.from + insert.length },
      });
    }
    return true;
  }

  // Unordered list: `- text`, `* text`, `+ text`
  const ulM = /^(\s*[-*+]\s+)(.*)$/.exec(beforeCursor);
  if (ulM) {
    if (!ulM[2].trim() && !afterCursor.trim()) {
      view.dispatch({ changes: { from: line.from, to: sel.from, insert: '' } });
    } else {
      const insert = `\n${ulM[1]}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert },
        selection: { anchor: sel.from + insert.length },
      });
    }
    return true;
  }

  // Ordered list: `1. text` -> `2. `
  const olM = /^(\s*)(\d+)([.)]\s+)(.*)$/.exec(beforeCursor);
  if (olM) {
    if (!olM[4].trim() && !afterCursor.trim()) {
      view.dispatch({ changes: { from: line.from, to: sel.from, insert: '' } });
    } else {
      const nextNum = Number(olM[2]) + 1;
      const insert = `\n${olM[1]}${nextNum}${olM[3]}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert },
        selection: { anchor: sel.from + insert.length },
      });
    }
    return true;
  }

  // Blockquote / Callout continuation: `> text`
  const bqM = /^(\s*>\s*)(.*)$/.exec(beforeCursor);
  if (bqM) {
    if (!bqM[2].trim() && !afterCursor.trim()) {
      view.dispatch({ changes: { from: line.from, to: sel.from, insert: '' } });
    } else {
      const insert = `\n${bqM[1]}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert },
        selection: { anchor: sel.from + insert.length },
      });
    }
    return true;
  }

  return false;
}

interface RawDeco {
  from: number;
  to: number;
  deco: Decoration;
  isReplace?: boolean;
}

function buildLivePreviewDecorations(view: EditorView): DecorationSet {
  const doc = view.state.doc;
  const sel = view.state.selection.main;
  const activeLineFrom = doc.lineAt(sel.from).number;
  const activeLineTo = doc.lineAt(sel.to).number;

  const items: RawDeco[] = [];

  for (const { from, to } of view.visibleRanges) {
    // Compute accurate fence state from line 1 up to the start of visible range (``` and ~~~)
    let fenceChar: string | null = null;
    const firstVisibleLine = doc.lineAt(from).number;
    for (let ln = 1; ln < firstVisibleLine; ln++) {
      const fm = /^(`{3,}|~{3,})/.exec(doc.line(ln).text.trim());
      if (fm) {
        if (!fenceChar) fenceChar = fm[1][0];
        else if (fm[1][0] === fenceChar) fenceChar = null;
      }
    }
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      const text = line.text;
      const isActiveLine = line.number >= activeLineFrom && line.number <= activeLineTo;

      const fm = /^(`{3,}|~{3,})/.exec(text.trim());
      if (fm) {
        if (!fenceChar) fenceChar = fm[1][0];
        else if (fm[1][0] === fenceChar) fenceChar = null;
      } else if (!fenceChar) {
        // Headings H1..H6
        const hm = /^(#{1,6})\s+(.*)$/.exec(text);
        if (hm) {
          const lvl = hm[1].length;
          const cls = `cm-lp-h${lvl}`;
          items.push({ from: line.from, to: line.to, deco: Decoration.mark({ class: cls }) });
          if (!isActiveLine) {
            items.push({
              from: line.from,
              to: line.from + hm[1].length + 1,
              deco: Decoration.replace({}),
              isReplace: true,
            });
          }
        }

        // Interactive Task Checkboxes `- [ ] ` / `- [x] `
        const taskM = /^(\s*(?:[-*+]|\d+[.)])\s+)(\[([ xX])\])/.exec(text);
        if (taskM && !isActiveLine) {
          const boxStart = line.from + taskM[1].length;
          const boxEnd = boxStart + taskM[2].length;
          const checked = taskM[3] !== ' ';
          items.push({
            from: boxStart,
            to: boxEnd,
            deco: Decoration.replace({ widget: new CheckboxWidget(checked, boxStart) }),
            isReplace: true,
          });
          if (checked && boxEnd + 1 < line.to) {
            items.push({ from: boxEnd + 1, to: line.to, deco: Decoration.mark({ class: 'cm-lp-task-done' }) });
          }
        }

        // Blockquotes / Callouts
        if (/^>\s*\[![a-zA-Z0-9_-]+\]/.test(text)) {
          items.push({ from: line.from, to: line.from, deco: Decoration.line({ class: 'cm-lp-quote cm-lp-callout-header' }) });
        } else if (/^>\s*/.test(text)) {
          items.push({ from: line.from, to: line.from, deco: Decoration.line({ class: 'cm-lp-quote' }) });
        }

        // Inline/block image embeds ![[photo.png]] or ![[photo.png|320]] off active line
        // Create same-length masked text with inline code (`...`) replaced by spaces so $, *, [[ inside code are never formatted
        const maskedText = text.replace(/`[^`\n]+`/g, (span) => ' '.repeat(span.length));

        if (!isActiveLine) {
          const imgEmbedRe = /!\[\[([^\[\]\n]+)\]\]/g;
          let iem: RegExpExecArray | null;
          while ((iem = imgEmbedRe.exec(maskedText)) !== null) {
            const parts = iem[1].split('|');
            const rawTarget = parts[0].trim();
            if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(rawTarget)) {
              const s = line.from + iem.index;
              const e = s + iem[0].length;
              const st = useAppStore.getState();
              const resolvedRel = resolveAttachmentPath(rawTarget, st.tree, st.config?.attachmentsFolder);
              const encodedRel = resolvedRel
                .replace(/^\/+/, '')
                .split('/')
                .map((seg) => encodeURIComponent(seg))
                .join('/');
              const src = appUrl(`/api/vaults/${encodeURIComponent(st.activeVaultId)}/raw/${encodedRel}`);
              const widthMatch = parts[1]?.trim().match(/^(\d+)(?:x\d+)?$/);
              const width = widthMatch ? Number(widthMatch[1]) : undefined;
              items.push({
                from: s,
                to: e,
                deco: Decoration.replace({ widget: new InlineImageWidget(src, rawTarget, width) }),
                isReplace: true,
              });
            }
          }

          // Single-line display math $$...$$
          const blockMathRe = /\$\$([^$\n]+?)\$\$/g;
          let bmm: RegExpExecArray | null;
          while ((bmm = blockMathRe.exec(maskedText)) !== null) {
            const s = line.from + bmm.index;
            const e = s + bmm[0].length;
            items.push({
              from: s,
              to: e,
              deco: Decoration.replace({ widget: new InlineMathWidget(bmm[1].trim(), true) }),
              isReplace: true,
            });
          }

          // Inline math $...$
          const inlineMathRe = /(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/g;
          let imm: RegExpExecArray | null;
          while ((imm = inlineMathRe.exec(maskedText)) !== null) {
            const s = line.from + imm.index;
            const e = s + imm[0].length;
            items.push({
              from: s,
              to: e,
              deco: Decoration.replace({ widget: new InlineMathWidget(imm[1].trim(), false) }),
              isReplace: true,
            });
          }
        }

        // Bold **...**
        const boldRe = /(\*\*)([^*\n]+?)(\*\*)/g;
        let bm: RegExpExecArray | null;
        while ((bm = boldRe.exec(maskedText)) !== null) {
          const s = line.from + bm.index;
          const e = s + bm[0].length;
          items.push({ from: s, to: e, deco: Decoration.mark({ class: 'cm-lp-bold' }) });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 2, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: e - 2, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Italic *...* (single *)
        const itRe = /(^|[^*])(\*)([^*\n]+?)(\*)([^*]|$)/g;
        let im: RegExpExecArray | null;
        while ((im = itRe.exec(maskedText)) !== null) {
          const s = line.from + im.index + im[1].length;
          const e = s + 1 + im[3].length + 1;
          items.push({ from: s, to: e, deco: Decoration.mark({ class: 'cm-lp-italic' }) });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 1, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: e - 1, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Strikethrough ~~...~~
        const strikeRe = /(~~)([^~\n]+?)(~~)/g;
        let sm: RegExpExecArray | null;
        while ((sm = strikeRe.exec(maskedText)) !== null) {
          const s = line.from + sm.index;
          const e = s + sm[0].length;
          items.push({ from: s, to: e, deco: Decoration.mark({ class: 'cm-lp-strike' }) });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 2, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: e - 2, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Highlight ==...==
        const hiRe = /(==)([^=\n]+?)(==)/g;
        let him: RegExpExecArray | null;
        while ((him = hiRe.exec(maskedText)) !== null) {
          const s = line.from + him.index;
          const e = s + him[0].length;
          items.push({ from: s, to: e, deco: Decoration.mark({ class: 'cm-lp-highlight' }) });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 2, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: e - 2, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Inline code `...`
        const codeRe = /(`)([^`\n]+?)(`)/g;
        let cm: RegExpExecArray | null;
        while ((cm = codeRe.exec(text)) !== null) {
          const s = line.from + cm.index;
          const e = s + cm[0].length;
          items.push({ from: s, to: e, deco: Decoration.mark({ class: 'cm-lp-code' }) });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 1, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: e - 1, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Wikilinks [[Target]] or [[Target|Alias]] (hides Target| off active line!)
        const wikiRe = /(?<!!)(\[\[)([^\[\]\n]+?)(\]\])/g;
        let wm: RegExpExecArray | null;
        while ((wm = wikiRe.exec(maskedText)) !== null) {
          const s = line.from + wm.index;
          const e = s + wm[0].length;
          const inner = wm[2];
          const pipeIdx = inner.indexOf('|');
          const linkTarget = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
          items.push({
            from: s,
            to: e,
            deco: Decoration.mark({
              class: 'cm-lp-wikilink',
              attributes: { 'data-wikilink': linkTarget },
            }),
          });
          if (!isActiveLine) {
            if (pipeIdx > 0) {
              items.push({ from: s, to: s + 2 + pipeIdx + 1, deco: Decoration.replace({}), isReplace: true });
            } else {
              items.push({ from: s, to: s + 2, deco: Decoration.replace({}), isReplace: true });
            }
            items.push({ from: e - 2, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Markdown links [Label](url) (hides [ and ](url) off active line)
        const mdLinkRe = /(?<!!)\[([^\]\n]+)\]\(([^)\n]+)\)/g;
        let mlm: RegExpExecArray | null;
        while ((mlm = mdLinkRe.exec(maskedText)) !== null) {
          const s = line.from + mlm.index;
          const e = s + mlm[0].length;
          const labelEnd = s + 1 + mlm[1].length;
          const rawHref = mlm[2].trim();
          const isInternal = rawHref.startsWith('./') || rawHref.startsWith('../') || !rawHref.includes(':');
          items.push({
            from: s,
            to: e,
            deco: Decoration.mark({
              class: 'cm-lp-wikilink',
              attributes: isInternal ? { 'data-wikilink': decodeURI(rawHref) } : {},
            }),
          });
          if (!isActiveLine) {
            items.push({ from: s, to: s + 1, deco: Decoration.replace({}), isReplace: true });
            items.push({ from: labelEnd, to: e, deco: Decoration.replace({}), isReplace: true });
          }
        }

        // Footnote refs [^id]
        const fnRe = /\[\^([^\]\s]+)\]/g;
        let fnm: RegExpExecArray | null;
        while ((fnm = fnRe.exec(maskedText)) !== null) {
          const s = line.from + fnm.index;
          items.push({ from: s, to: s + fnm[0].length, deco: Decoration.mark({ class: 'cm-lp-footnote' }) });
        }

        // Trailing block ID ^block-id
        const blkRe = /(?:^|\s)(\^[A-Za-z0-9-]+)\s*$/;
        const blkm = blkRe.exec(maskedText);
        if (blkm) {
          const idx = maskedText.lastIndexOf(blkm[1]);
          items.push({
            from: line.from + idx,
            to: line.from + idx + blkm[1].length,
            deco: Decoration.mark({ class: 'cm-lp-block-id' }),
          });
        }

        // Tags #tag
        const tagRe = /(?:^|[\s(])(#([a-zA-Zа-яА-ЯёЁ][a-zA-Zа-яА-ЯёЁ0-9_/-]*))/g;
        let tm: RegExpExecArray | null;
        while ((tm = tagRe.exec(maskedText)) !== null) {
          const hashPos = line.from + tm.index + tm[0].indexOf('#');
          items.push({
            from: hashPos,
            to: hashPos + tm[1].length,
            deco: Decoration.mark({ class: 'cm-lp-tag' }),
          });
        }
      }

      if (line.to >= to) break;
      pos = line.to + 1;
    }
  }

  // Sort cleanly and drop overlapping replace decorations so CodeMirror RangeSetBuilder never throws
  items.sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    const aSide = a.deco.startSide;
    const bSide = b.deco.startSide;
    if (aSide !== bSide) return aSide - bSide;
    return a.to - b.to;
  });

  const builder = new RangeSetBuilder<Decoration>();
  let lastReplaceEnd = -1;
  for (const item of items) {
    const isPointOrLine = item.from === item.to;
    if (item.isReplace) {
      if (item.from < lastReplaceEnd || item.from >= item.to) continue;
      lastReplaceEnd = item.to;
    }
    if (!isPointOrLine && item.from >= item.to) continue;
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}

const livePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildLivePreviewDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = buildLivePreviewDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  filePath,
  content,
  livePreview,
  scrollToLine,
  scrollNonce,
  onChange,
  onOpenWikilink,
  onCursorChange,
  onScrollRatio,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const isPhone = useIsPhone();
  const lpCompartmentRef = useRef(new Compartment());
  const lnCompartmentRef = useRef(new Compartment());
  const cbCompartmentRef = useRef(new Compartment());
  const vimCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onWikiRef = useRef(onOpenWikilink);
  const onCursorRef = useRef(onCursorChange);
  const onScrollRatioRef = useRef(onScrollRatio);
  onChangeRef.current = onChange;
  onWikiRef.current = onOpenWikilink;
  onCursorRef.current = onCursorChange;
  onScrollRatioRef.current = onScrollRatio;

  const [previewTarget, setPreviewTarget] = useState<PagePreviewTarget | null>(null);
  const hoverShowTimerRef = useRef<number | null>(null);
  const hoverHideTimerRef = useRef<number | null>(null);

  const index = useAppStore((s) => s.index);
  const tree = useAppStore((s) => s.tree);
  const config = useAppStore((s) => s.config);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const activeVaultIdRef = useRef(activeVaultId);
  activeVaultIdRef.current = activeVaultId;
  const configRef = useRef(config);
  configRef.current = config;
  const treeRef = useRef(tree);
  treeRef.current = tree;
  const toast = useAppStore((s) => s.toast);

  const notesRef = useRef<NoteMeta[]>([]);
  notesRef.current = index?.notes || [];
  const tagsRef = useRef<string[]>([]);
  tagsRef.current = (index?.tags || []).map((t) => t.tag);

  useEffect(() => {
    return () => {
      if (hoverShowTimerRef.current) window.clearTimeout(hoverShowTimerRef.current);
      if (hoverHideTimerRef.current) window.clearTimeout(hoverHideTimerRef.current);
    };
  }, []);

  const scheduleHidePreview = () => {
    if (hoverShowTimerRef.current) {
      window.clearTimeout(hoverShowTimerRef.current);
      hoverShowTimerRef.current = null;
    }
    if (hoverHideTimerRef.current) window.clearTimeout(hoverHideTimerRef.current);
    hoverHideTimerRef.current = window.setTimeout(() => setPreviewTarget(null), 200);
  };

  const cancelHidePreview = () => {
    if (hoverHideTimerRef.current) {
      window.clearTimeout(hoverHideTimerRef.current);
      hoverHideTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!hostRef.current) return;

    const applyWikiInsertion = (
      view: EditorView,
      from: number,
      to: number,
      target: string
    ) => {
      const hasClosingBrackets = view.state.sliceDoc(to, to + 2) === ']]';
      const replaceTo = hasClosingBrackets ? to + 2 : to;
      const insert = `${target}]]`;
      view.dispatch({
        changes: { from, to: replaceTo, insert },
        selection: { anchor: from + insert.length },
      });
    };

    const applyBlockCursorSnippet = (
      view: EditorView,
      from: number,
      to: number,
      insert: string,
      cursorOffset: number
    ) => {
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + cursorOffset },
      });
    };

    const obsidianCompletion = (ctx: CompletionContext): CompletionResult | null => {
      const before = ctx.matchBefore(/(!?\[\[[^\]\n]*|#[a-zA-Zа-яА-ЯёЁ0-9_/-]*|(?:^|\s)\/[a-z0-9]*)$/);
      if (!before) return null;

      if (before.text.startsWith('![[')) {
        const inner = before.text.slice(3).toLowerCase();
        const prefixLen = 3;
        const allAttachments = flattenTreeFilePaths(treeRef.current).filter((p) =>
          /\.(png|jpe?g|gif|webp|svg|bmp|avif|pdf|mp3|wav|m4a|ogg|oga|opus|flac|weba|mp4|webm|ogv|mov|mkv)$/i.test(p)
        );
        const noteEmbeds = notesRef.current
          .filter((n) => n.ext === '.md' || n.ext === '.base')
          .map((n) => n.path.replace(/\.md$/i, ''));
        const candidates = Array.from(new Set([...allAttachments, ...noteEmbeds]));
        return {
          from: before.from + prefixLen,
          options: candidates
            .filter((p) => p.toLowerCase().includes(inner))
            .slice(0, 40)
            .map((p) => ({
              label: p.split('/').pop() || p,
              detail: p.includes('/') ? p : 'Корень',
              apply: (view, _c, from, to) => applyWikiInsertion(view, from, to, p),
            })),
        };
      }

      if (before.text.startsWith('[[')) {
        const inner = before.text.slice(2);
        const hashIdx = inner.indexOf('#');
        if (hashIdx >= 0) {
          const targetPart = inner.slice(0, hashIdx).trim().toLowerCase();
          const subQuery = inner.slice(hashIdx + 1).toLowerCase();
          const matchedNote = targetPart
            ? notesRef.current.find((n) => {
                const base = n.name.replace(/\.md$/i, '').toLowerCase();
                const noExt = n.path.replace(/\.md$/i, '').toLowerCase();
                return base === targetPart || noExt === targetPart || n.path.toLowerCase() === targetPart;
              })
            : notesRef.current.find((n) => n.path === filePath);
          if (!matchedNote) return null;

          const subFrom = before.from + 2 + hashIdx + 1;
          if (subQuery.startsWith('^')) {
            const blkQuery = subQuery.slice(1);
            return {
              from: subFrom,
              options: (matchedNote.blocks || [])
                .filter((b) => b.id.toLowerCase().includes(blkQuery))
                .map((b) => ({
                  label: `^${b.id}`,
                  detail: `Блок (стр. ${b.line})`,
                  apply: (view, _c, from, to) => applyWikiInsertion(view, from, to, `^${b.id}`),
                })),
            };
          }
          const headingAndBlockOpts: Completion[] = [
            ...matchedNote.headings
              .filter((h) => h.text.toLowerCase().includes(subQuery))
              .map((h) => ({
                label: h.text,
                detail: `H${h.level} (стр. ${h.line})`,
                apply: (view: EditorView, _c: Completion, from: number, to: number) =>
                  applyWikiInsertion(view, from, to, h.text),
              })),
            ...(matchedNote.blocks || []).map((b) => ({
              label: `^${b.id}`,
              detail: `Блок (стр. ${b.line})`,
              apply: (view: EditorView, _c: Completion, from: number, to: number) =>
                applyWikiInsertion(view, from, to, `^${b.id}`),
            })),
          ];
          return {
            from: subFrom,
            options: headingAndBlockOpts,
          };
        }

        const query = inner.toLowerCase();
        const nameCounts = new Map<string, number>();
        for (const n of notesRef.current) {
          const base = n.name.replace(/\.md$/i, '').toLowerCase();
          nameCounts.set(base, (nameCounts.get(base) || 0) + 1);
        }
        return {
          from: before.from + 2,
          options: notesRef.current
            .filter((n) => n.ext === '.md' || n.ext === '.canvas' || n.ext === '.base')
            .filter((n) => {
              if (!query) return true;
              const label = n.name.replace(/\.md$/i, '').toLowerCase();
              return (
                label.includes(query) ||
                n.path.toLowerCase().includes(query) ||
                n.aliases.some((a) => a.toLowerCase().includes(query))
              );
            })
            .map((n) => {
              const label = n.name.replace(/\.md$/i, '');
              const isDup = (nameCounts.get(label.toLowerCase()) || 0) > 1;
              const target = isDup ? n.path.replace(/\.md$/i, '') : label;
              return {
                label,
                detail: n.aliases.length > 0 ? `${n.folder || 'Корень'} • ${n.aliases[0]}` : n.folder || 'Корень',
                apply: (view, _c, from, to) => applyWikiInsertion(view, from, to, target),
              };
            }),
        };
      }

      if (before.text.startsWith('#')) {
        // Do not trigger tag autocomplete when typing a Markdown heading `# Title` at line start
        const line = ctx.state.doc.lineAt(before.from);
        if (before.from === line.from) return null;
        return {
          from: before.from + 1,
          options: tagsRef.current.map((t) => ({ label: t, type: 'keyword' })),
        };
      }

      const trimmedSlash = before.text.trimStart();
      if (trimmedSlash.startsWith('/') && configRef.current?.corePlugins?.slashCommand !== false) {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const blockId = `blk-${Math.random().toString(36).slice(2, 8)}`;
        const slashFrom = before.from + (before.text.length - trimmedSlash.length);
        return {
          from: slashFrom,
          options: [
            { label: '/h1', detail: 'Заголовок H1', apply: '# ' },
            { label: '/h2', detail: 'Заголовок H2', apply: '## ' },
            { label: '/h3', detail: 'Заголовок H3', apply: '### ' },
            { label: '/heading', detail: 'Заголовок H2', apply: '## ' },
            { label: '/todo', detail: 'Список задач', apply: '- [ ] ' },
            { label: '/callout', detail: 'Блок Callout', apply: '> [!tip] Заголовок\n> Текст заметки\n' },
            { label: '/quote', detail: 'Цитата', apply: '> ' },
            {
              label: '/code',
              detail: 'Блок кода',
              apply: (view, _c, from, to) => applyBlockCursorSnippet(view, from, to, '```typescript\n\n```', 14),
            },
            {
              label: '/mermaid',
              detail: 'Диаграмма Mermaid',
              apply: (view, _c, from, to) =>
                applyBlockCursorSnippet(view, from, to, '```mermaid\nflowchart LR\n  A --> B\n```', 24),
            },
            {
              label: '/math',
              detail: 'Формула KaTeX',
              apply: (view, _c, from, to) => applyBlockCursorSnippet(view, from, to, '$$\n\n$$', 3),
            },
            { label: '/table', detail: 'Таблица Markdown', apply: '| Колонка 1 | Колонка 2 |\n| --- | --- |\n| Значение | Значение |\n' },
            { label: '/hr', detail: 'Горизонтальная линия', apply: '\n---\n' },
            { label: '/footnote', detail: 'Сноска [^1]', apply: '[^1]\n\n[^1]: Текст сноски' },
            { label: '/block', detail: 'Якорь блока ^id', apply: ` ^${blockId}` },
            { label: '/date', detail: `Сегодня (${today})`, apply: today },
            { label: '/time', detail: `Текущее время (${timeStr})`, apply: timeStr },
          ],
        };
      }
      return null;
    };

    const state = EditorState.create({
      doc: content,
      extensions: [
        history(),
        foldGutter(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([
          { key: 'Mod-b', run: (v) => toggleWrapInView(v, '**', '**') },
          { key: 'Mod-i', run: (v) => toggleWrapInView(v, '*', '*') },
          { key: 'Mod-k', run: (v) => toggleWrapInView(v, '[', '](https://)') },
          { key: 'Mod-Shift-x', run: (v) => toggleWrapInView(v, '~~', '~~') },
          { key: 'Mod-Enter', run: (v) => toggleTaskInView(v) },
          { key: 'Enter', run: handleSmartMarkdownEnter },
          { key: 'Tab', run: indentMore },
          { key: 'Shift-Tab', run: indentLess },
          ...closeBracketsKeymap,
          ...foldKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
        ]),
        markdown({ codeLanguages: languages }),
        autocompletion({ override: [obsidianCompletion] }),
        EditorView.lineWrapping,
        lpCompartmentRef.current.of(livePreview ? [livePreviewPlugin] : []),
        lnCompartmentRef.current.of(config?.showLineNumbers ? [lineNumbers()] : []),
        cbCompartmentRef.current.of(config?.autoPairBrackets !== false ? [closeBrackets()] : []),
        vimCompartmentRef.current.of([]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const docStr = update.state.doc.toString();
            lastEmittedRef.current = docStr;
            onChangeRef.current(docStr);
          }
          if ((update.selectionSet || update.docChanged) && onCursorRef.current) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            onCursorRef.current({ line: line.number, col: head - line.from + 1 });
          }
          if ((update.docChanged || update.selectionSet) && update.view.hasFocus) {
            const v = update.view;
            requestAnimationFrame(() => ensureCaretVisible(v));
          }
        }),
        EditorView.domEventHandlers({
          focus: (_ev, view) => {
            setActiveEditorView(view);
            requestAnimationFrame(() => ensureCaretVisible(view));
            window.setTimeout(() => ensureCaretVisible(view), 260);
          },
          scroll: (_ev, view) => {
            if (!onScrollRatioRef.current) return;
            const scroller = view.scrollDOM;
            const maxScroll = scroller.scrollHeight - scroller.clientHeight;
            if (maxScroll > 0) {
              onScrollRatioRef.current(scroller.scrollTop / maxScroll);
            }
          },
          mouseover: (ev) => {
            if (configRef.current?.corePlugins?.pagePreview === false) return;
            const target = ev.target as HTMLElement | null;
            const wikiEl = target?.closest('[data-wikilink]') as HTMLElement | null;
            if (!wikiEl) return;
            const link = wikiEl.getAttribute('data-wikilink');
            if (!link) return;
            cancelHidePreview();
            const { clientX, clientY } = ev;
            if (hoverShowTimerRef.current) window.clearTimeout(hoverShowTimerRef.current);
            hoverShowTimerRef.current = window.setTimeout(() => {
              setPreviewTarget({ link, x: clientX, y: clientY });
            }, 380);
          },
          mouseout: (ev) => {
            const target = ev.target as HTMLElement | null;
            if (target?.closest('[data-wikilink]')) {
              scheduleHidePreview();
            }
          },
          pointerdown: (ev) => {
            const target = ev.target as HTMLElement | null;
            const wikiEl = target?.closest('[data-wikilink]') as HTMLElement | null;
            if (!wikiEl) return;
            const link = wikiEl.getAttribute('data-wikilink');
            if (!link) return;
            if (ev.ctrlKey || ev.metaKey || ev.pointerType === 'touch') {
              ev.preventDefault();
              setPreviewTarget(null);
              onWikiRef.current(link);
            }
          },
          paste: (ev, view) => {
            const files = ev.clipboardData?.files;
            if (files && files.length > 0) {
              const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
              if (imageFiles.length > 0) {
                ev.preventDefault();
                void Promise.all(imageFiles.map((file) => api.uploadAttachment(activeVaultIdRef.current, file)))
                  .then((results) => {
                    const insert = results.map((r) => `![[${r.path}]]`).join('\n');
                    const pos = view.state.selection.main.head;
                    view.dispatch({ changes: { from: pos, insert } });
                    toast(`Загружено изображений: ${results.length}`, 'success');
                  })
                  .catch((err) => {
                    toast(`Ошибка загрузки: ${(err as Error).message}`, 'error');
                  });
              }
            }
          },
          drop: (ev, view) => {
            const files = ev.dataTransfer?.files;
            if (files && files.length > 0) {
              ev.preventDefault();
              const dropList = Array.from(files);
              const pos = view.posAtCoords({ x: ev.clientX, y: ev.clientY }) ?? view.state.selection.main.head;
              void Promise.all(dropList.map((file) => api.uploadAttachment(activeVaultIdRef.current, file)))
                .then((results) => {
                  const insert = results.map((r) => `![[${r.path}]]`).join('\n');
                  view.dispatch({ changes: { from: pos, insert } });
                  toast(`Загружено файлов: ${results.length}`, 'success');
                })
                .catch((err) => {
                  toast(`Ошибка загрузки: ${(err as Error).message}`, 'error');
                });
            }
          },
        }),
      ],
    });

    lastEmittedRef.current = null;
    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    setActiveEditorView(view);
    if (onCursorRef.current) {
      onCursorRef.current({ line: 1, col: 1 });
    }

    const vv = window.visualViewport;
    let vvTimer: number | null = null;
    const onVvResize = () => {
      if (!viewRef.current?.hasFocus) return;
      requestAnimationFrame(() => viewRef.current && ensureCaretVisible(viewRef.current));
      if (vvTimer !== null) window.clearTimeout(vvTimer);
      vvTimer = window.setTimeout(() => {
        if (viewRef.current?.hasFocus) ensureCaretVisible(viewRef.current);
      }, 120);
    };
    vv?.addEventListener('resize', onVvResize);

    return () => {
      if (vvTimer !== null) window.clearTimeout(vvTimer);
      vv?.removeEventListener('resize', onVvResize);
      clearActiveEditorView(view);
      view.destroy();
      viewRef.current = null;
    };
    // Re-create editor only when active filePath changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath]);

  // Sync external file updates using minimal prefix/suffix diff to preserve cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const nextDoc = content.replace(/\r\n/g, '\n');
    if (nextDoc === lastEmittedRef.current) return;
    const current = view.state.doc.toString();
    if (current !== nextDoc) {
      let start = 0;
      const minLen = Math.min(current.length, nextDoc.length);
      while (start < minLen && current.charCodeAt(start) === nextDoc.charCodeAt(start)) {
        start++;
      }
      let endCur = current.length;
      let endNext = nextDoc.length;
      while (
        endCur > start &&
        endNext > start &&
        current.charCodeAt(endCur - 1) === nextDoc.charCodeAt(endNext - 1)
      ) {
        endCur--;
        endNext--;
      }
      view.dispatch({
        changes: { from: start, to: endCur, insert: nextDoc.slice(start, endNext) },
      });
    }
  }, [content]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        lpCompartmentRef.current.reconfigure(livePreview ? [livePreviewPlugin] : []),
        lnCompartmentRef.current.reconfigure(config?.showLineNumbers ? [lineNumbers()] : []),
        cbCompartmentRef.current.reconfigure(config?.autoPairBrackets !== false ? [closeBrackets()] : []),
      ],
    });
  }, [livePreview, config?.showLineNumbers, config?.autoPairBrackets]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (!config?.vimMode) {
      view.dispatch({ effects: vimCompartmentRef.current.reconfigure([]) });
      return;
    }
    let cancelled = false;
    void import('@replit/codemirror-vim')
      .then(({ vim }) => {
        if (!cancelled && viewRef.current) {
          viewRef.current.dispatch({
            effects: vimCompartmentRef.current.reconfigure([vim()]),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [config?.vimMode, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !scrollToLine) return;
    const lineNum = Math.min(Math.max(1, scrollToLine), view.state.doc.lines);
    const line = view.state.doc.line(lineNum);
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    view.focus();
    const domInfo = view.domAtPos(line.from);
    const lineEl = (domInfo.node as HTMLElement)?.closest?.('.cm-line') || (domInfo.node.parentElement?.closest?.('.cm-line'));
    if (lineEl instanceof HTMLElement) {
      lineEl.classList.add('bg-violet-500/20', 'rounded');
      window.setTimeout(() => lineEl.classList.remove('bg-violet-500/20', 'rounded'), 1400);
    }
  }, [scrollToLine, scrollNonce]);

  const wrapSelection = (before: string, after = '') => {
    const view = viewRef.current;
    if (!view) return;
    toggleWrapInView(view, before, after);
  };

  const insertPrefix = (prefix: string) => {
    const view = viewRef.current;
    if (!view) return;
    insertLinePrefixInView(view, prefix);
  };

  const handleUploadClick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0 || !viewRef.current) return;
    const view = viewRef.current;
    void Promise.all(files.map((file) => api.uploadAttachment(activeVaultId, file)))
      .then((results) => {
        const pos = view.state.selection.main.head;
        const insert = results.map((r) => `![[${r.path}]]\n`).join('');
        view.dispatch({ changes: { from: pos, insert } });
        toast(`Загружено файлов: ${results.length}`, 'success');
      })
      .catch((err) => {
        toast(`Ошибка загрузки: ${(err as Error).message}`, 'error');
      });
    e.target.value = '';
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
      {/* Compact Formatting Bar */}
      {!isPhone && (
        <div className="no-print flex items-center gap-0.5 px-2 py-1 border-b border-white/5 text-zinc-400 overflow-x-auto shrink-0">
        <button title="Заголовок" onClick={() => insertPrefix('## ')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Heading2 className="w-3.5 h-3.5" />
        </button>
        <button title="Жирный (Ctrl+B)" onClick={() => wrapSelection('**', '**')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button title="Курсив (Ctrl+I)" onClick={() => wrapSelection('*', '*')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button title="Вики-ссылка" onClick={() => wrapSelection('[[', ']]')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Link2 className="w-3.5 h-3.5" />
        </button>
        <button title="Задача (Ctrl+Enter)" onClick={() => insertPrefix('- [ ] ')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <CheckSquare className="w-3.5 h-3.5" />
        </button>
        <button title="Список" onClick={() => insertPrefix('- ')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <List className="w-3.5 h-3.5" />
        </button>
        <button title="Callout" onClick={() => insertPrefix('> [!note] Заголовок\n> ')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Quote className="w-3.5 h-3.5" />
        </button>
        <button title="Код" onClick={() => wrapSelection('`', '`')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Code className="w-3.5 h-3.5" />
        </button>
        <button title="Формула KaTeX" onClick={() => wrapSelection('$$', '$$')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Sigma className="w-3.5 h-3.5" />
        </button>
        <button title="Таблица" onClick={() => wrapSelection('| Колонка 1 | Колонка 2 |\n| --- | --- |\n| ', ' | |\n')} className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <Table className="w-3.5 h-3.5" />
        </button>
        <label title="Загрузить изображение / вложение" className="p-1.5 rounded hover:bg-white/10 hover:text-white cursor-pointer">
          <ImagePlus className="w-3.5 h-3.5" />
          <input type="file" multiple className="hidden" onChange={handleUploadClick} />
        </label>
        <button
          title="Поиск в файле (Ctrl+F)"
          onClick={() => viewRef.current && openSearchPanel(viewRef.current)}
          className="ml-auto text-[11px] px-2 py-0.5 rounded hover:bg-white/10 text-zinc-400 cursor-pointer"
        >
          Ctrl+Click по [[ссылке]] или «/» для команд
        </button>
        </div>
      )}

      <div ref={hostRef} className="flex-1 min-h-0 overflow-hidden px-1 select-text" />
      <PagePreviewPopover
        target={previewTarget}
        onMouseEnter={cancelHidePreview}
        onMouseLeave={scheduleHidePreview}
        onOpen={(link) => {
          setPreviewTarget(null);
          onOpenWikilink(link);
        }}
      />
    </div>
  );
};
