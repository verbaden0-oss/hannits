import React, { useEffect, useMemo, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { api } from '../lib/api';
import { getFrontmatterLineCount, parseFrontmatter, renderObsidianMarkdown, resolveNoteTarget } from '../lib/markdown';
import { useAppStore } from '../store/useAppStore';
import { PagePreviewPopover, type PagePreviewTarget } from './PagePreviewPopover';

interface MarkdownPreviewProps {
  content: string;
  onChangeContent: (next: string) => void;
  onOpenWikilink: (target: string) => void;
}

mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'strict' });

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  content,
  onChangeContent,
  onOpenWikilink,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const index = useAppStore((s) => s.index);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const runSearch = useAppStore((s) => s.runSearch);
  const toast = useAppStore((s) => s.toast);

  const [embeddedMap, setEmbeddedMap] = useState<Record<string, string>>({});
  const [previewTarget, setPreviewTarget] = useState<PagePreviewTarget | null>(null);
  const hoverShowTimerRef = useRef<number | null>(null);
  const hoverHideTimerRef = useRef<number | null>(null);
  const notes = index?.notes || [];
  const { body } = useMemo(() => parseFrontmatter(content), [content]);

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

  const handleMouseOver = (e: React.MouseEvent<HTMLDivElement>) => {
    const wiki = (e.target as HTMLElement).closest('a.wikilink') as HTMLElement | null;
    if (!wiki) return;
    const link = wiki.getAttribute('data-wikilink');
    if (!link) return;
    cancelHidePreview();
    const { clientX, clientY } = e;
    if (hoverShowTimerRef.current) window.clearTimeout(hoverShowTimerRef.current);
    hoverShowTimerRef.current = window.setTimeout(() => {
      setPreviewTarget({ link, x: clientX, y: clientY });
    }, 320);
  };

  const handleMouseOut = (e: React.MouseEvent<HTMLDivElement>) => {
    const wiki = (e.target as HTMLElement).closest('a.wikilink');
    if (wiki) scheduleHidePreview();
  };

  // Preload embedded note contents ![[Note]] (ignoring code blocks and inline code)
  useEffect(() => {
    const cleanBody = body.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
    const embeds = Array.from(cleanBody.matchAll(/!\[\[([^\]]+)\]\]/g)).map((m) =>
      m[1].split('|')[0].split('#')[0].trim()
    );
    const pathsToLoad: string[] = [];
    for (const target of embeds) {
      if (/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(target)) continue;
      const resolved = resolveNoteTarget(notes, target);
      if (resolved && !embeddedMap[resolved.path]) {
        pathsToLoad.push(resolved.path);
      }
    }
    if (pathsToLoad.length === 0) return;

    let cancelled = false;
    void Promise.all(
      pathsToLoad.map(async (p) => {
        try {
          const r = await api.readFile(activeVaultId, p);
          if (p.toLowerCase().endsWith('.base')) {
            const ev = await api.evalBase(activeVaultId, r.content);
            const cols = ev.columns.slice(0, 6);
            const header = `| ${cols.join(' | ')} |`;
            const sep = `| ${cols.map(() => '---').join(' | ')} |`;
            const bodyRows = ev.rows.slice(0, 25).map((row) => {
              const cells = cols.map((c) => {
                let val: unknown = '';
                if (c === 'file.name' || c === 'title') val = `[[${row.note.path.replace(/\.md$/i, '')}|${row.note.title}]]`;
                else if (c === 'file.words') val = row.note.wordCount;
                else if (c === 'file.folder') val = row.note.folder || '/';
                else if (c === 'file.tags' || c === 'tags') val = row.note.tags.map((t) => `#${t}`).join(' ');
                else if (c.startsWith('formula.')) val = row.formulas[c.slice(8)];
                else val = row.note.properties[c.startsWith('note.') ? c.slice(5) : c];
                return String(val ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
              });
              return `| ${cells.join(' | ')} |`;
            });
            const tableMd =
              ev.rows.length > 0
                ? [header, sep, ...bodyRows].join('\n')
                : '*(В базе нет записей по текущим фильтрам)*';
            return [p, tableMd] as const;
          }
          return [p, r.content] as const;
        } catch {
          return null;
        }
      })
    ).then((items) => {
      if (cancelled) return;
      const patch: Record<string, string> = {};
      for (const item of items) {
        if (item) patch[item[0]] = item[1];
      }
      if (Object.keys(patch).length > 0) {
        setEmbeddedMap((prev) => ({ ...prev, ...patch }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [body, activeVaultId, notes, embeddedMap]);

  const html = useMemo(
    () => renderObsidianMarkdown(body, { vaultId: activeVaultId, notes, embeddedMap }),
    [body, activeVaultId, notes, embeddedMap]
  );

  // Render Mermaid diagrams asynchronously after HTML mount
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const nodes = root.querySelectorAll<HTMLElement>('.mermaid-container[data-mermaid]');
    nodes.forEach((el, idx) => {
      const rawCode = decodeURIComponent(el.getAttribute('data-mermaid') || '');
      if (!rawCode) return;
      const renderId = `pz-mermaid-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      void mermaid
        .render(renderId, rawCode)
        .then(({ svg }) => {
          el.innerHTML = svg;
        })
        .catch((err) => {
          const div = document.createElement('div');
          div.className = 'text-xs text-red-400';
          div.textContent = `Ошибка Mermaid: ${(err as Error).message}`;
          el.replaceChildren(div);
        });
    });
  }, [html]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;

    // Copy code button
    const copyBtn = target.closest('.copy-code-btn') as HTMLElement | null;
    if (copyBtn) {
      const code = decodeURIComponent(copyBtn.getAttribute('data-code') || '');
      void navigator.clipboard?.writeText(code);
      toast('Код скопирован', 'success');
      return;
    }

    // Callout fold toggle
    const calloutTitle = target.closest('.obsidian-callout-title') as HTMLElement | null;
    if (calloutTitle) {
      const parent = calloutTitle.parentElement;
      const bodyEl = parent?.querySelector('.obsidian-callout-body') as HTMLElement | null;
      if (bodyEl) {
        bodyEl.style.display = bodyEl.style.display === 'none' ? '' : 'none';
      }
      return;
    }

    // Task checkbox toggle (skip YAML frontmatter & fenced code blocks)
    const cb = target.closest('.pz-task-checkbox') as HTMLInputElement | null;
    if (cb) {
      const idx = Number(cb.getAttribute('data-task-index') || '-1');
      if (idx >= 0) {
        let count = 0;
        const fmLines = getFrontmatterLineCount(content);
        const lines = content.split(/\r?\n/);
        let inFence = false;
        const nextLines = lines.map((line, lineIdx) => {
          if (lineIdx < fmLines) return line;
          if (/^```/.test(line.trim())) {
            inFence = !inFence;
            return line;
          }
          if (inFence) return line;
          const m = /^(\s*[-*+]\s+\[)([ xX])(\]\s*.*)$/.exec(line);
          if (m) {
            if (count === idx) {
              count++;
              return `${m[1]}${cb.checked ? 'x' : ' '}${m[3]}`;
            }
            count++;
          }
          return line;
        });
        onChangeContent(nextLines.join('\n'));
      }
      return;
    }

    // Footnote jump / backref smooth scroll
    const fnLink = target.closest('a.footnote-link, a.footnote-backref') as HTMLAnchorElement | null;
    if (fnLink) {
      e.preventDefault();
      const hash = fnLink.getAttribute('href')?.replace(/^#/, '');
      if (hash && containerRef.current) {
        const dest = containerRef.current.querySelector(`[id="${CSS.escape(hash)}"]`);
        dest?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    // Wikilink click
    const wiki = target.closest('a.wikilink') as HTMLElement | null;
    if (wiki) {
      e.preventDefault();
      setPreviewTarget(null);
      const linkTarget = wiki.getAttribute('data-wikilink');
      const heading = wiki.getAttribute('data-heading');
      if (linkTarget || heading) {
        onOpenWikilink(heading ? `${linkTarget || ''}#${heading}` : linkTarget || '');
      }
      return;
    }

    // Tag click
    const tagEl = target.closest('a.obsidian-tag') as HTMLElement | null;
    if (tagEl) {
      e.preventDefault();
      const tag = tagEl.getAttribute('data-tag');
      if (tag) {
        setLeftSidebar(true, 'search');
        void runSearch(`tag:#${tag}`);
      }
    }
  };

  return (
    <>
      <div
        ref={containerRef}
        onClick={handleClick}
        onMouseOver={handleMouseOver}
        onMouseOut={handleMouseOut}
        className="pz-prose pb-24"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <PagePreviewPopover
        target={previewTarget}
        onMouseEnter={cancelHidePreview}
        onMouseLeave={scheduleHidePreview}
        onOpen={(link) => {
          setPreviewTarget(null);
          onOpenWikilink(link);
        }}
      />
    </>
  );
};
