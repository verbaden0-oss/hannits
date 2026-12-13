import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Presentation, X } from 'lucide-react';
import { parseFrontmatter, renderObsidianMarkdown } from '../lib/markdown';
import { useAppStore } from '../store/useAppStore';

export function splitMarkdownIntoSlides(body: string): string[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const slides: string[] = [];
  let current: string[] = [];
  let fenceChar: string | null = null;

  for (const line of lines) {
    const fm = /^(`{3,}|~{3,})/.exec(line.trim());
    if (fm) {
      if (!fenceChar) fenceChar = fm[1][0];
      else if (fm[1][0] === fenceChar) fenceChar = null;
      current.push(line);
      continue;
    }
    if (!fenceChar && /^\s*---\s*$/.test(line)) {
      const text = current.join('\n').trim();
      if (text) slides.push(text);
      current = [];
      continue;
    }
    current.push(line);
  }
  const tail = current.join('\n').trim();
  if (tail) slides.push(tail);
  return slides.length > 0 ? slides : ['*(Пустая заметка)*'];
}

export const SlidesModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const fileCache = useAppStore((s) => s.fileCache);
  const index = useAppStore((s) => s.index);

  const [slideIdx, setSlideIdx] = useState(0);

  const activePane = panes.find((p) => p.id === activePaneId);
  const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId);
  const content = activeTab && activeTab.kind === 'note' ? fileCache[activeTab.path]?.content || '' : '';

  const slides = useMemo(() => {
    const { body } = parseFrontmatter(content);
    return splitMarkdownIntoSlides(body);
  }, [content]);

  useEffect(() => {
    setSlideIdx(0);
  }, [modal, activeTab?.path]);

  useEffect(() => {
    if (modal !== 'slides') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        setSlideIdx(0);
      } else if (e.key === 'End') {
        setSlideIdx(slides.length - 1);
      } else if (e.key.toLowerCase() === 'f') {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          void document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, slides.length, setModal]);

  const currentHtml = useMemo(() => {
    if (modal !== 'slides') return '';
    return renderObsidianMarkdown(slides[slideIdx] || '', {
      vaultId: activeVaultId,
      notes: index?.notes || [],
      depth: 1,
    });
  }, [modal, slides, slideIdx, activeVaultId, index?.notes]);

  if (modal !== 'slides') return null;

  const progress = slides.length > 1 ? ((slideIdx + 1) / slides.length) * 100 : 100;

  return (
    <div className="fixed inset-0 z-50 bg-[#0d0e14] text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-black/30 text-xs">
        <div className="flex items-center gap-2 text-zinc-300">
          <Presentation className="w-4 h-4 text-violet-400" />
          <span className="font-semibold">{activeTab?.title || 'Презентация'}</span>
          <span className="text-zinc-500">
            Слайд {slideIdx + 1} / {slides.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (!document.fullscreenElement) {
                void document.documentElement.requestFullscreen?.().catch(() => {});
              } else {
                void document.exitFullscreen?.().catch(() => {});
              }
            }}
            title="На весь экран (F)"
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setModal(null)}
            title="Закрыть (Esc)"
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Slide Stage */}
      <div className="flex-1 flex items-center justify-center p-8 md:p-16 overflow-y-auto">
        <div
          className="pz-prose max-w-4xl w-full text-lg md:text-2xl leading-relaxed [&_h1]:text-4xl [&_h1]:md:text-5xl [&_h2]:text-3xl"
          dangerouslySetInnerHTML={{ __html: currentHtml }}
        />
      </div>

      {/* Progress & Controls */}
      <div className="h-1 bg-white/10 overflow-hidden">
        <div
          className="h-full w-full origin-left bg-violet-500 transition-transform duration-200 ease-spring"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>
      <div className="flex items-center justify-between px-6 py-3 bg-black/40 border-t border-white/10 text-xs text-zinc-400">
        <span>← / → или Пробел для переключения · Esc — выход</span>
        <div className="flex items-center gap-2">
          <button
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-30 text-white flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Назад
          </button>
          <button
            disabled={slideIdx >= slides.length - 1}
            onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-30 text-white flex items-center gap-1 cursor-pointer"
          >
            Далее <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
