import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { haptic } from '../lib/mobileNative';
import { getFrontmatterLineCount, parseFrontmatter, renderObsidianMarkdown, resolveNoteTarget } from '../lib/markdown';
import { useAppStore } from '../store/useAppStore';
import { PagePreviewPopover, type PagePreviewTarget } from './PagePreviewPopover';
import { ImageLightbox } from './ImageLightbox';

interface MarkdownPreviewProps {
  content: string;
  activeFilePath?: string;
  scrollToLine?: number;
  scrollNonce?: number;
  onChangeContent: (next: string) => void;
  onOpenWikilink: (target: string) => void;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  content,
  activeFilePath,
  scrollToLine,
  scrollNonce,
  onChangeContent,
  onOpenWikilink,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const index = useAppStore((s) => s.index);
  const tree = useAppStore((s) => s.tree);
  const config = useAppStore((s) => s.config);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const runSearch = useAppStore((s) => s.runSearch);
  const toast = useAppStore((s) => s.toast);

  const [embeddedMap, setEmbeddedMap] = useState<Record<string, string>>({});
  const [previewTarget, setPreviewTarget] = useState<PagePreviewTarget | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; alt: string } | null>(null);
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
    if (config?.corePlugins?.pagePreview === false) return;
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
    () =>
      renderObsidianMarkdown(body, {
        vaultId: activeVaultId,
        notes,
        embeddedMap,
        tree,
        attachmentsFolder: config?.attachmentsFolder,
      }),
    [body, activeVaultId, notes, embeddedMap, tree, config?.attachmentsFolder]
  );

  // Render Mermaid diagrams asynchronously after HTML mount with theme matching config
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const nodes = root.querySelectorAll<HTMLElement>('.mermaid-container[data-mermaid]');
    if (nodes.length === 0) return;
    let cancelled = false;
    void import('mermaid')
      .then(({ default: mermaid }) => {
        if (cancelled) return;
        mermaid.initialize({
          startOnLoad: false,
          theme: config?.theme === 'light' ? 'default' : 'dark',
          securityLevel: 'strict',
        });
        nodes.forEach((el, idx) => {
          const rawCode = decodeURIComponent(el.getAttribute('data-mermaid') || '');
          if (!rawCode) return;
          const renderId = `pz-mermaid-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
          void mermaid
            .render(renderId, rawCode)
            .then(({ svg }) => {
              if (!cancelled) el.innerHTML = svg;
            })
            .catch((err) => {
              if (cancelled) return;
              const div = document.createElement('div');
              div.className = 'text-xs text-red-400';
              div.textContent = `Ошибка Mermaid: ${(err as Error).message}`;
              el.replaceChildren(div);
            });
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [html, config?.theme]);

  // Scroll to target line/heading in Reading mode
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !scrollToLine) return;
    const meta = activeFilePath ? notes.find((n) => n.path === activeFilePath) : undefined;
    const matchingHeading = meta?.headings
      ? [...meta.headings].reverse().find((h) => h.line <= scrollToLine)
      : undefined;

    let targetEl: HTMLElement | null = null;
    if (matchingHeading) {
      const headings = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'));
      const wanted = matchingHeading.text.trim().toLowerCase();
      targetEl = headings.find((h) => (h.textContent || '').trim().toLowerCase() === wanted) || null;
    }

    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.add('ring-2', 'ring-violet-500/60', 'rounded', 'bg-violet-500/15');
      window.setTimeout(() => {
        targetEl?.classList.remove('ring-2', 'ring-violet-500/60', 'rounded', 'bg-violet-500/15');
      }, 1400);
      return;
    }

    const totalLines = Math.max(1, content.split(/\r?\n/).length);
    const scrollParent = root.closest('.overflow-y-auto') as HTMLElement | null;
    if (scrollParent) {
      const ratio = Math.min(1, Math.max(0, (scrollToLine - 1) / totalLines));
      scrollParent.scrollTo({
        top: Math.round(ratio * Math.max(0, scrollParent.scrollHeight - scrollParent.clientHeight)),
        behavior: 'smooth',
      });
    }
  }, [scrollToLine, scrollNonce, activeFilePath, notes, content]);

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

    // Task checkbox toggle (skip YAML frontmatter & ```/~~~ fenced code blocks; support ul, ol, and > callout tasks)
    const cb = target.closest('.pz-task-checkbox') as HTMLInputElement | null;
    if (cb) {
      haptic('selection');
      const idx = Number(cb.getAttribute('data-task-index') || '-1');
      if (idx >= 0) {
        let count = 0;
        const fmLines = getFrontmatterLineCount(content);
        const lines = content.split(/\r?\n/);
        let fenceChar: string | null = null;
        const nextLines = lines.map((line, lineIdx) => {
          if (lineIdx < fmLines) return line;
          const fm = /^(`{3,}|~{3,})/.exec(line.trim());
          if (fm) {
            if (!fenceChar) fenceChar = fm[1][0];
            else if (fm[1][0] === fenceChar) fenceChar = null;
            return line;
          }
          if (fenceChar) return line;
          const m = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s*.*)$/.exec(line);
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
      return;
    }

    // Inline image click -> open Lightbox (unless inside external link)
    const imgEl = target.closest('img') as HTMLImageElement | null;
    if (imgEl && !target.closest('a:not(.wikilink)')) {
      e.preventDefault();
      setLightboxImg({ src: imgEl.src, alt: imgEl.alt || '' });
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
      {lightboxImg && (
        <ImageLightbox
          src={lightboxImg.src}
          alt={lightboxImg.alt}
          onClose={() => setLightboxImg(null)}
        />
      )}
    </>
  );
};
