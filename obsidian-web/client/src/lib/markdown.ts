import yaml from 'js-yaml';
import { marked } from 'marked';
import katex from 'katex';
import type { FileTreeNode, NoteMeta } from '../types';
import { appUrl } from './api';
import { sanitizeHtml } from './sanitize';

export interface ParsedFrontmatter {
  properties: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeYamlDates(v: unknown): unknown {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  if (Array.isArray(v)) return v.map(normalizeYamlDates);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      out[k] = normalizeYamlDates(val);
    }
    return out;
  }
  return v;
}

export function getFrontmatterLineCount(content: string): number {
  const clean = stripBom(content);
  const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(clean);
  if (!match) return 0;
  const prefix = match[0];
  const lines = prefix.split(/\r?\n/);
  return prefix.endsWith('\n') ? lines.length - 1 : lines.length;
}

export function parseFrontmatter(content: string): ParsedFrontmatter {
  const clean = stripBom(content);
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(clean);
  if (!match) {
    return { properties: {}, body: clean, hasFrontmatter: false };
  }
  try {
    const parsed = (yaml.load(match[1]) as Record<string, unknown>) || {};
    if (typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { properties: {}, body: clean, hasFrontmatter: false };
    }
    return {
      properties: normalizeYamlDates(parsed) as Record<string, unknown>,
      body: clean.slice(match[0].length),
      hasFrontmatter: true,
    };
  } catch {
    return { properties: {}, body: clean, hasFrontmatter: false };
  }
}

export function serializeFrontmatter(properties: Record<string, unknown>, body: string): string {
  const cleanEntries = Object.entries(properties).filter(
    ([k, v]) => k.trim().length > 0 && v !== undefined
  );
  if (cleanEntries.length === 0) {
    return body;
  }
  const obj = Object.fromEntries(cleanEntries);
  const dumped = yaml.dump(obj, { lineWidth: -1, noRefs: true }).trimEnd();
  return `---\n${dumped}\n---\n${body.startsWith('\n') ? '' : '\n'}${body}`;
}

export function applyTemplateVariables(templateContent: string, title: string): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;
  const timeStr = now.toTimeString().slice(0, 5);
  return templateContent
    .replace(/\{\{date\}\}/gi, dateStr)
    .replace(/\{\{time\}\}/gi, timeStr)
    .replace(/\{\{title\}\}/gi, title);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveNoteTarget(notes: NoteMeta[], target: string): NoteMeta | null {
  const clean = target.trim().replace(/^\/+/, '');
  if (!clean) return null;
  const low = clean.toLowerCase();
  const withMd = low.endsWith('.md') ? low : `${low}.md`;

  const exact = notes.find((n) => n.path.toLowerCase() === low || n.path.toLowerCase() === withMd);
  if (exact) return exact;

  const byName = notes.find((n) => {
    const base = n.name.replace(/\.[^/.]+$/, '').toLowerCase();
    return base === low || n.name.toLowerCase() === low;
  });
  if (byName) return byName;

  return notes.find((n) => n.aliases.some((a) => a.toLowerCase() === low)) || null;
}

