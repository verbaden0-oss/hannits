import React, { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, X } from 'lucide-react';
import { haptic } from '../lib/mobileNative';

interface ImageLightboxProps {
  src: string;
  alt?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, alt, onClose }) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement>(null);

  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch' | 'dismiss';
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    startDist: number;
    startScale: number;
    lastScale: number;
    lastX: number;
    lastY: number;
    lastDy: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    startDist: 0,
    startScale: 1,
    lastScale: 1,
    lastX: 0,
    lastY: 0,
    lastDy: 0,
  });

  const lastTapRef = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const applyTransform = (s: number, x: number, y: number, animate = false) => {
    const img = imgRef.current;
    if (!img) return;
    img.style.transition = animate ? 'transform 220ms var(--ease-spring)' : 'none';
    img.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    applyTransform(1, 0, 0, true);
  };

  const toggleDoubleTapZoom = () => {
    haptic('light');
    if (scale > 1.05) {
      resetZoom();
    } else {
      setScale(2.5);
      setOffset({ x: 0, y: 0 });
      applyTransform(2.5, 0, 0, true);
    }
  };

  const touchDist = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleTouchStart = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (e.touches.length === 2) {
      e.preventDefault();
      g.mode = 'pinch';
      g.startDist = Math.max(1, touchDist(e.touches[0], e.touches[1]));
      g.startScale = scale;
      g.lastScale = scale;
      g.lastX = offset.x;
      g.lastY = offset.y;
      return;
    }

    if (e.touches.length === 1) {
      const now = performance.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        toggleDoubleTapZoom();
        return;
      }
      lastTapRef.current = now;

      const t = e.touches[0];
      g.startX = t.clientX;
      g.startY = t.clientY;
      g.startOffsetX = offset.x;
      g.startOffsetY = offset.y;
      g.lastX = offset.x;
      g.lastY = offset.y;
      g.lastScale = scale;
      g.lastDy = 0;
      g.mode = scale > 1.05 ? 'pan' : 'dismiss';
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const dist = touchDist(e.touches[0], e.touches[1]);
      const nextScale = Math.max(1, Math.min(4, g.startScale * (dist / g.startDist)));
      g.lastScale = nextScale;
      if (nextScale <= 1.02) {
        g.lastX = 0;
        g.lastY = 0;
      }
      applyTransform(nextScale, g.lastX, g.lastY, false);
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    if (g.mode === 'pan') {
      e.preventDefault();
      const nx = g.startOffsetX + dx;
      const ny = g.startOffsetY + dy;
      g.lastX = nx;
      g.lastY = ny;
      applyTransform(g.lastScale, nx, ny, false);
    } else if (g.mode === 'dismiss') {
      g.lastDy = dy;
      if (Math.abs(dy) > 6) {
        applyTransform(1, 0, dy, false);
      }
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    const prevMode = g.mode;
    g.mode = 'none';

    if (prevMode === 'pinch') {
      const finalScale = g.lastScale <= 1.08 ? 1 : g.lastScale;
      const finalOffset = finalScale === 1 ? { x: 0, y: 0 } : { x: g.lastX, y: g.lastY };
      setScale(finalScale);
      setOffset(finalOffset);
      applyTransform(finalScale, finalOffset.x, finalOffset.y, true);
      return;
    }

    if (prevMode === 'pan') {
      setOffset({ x: g.lastX, y: g.lastY });
      return;
    }

    if (prevMode === 'dismiss') {
      if (Math.abs(g.lastDy) > 90) {
        haptic('light');
        onClose();
      } else {
        applyTransform(1, 0, 0, true);
      }
    }
  };

  const displayTitle = alt?.trim() || decodeURIComponent(src.split('/').pop()?.split('?')[0] || 'Изображение');

  return (
    <div
      role="dialog"
      aria-label="Просмотр изображения"
      onClick={onClose}
      className="no-print fixed inset-0 z-[60] bg-black/95 flex flex-col anim-backdrop-in select-none"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 bg-black/60 safe-top shrink-0 z-10"
      >
        <span className="text-xs font-medium text-zinc-200 truncate flex-1">{displayTitle}</span>
        <div className="flex items-center gap-1 shrink-0">
          {scale > 1.05 && (
            <button
              type="button"
              onClick={resetZoom}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-zinc-200 flex items-center gap-1 cursor-pointer"
              title="Сбросить масштаб"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{Math.round(scale * 100)}%</span>
            </button>
          )}
          <a
            href={src}
            download={displayTitle}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-zinc-300 hover:text-white hover:bg-white/10"
            title="Скачать"
            aria-label="Скачать"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Закрыть"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Stage */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          if (scale <= 1.05) onClose();
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onDoubleClick={(e) => {
          e.stopPropagation();
          toggleDoubleTapZoom();
        }}
        className="flex-1 min-h-0 flex items-center justify-center overflow-hidden p-2 touch-none"
      >
        <img
          ref={imgRef}
          src={src}
          alt={displayTitle}
          onClick={(e) => e.stopPropagation()}
          draggable={false}
          className="max-w-full max-h-full object-contain rounded-lg shadow-2xl will-change-transform"
          style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})` }}
        />
      </div>
    </div>
  );
};
