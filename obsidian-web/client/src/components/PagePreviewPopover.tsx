import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { api } from '../lib/api';
import { parseFrontmatter, renderObsidianMarkdown, resolveNoteTarget } from '../lib/markdown';
import { useAppStore } from '../store/useAppStore';

export interface PagePreviewTarget {
  link: string;
  x: number;
  y: number;
}

interface PagePreviewPopoverProps {
  target: PagePreviewTarget | null;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onOpen: (link: string) => void;
}

export const PagePreviewPopover: React.FC<PagePreviewPopoverProps> = ({
  target,
  onMouseEnter,
  onMouseLeave,
  onOpen,
}) => {
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const index = useAppStore((s) => s.index);
  const fileCache = useAppStore((s) => s.fileCache);

  const [loadedContent, setLoadedContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resolvedNote = useMemo(() => {
    if (!target || !index?.notes) return null;
    const clean = target.link.split('|')[0].split('#')[0].trim();
    return resolveNoteTarget(index.notes, clean);
  }, [target, index?.notes]);

  useEffect(() => {
    if (!resolvedNote) {
      setLoadedContent(null);
      return;
    }
    const cached = fileCache[resolvedNote.path]?.content;
    if (cached !== undefined) {
      setLoadedContent(cached);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void api
      .readFile(activeVaultId, resolvedNote.path)
      .then((res) => {
        if (!cancelled) {
          setLoadedContent(res.content);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedContent(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedNote, activeVaultId, fileCache]);

  const previewHtml = useMemo(() => {
    if (!loadedContent || !index?.notes) return '';
    const { body } = parseFrontmatter(loadedContent);
    return renderObsidianMarkdown(body.slice(0, 2500), {
      vaultId: activeVaultId,
      notes: index.notes,
      depth: 2,
    });
  }, [loadedContent, activeVaultId, index?.notes]);

  if (!target || !resolvedNote) return null;

  const left = Math.min(Math.max(12, target.x + 14), Math.max(12, window.innerWidth - 380));
  const top = Math.min(Math.max(12, target.y + 14), Math.max(12, window.innerHeight - 320));

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ left, top }}
      className="fixed z-50 w-[360px] max-h-[300px] flex flex-col rounded-2xl border border-white/15 bg-[#16171f]/96 backdrop-blur-xl shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-black/30">
        <div className="flex items-center gap-1.5 min-w-0">
          <FileText className="w-3.5 h-3.5 text-violet-400 shrink-0" />
          <span className="text-xs font-semibold text-zinc-100 truncate">{resolvedNote.title}</span>
        </div>
        <button
          onClick={() => onOpen(resolvedNote.path)}
          className="text-[11px] text-violet-300 hover:text-violet-200 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          Открыть <ExternalLink className="w-3 h-3" />
        </button>
      </div>
      {resolvedNote.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 px-3 py-1.5 border-b border-white/5">
          {resolvedNote.tags.slice(0, 6).map((t) => (
            <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
              #{t}
            </span>
          ))}
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
        {loading ? (
          <div className="text-zinc-500 py-4 text-center">Загрузка превью...</div>
        ) : (
          <div
            className="pz-prose text-xs [&_h1]:text-base [&_h2]:text-sm"
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        )}
      </div>
    </div>
  );
};