/** Extracts a specific `#Heading` section or `#^block-id` block from a note body for Obsidian section/block embeds. */
export function extractEmbeddedFragment(body: string, subpath?: string): string {
  if (!subpath || !subpath.trim()) return body;
  const cleanSub = subpath.trim();
  const lines = body.split(/\r?\n/);

  // Block embed: ![[Note#^block-id]]
  if (cleanSub.startsWith('^')) {
    const blockId = cleanSub.slice(1).trim();
    const blockRe = new RegExp(`(?:^|\\s)\\^${blockId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
    const idx = lines.findIndex((l) => blockRe.test(l));
    if (idx === -1) return body;
    // Collect surrounding paragraph if multi-line
    let start = idx;
    while (start > 0 && lines[start - 1].trim() !== '' && !/^#{1,6}\s/.test(lines[start - 1])) {
      if (/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[idx])) break; // single list item
      start--;
    }
    return lines.slice(start, idx + 1).join('\n').replace(blockRe, '').trim();
  }

  // Heading embed: ![[Note#Heading]]
  const targetHeading = cleanSub.toLowerCase();
  let startIdx = -1;
  let headingLevel = 0;
  for (let i = 0; i < lines.length; i++) {
    const hm = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(lines[i]);
    if (hm) {
      const text = hm[2].replace(/\s+\^[A-Za-z0-9-]+\s*$/, '').trim().toLowerCase();
      if (text === targetHeading) {
        startIdx = i;
        headingLevel = hm[1].length;
        break;
      }
    }
  }
  if (startIdx === -1) return body;

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const hm = /^(#{1,6})\s+/.exec(lines[i]);
    if (hm && hm[1].length <= headingLevel) {
      endIdx = i;
      break;
    }
  }
  return lines.slice(startIdx, endIdx).join('\n');
}

function parseImageSizeSpec(alias: string | undefined): { alt: string; width?: string; height?: string } {
  if (!alias) return { alt: '' };
  const parts = alias.split('|').map((s) => s.trim());
  const last = parts[parts.length - 1];
  const dimMatch = /^(\d+)(?:x(\d+))?$/.exec(last);
  if (dimMatch) {
    return {
      alt: parts.slice(0, -1).join(' | '),
      width: dimMatch[1],
      height: dimMatch[2],
    };
  }
  return { alt: alias };
}

export function flattenTreeFilePaths(nodes: FileTreeNode[]): string[] {
  const out: string[] = [];
  const walk = (list: FileTreeNode[]) => {
    for (const n of list) {
      if (n.type === 'file') out.push(n.path);
      else if (n.children) walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

export function resolveAttachmentPath(
  target: string,
  tree?: FileTreeNode[],
  attachmentsFolder = 'attachments'
): string {
  const clean = target.trim().replace(/^\/+/, '');
  if (!clean) return clean;
  if (tree && tree.length > 0) {
    const allPaths = flattenTreeFilePaths(tree);
    const lower = clean.toLowerCase();
    const exact = allPaths.find((p) => p.toLowerCase() === lower);
    if (exact) return exact;
    const baseLower = clean.split('/').pop()?.toLowerCase() || lower;
    const byName = allPaths.find((p) => (p.split('/').pop()?.toLowerCase() || '') === baseLower);
    if (byName) return byName;
  }
  if (!clean.includes('/') && attachmentsFolder) {
    const folder = attachmentsFolder.replace(/^\/+|\/+$/g, '');
    if (folder) return `${folder}/${clean}`;
  }
  return clean;
}

function highlightCodeSnippet(rawCode: string, lang: string): string {
  const clean = rawCode.replace(/\n$/, '');
  const l = lang.toLowerCase();
  if (!l || l === 'text' || l === 'txt' || l === 'plain') return escapeHtml(clean);
  const tokenRe =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b(?:const|let|var|function|return|if|else|for|while|import|from|export|default|class|extends|interface|type|async|await|try|catch|throw|new|true|false|null|undefined|def|elif|pass|with|as|select|where|and|or|not|in|is)\b)/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(clean)) !== null) {
    if (m.index > last) out += escapeHtml(clean.slice(last, m.index));
    const tok = m[0];
    let cls = 'text-violet-300 font-medium';
    if (tok.startsWith('//') || tok.startsWith('/*') || (tok.startsWith('#') && ['py', 'python', 'bash', 'sh', 'yaml', 'yml', 'toml'].includes(l))) {
      cls = 'text-zinc-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'text-emerald-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-amber-300';
    }
    out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
    last = m.index + tok.length;
  }
  if (last < clean.length) out += escapeHtml(clean.slice(last));
  return out;
}

export function renderObsidianMarkdown(
  rawBody: string,
  options: {
    vaultId: string;
    notes: NoteMeta[];
    embeddedMap?: Record<string, string>;
    tree?: FileTreeNode[];
    attachmentsFolder?: string;
    depth?: number;
  }
): string {
  const depth = options.depth ?? 0;
  const codeBlocks: string[] = [];
  const inlineCodes: string[] = [];
  const mathBlocks: string[] = [];
  const embedBlocks: string[] = [];
  const footnotesMap = new Map<string, string>();

  // 1. Protect fenced code blocks (both ``` and ~~~ fences; keep mermaid blocks specially marked)
  let text = stripBom(rawBody).replace(
    /(^|\r?\n)(`{3,}|~{3,})([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)\r?\n\2(?=\r?\n|$)/g,
    (_m, pre: string, _fence: string, lang: string, code: string) => {
      const idx = codeBlocks.length;
      if (lang.toLowerCase() === 'mermaid') {
        codeBlocks.push(
          `<div class="mermaid-container my-4 rounded-xl border border-white/10 bg-black/25 p-4 overflow-x-auto" data-mermaid="${encodeURIComponent(code.trim())}"><div class="text-xs text-zinc-400">Рендеринг диаграммы Mermaid...</div></div>`
        );
      } else {
        codeBlocks.push(
          `<pre class="group"><button type="button" class="copy-code-btn opacity-0 group-hover:opacity-100 transition absolute top-2 right-2 text-[11px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200" data-code="${encodeURIComponent(code)}">Копировать</button><code class="language-${escapeHtml(lang || 'text')}">${highlightCodeSnippet(code, lang)}</code></pre>`
        );
      }
      return `${pre}@@CODEBLOCK_${idx}@@`;
    }
  );

  // 1b. Protect inline code `...` so wikilinks/tags/math/comments inside backticks are never parsed
  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code>${escapeHtml(code)}</code>`);
    return `@@INLINECODE_${idx}@@`;
  });

  // 1c. Strip Obsidian %%comments%% (inline and multi-line outside code)
  text = text.replace(/%%[\s\S]*?%%/g, '');

  // 2. Collect footnote definitions `[^id]: body` before block parsing
  const rawLines = text.split(/\r?\n/);
  const linesWithoutFootnotes: string[] = [];
  for (const line of rawLines) {
    const fm = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(line);
    if (fm) {
      footnotesMap.set(fm[1], fm[2]);
    } else {
      linesWithoutFootnotes.push(line);
    }
  }
  text = linesWithoutFootnotes.join('\n');

  // 3. Protect display math $$...$$ and inline math $...$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => {
    const idx = mathBlocks.length;
    try {
      mathBlocks.push(
        `<div class="my-3 overflow-x-auto">${katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false })}</div>`
      );
    } catch {
      mathBlocks.push(`<pre>${escapeHtml(tex)}</pre>`);
    }
    return `@@MATHBLOCK_${idx}@@`;
  });

  text = text.replace(/(^|[^\\])\$([^\n$]+?)\$/g, (_m, pre: string, tex: string) => {
    const idx = mathBlocks.length;
    try {
      mathBlocks.push(katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false }));
    } catch {
      mathBlocks.push(`<code>${escapeHtml(tex)}</code>`);
    }
    return `${pre}@@MATHBLOCK_${idx}@@`;
  });

  // Helper to apply Obsidian inline syntax (used on main text, callout bodies, and footnote bodies)
  const applyObsidianInline = (input: string): string => {
    let out = input;

    // 4a. Wikilinks & Embeds ![[...]] and [[...]]
    out = out.replace(/(!?)\[\[([^\[\]\r\n]+)\]\]/g, (_m, bang: string, rawInner: string) => {
      const inner = rawInner.replace(/\\\|/g, '|');
      const pipeIdx = inner.indexOf('|');
      const targetPart = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
      const aliasPart = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : undefined;
      const hashIdx = targetPart.indexOf('#');
      const noteName = hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart;
      const subpath = hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : undefined;
      const cleanTarget = noteName.trim();
      const defaultDisplay = targetPart
        .split('#')
        .filter(Boolean)
        .join(' > ')
        .trim();
      const label = (aliasPart || defaultDisplay).trim();

      const isImage = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(cleanTarget);
      const isAudio = /\.(mp3|wav|m4a|ogg|oga|opus|flac|weba)$/i.test(cleanTarget) || /(?:^|\/)recording-[^/]+\.webm$/i.test(cleanTarget);
      const isVideo = !isAudio && /\.(mp4|webm|ogv|mov|mkv)$/i.test(cleanTarget);
      const isPdf = /\.pdf$/i.test(cleanTarget);

      const encodeRawSrc = (rel: string): string => {
        const resolvedRel = resolveAttachmentPath(rel, options.tree, options.attachmentsFolder);
        const encodedRel = resolvedRel
          .replace(/^\/+/, '')
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        return escapeHtml(appUrl(`/api/vaults/${encodeURIComponent(options.vaultId)}/raw/${encodedRel}`));
      };

      if (bang === '!' && isImage) {
        const src = encodeRawSrc(cleanTarget);
        const { alt, width, height } = parseImageSizeSpec(aliasPart);
        const wAttr = width ? ` width="${escapeHtml(width)}"` : '';
        const hAttr = height ? ` height="${escapeHtml(height)}"` : '';
        const styleAttr = width ? ` style="max-width:100%;width:${escapeHtml(width)}px${height ? `;height:${escapeHtml(height)}px` : ''}"` : '';
        return `<img src="${src}" alt="${escapeHtml(alt || cleanTarget)}"${wAttr}${hAttr}${styleAttr} class="max-w-full rounded-lg border border-white/10 my-2" />`;
      }

      if (bang === '!' && isAudio) {
        const src = encodeRawSrc(cleanTarget);
        const eIdx = embedBlocks.length;
        embedBlocks.push(`<audio controls src="${src}" class="w-full my-2 rounded-lg"></audio>`);
        return `@@EMBEDBLOCK_${eIdx}@@`;
      }

      if (bang === '!' && isVideo) {
        const src = encodeRawSrc(cleanTarget);
        const eIdx = embedBlocks.length;
        embedBlocks.push(`<video controls src="${src}" class="max-w-full rounded-lg border border-white/10 my-2"></video>`);
        return `@@EMBEDBLOCK_${eIdx}@@`;
      }

      if (bang === '!' && isPdf) {
        const src = encodeRawSrc(cleanTarget);
        const resolvedPdf = resolveAttachmentPath(cleanTarget, options.tree, options.attachmentsFolder);
        const eIdx = embedBlocks.length;
        embedBlocks.push(
          `<div class="my-3 rounded-xl border border-white/15 bg-black/25 overflow-hidden"><div class="px-3 py-2 flex items-center justify-between text-xs border-b border-white/10"><span class="text-zinc-200 font-medium">PDF: ${escapeHtml(cleanTarget)}</span><a href="#" class="wikilink text-violet-300" data-wikilink="${escapeHtml(resolvedPdf)}">Открыть PDF во вкладке →</a></div><iframe src="${src}" class="w-full h-[460px] bg-white" title="${escapeHtml(cleanTarget)}"></iframe></div>`
        );
        return `@@EMBEDBLOCK_${eIdx}@@`;
      }

      const resolved = resolveNoteTarget(options.notes, cleanTarget);
      if (bang === '!' && resolved && options.embeddedMap?.[resolved.path] && depth < 2) {
        const rawEmbedBody = parseFrontmatter(options.embeddedMap[resolved.path]).body;
        const fragment = extractEmbeddedFragment(rawEmbedBody, subpath);
        const embedHtml = renderObsidianMarkdown(fragment, {
          ...options,
          depth: depth + 1,
        });
        const eIdx = embedBlocks.length;
        const subTitle = subpath ? `${resolved.title} › ${subpath}` : resolved.title;
        embedBlocks.push(
          `<div class="my-3 rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5"><div class="text-xs font-semibold text-violet-400 mb-2 flex items-center justify-between"><span>${escapeHtml(subTitle)}</span><a href="#" class="wikilink text-xs" data-wikilink="${escapeHtml(resolved.path)}">Открыть →</a></div><div class="text-sm">${embedHtml}</div></div>`
        );
        return `@@EMBEDBLOCK_${eIdx}@@`;
      }

      const isSelfAnchor = !cleanTarget && Boolean(subpath);
      const isBinaryTarget = isImage || isAudio || isVideo || isPdf;
      const binaryResolved = isBinaryTarget
        ? resolveAttachmentPath(cleanTarget, options.tree, options.attachmentsFolder)
        : '';
      const cls = resolved || isSelfAnchor || isBinaryTarget ? 'wikilink' : 'wikilink unresolved';
      const dataTarget = resolved ? resolved.path : isBinaryTarget ? binaryResolved : cleanTarget;
      const dataHeading = subpath ? ` data-heading="${escapeHtml(subpath.trim())}"` : '';
      return `<a href="#" class="${cls}" data-wikilink="${escapeHtml(dataTarget)}"${dataHeading}>${escapeHtml(label)}</a>`;
    });

    // 4b. Internal Markdown links `[label](Other%20Note.md)` (non-http/mailto)
    out = out.replace(/(?<!!)\[([^\]\r\n]+)\]\(([^)\r\n]+)\)/g, (full, label: string, rawHref: string) => {
      const href = rawHref.trim().replace(/^<|>$/g, '');
      const isInternal = href.startsWith('./') || href.startsWith('../') || !href.includes(':');
      if (!isInternal) return full;
      let decoded = href;
      try {
        decoded = decodeURI(href);
      } catch {
        // keep raw
      }
      const [filePart, subPart] = decoded.split('#');
      const resolved = resolveNoteTarget(options.notes, filePart);
      const cls = resolved ? 'wikilink' : 'wikilink unresolved';
      const dataTarget = resolved ? resolved.path : filePart;
      const dataHeading = subPart ? ` data-heading="${escapeHtml(subPart.trim())}"` : '';
      return `<a href="#" class="${cls}" data-wikilink="${escapeHtml(dataTarget)}"${dataHeading}>${escapeHtml(label)}</a>`;
    });

    // 4c. Inline footnote references `[^id]`
    out = out.replace(/\[\^([^\]\s]+)\](?!:)/g, (_m, id: string) => {
      const safe = escapeHtml(id);
      return `<sup class="footnote-ref" id="fnref-${safe}"><a href="#fn-${safe}" class="footnote-link text-violet-400 hover:underline" data-footref="${safe}">[${safe}]</a></sup>`;
    });

    // 4d. ==Highlight==
    out = out.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

    // 4e. Inline #tags
    out = out.replace(/(^|[\s(>])#([a-zA-Zа-яА-ЯёЁ][a-zA-Zа-яА-ЯёЁ0-9_/-]*)/g, (_m, pre: string, tag: string) => {
      return `${pre}<a href="#" class="obsidian-tag" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</a>`;
    });

    // 4f. Trailing block IDs `^block-id` -> subtle anchor badge
    out = out.replace(/(^|\s)\^([A-Za-z0-9-]+)(?=\s*$)/gm, (_m, pre: string, id: string) => {
      const safe = escapeHtml(id);
      return `${pre}<span id="block-${safe}" data-block-id="${safe}" class="text-[10px] text-zinc-500/70 font-mono select-all">^${safe}</span>`;
    });

    return out;
  };

  // 5. Transform Obsidian Callouts: > [!type]+/- Title (WITH full Obsidian inline processing inside body!)
  const lines = text.split(/\r?\n/);
  const processedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^>\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:\s+(.*))?$/.exec(lines[i]);
    if (m) {
      const type = m[1].toLowerCase();
      const fold = m[2] || '';
      const title = (m[3] || m[1]).trim();
      const bodyLines: string[] = [];
      let j = i + 1;
      while (j < lines.length && /^>\s?/.test(lines[j])) {
        bodyLines.push(lines[j].replace(/^>\s?/, ''));
        j++;
      }
      i = j - 1;
      const bodyWithObsidian = applyObsidianInline(bodyLines.join('\n'));
      const innerHtml = marked.parse(bodyWithObsidian, { gfm: true, breaks: true, async: false }) as string;
      const collapsed = fold === '-' ? 'data-collapsed="true"' : '';
      const eIdx = embedBlocks.length;
      embedBlocks.push(
        `<div class="obsidian-callout" data-callout="${escapeHtml(type)}" ${collapsed}><div class="obsidian-callout-title"><span>${applyObsidianInline(escapeHtml(title))}</span></div><div class="obsidian-callout-body" ${fold === '-' ? 'style="display:none"' : ''}>${sanitizeHtml(innerHtml)}</div></div>`
      );
      processedLines.push(`@@EMBEDBLOCK_${eIdx}@@`);
    } else {
      processedLines.push(lines[i]);
    }
  }
  text = applyObsidianInline(processedLines.join('\n'));

  // 6. Parse Markdown via marked & sanitize against XSS
  let html = sanitizeHtml(marked.parse(text, { gfm: true, breaks: true, async: false }) as string);

  // 7. Interactive task checkboxes will be indexed in step 9b after embeds restore so indices match document order

  // 8. Append footnotes section if definitions exist
  if (footnotesMap.size > 0) {
    const fnItems = Array.from(footnotesMap.entries())
      .map(([id, rawFnBody]) => {
        const safe = escapeHtml(id);
        const bodyHtml = sanitizeHtml(
          marked.parseInline(applyObsidianInline(rawFnBody), { async: false }) as string
        );
        return `<li id="fn-${safe}" class="text-xs text-zinc-300"><span class="font-mono text-violet-400 mr-1">[${safe}]</span>${bodyHtml} <a href="#fnref-${safe}" class="footnote-backref text-zinc-500 hover:text-violet-300 ml-1" data-footback="${safe}">↩</a></li>`;
      })
      .join('');
    html += `<section class="obsidian-footnotes mt-8 pt-4 border-t border-white/10"><ol class="space-y-1.5 list-none pl-0">${fnItems}</ol></section>`;
  }

  // 9. Restore embeds, inline codes, math & code blocks (multi-pass so tokens inside callouts/embeds restore cleanly)
  for (let pass = 0; pass < 2; pass++) {
    html = html.replace(/@@EMBEDBLOCK_(\d+)@@/g, (_m, i) => embedBlocks[Number(i)] || '');
    html = html.replace(/@@INLINECODE_(\d+)@@/g, (_m, i) => inlineCodes[Number(i)] || '');
    html = html.replace(/@@MATHBLOCK_(\d+)@@/g, (_m, i) => mathBlocks[Number(i)] || '');
    html = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, i) => codeBlocks[Number(i)] || '');
  }

  // 9b. Index all task checkboxes in strict top-to-bottom document order (including inside callouts)
  let taskIdx = 0;
  html = html.replace(/<li>\s*<input([^>]*type="checkbox"[^>]*)>/gi, (_m, attrs: string) => {
    const checked = /checked/i.test(attrs);
    const idx = taskIdx++;
    return `<li class="task-item"><input type="checkbox" class="pz-task-checkbox mt-1.5 h-4 w-4 accent-violet-500 cursor-pointer rounded" data-task-index="${idx}" ${checked ? 'checked' : ''} />`;
  });

  return html;
}
