import { useEffect, useState } from 'react';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Keeps an overlay mounted long enough for its CSS enter/exit transitions to run.
 */
export function usePresence(open: boolean, exitMs = 260): { mounted: boolean; visible: boolean } {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: number | undefined;

    if (open) {
      setMounted(true);
      if (prefersReducedMotion()) {
        setVisible(true);
      } else {
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            setVisible(true);
          });
        });
      }
    } else {
      setVisible(false);
      const delay = prefersReducedMotion() ? 0 : exitMs;
      timer = window.setTimeout(() => {
        setMounted(false);
      }, delay);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [open, exitMs]);

  return { mounted, visible };
}
