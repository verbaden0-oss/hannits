import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './index.css';
import App from './App';

// iPhone home-screen app: keep the layout sized to the physical screen (see index.css)
(() => {
  const de = document.documentElement;
  const iosPwa =
    (navigator as Navigator & { standalone?: boolean }).standalone === true &&
    /iPhone|iPod/.test(navigator.userAgent);
  const vv = window.visualViewport;
  const setH = () => {
    if (!iosPwa) return;
    const land = window.innerWidth > window.innerHeight;
    const h = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    de.style.setProperty('--app-h', `${h}px`);
  };
  const reset = () => {
    setH();
    const active = document.activeElement;
    if (active && active.closest('.cm-editor, input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    const land = window.innerWidth > window.innerHeight;
    const fullH = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    if (vv && fullH - vv.height > 100) return; // keyboard open
    if (window.scrollY || de.scrollTop || document.body.scrollTop) {
      window.scrollTo(0, 0);
      de.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  };
  const later = () => {
    window.setTimeout(reset, 50);
    window.setTimeout(reset, 400);
  };
  if (iosPwa) {
    de.classList.add('ios-pwa');
    setH();
  }
  document.addEventListener('focusout', later);
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  vv?.addEventListener('resize', later);
})();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    void navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          window.dispatchEvent(
            new CustomEvent('obsidian:sw-update', { detail: { worker: reg.waiting } })
          );
        }
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(
                new CustomEvent('obsidian:sw-update', { detail: { worker: newWorker } })
              );
            }
          });
        });
      })
      .catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
