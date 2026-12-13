import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { parseFrontmatter, renderObsidianMarkdown } from '../lib/markdown';

interface PublicShareViewProps {
  token: string;
}

export const PublicShareView: React.FC<PublicShareViewProps> = ({ token }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [password, setPassword] = useState('');
  const [doc, setDoc] = useState<{ title: string; vaultId: string; content: string; updatedAt: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadShare = async (pwd?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPublicShare(token, pwd);
      if ('passwordRequired' in res && res.passwordRequired) {
        setPasswordRequired(true);
        setDoc({ title: res.title, vaultId: res.vaultId, content: '', updatedAt: 0 });
      } else if ('ok' in res) {
        setPasswordRequired(false);
        setDoc({ title: res.title, vaultId: res.vaultId, content: res.content, updatedAt: res.updatedAt });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadShare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', theme === 'dark');
    html.classList.toggle('light', theme === 'light');
  }, [theme]);

  const html = useMemo(() => {
    if (!doc || !doc.content) return '';
    const { body } = parseFrontmatter(doc.content);
    return renderObsidianMarkdown(body, { vaultId: doc.vaultId, notes: [] });
  }, [doc]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !html) return;
    const nodes = root.querySelectorAll<HTMLElement>('.mermaid-container[data-mermaid]');
    if (nodes.length === 0) return;
    void import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        theme: theme === 'light' ? 'default' : 'dark',
        securityLevel: 'strict',
      });
      nodes.forEach((el, idx) => {
        const code = decodeURIComponent(el.getAttribute('data-mermaid') || '');
        if (!code) return;
        void mermaid
          .render(`pub-mermaid-${idx}-${Date.now()}`, code)
          .then(({ svg }) => {
            el.innerHTML = svg;
          })
          .catch(() => {});
      });
    });
  }, [html, theme]);

  return (
    <div className="h-[100dvh] w-screen overflow-y-auto bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[var(--bg-secondary)]/90 backdrop-blur-xl px-4 py-3 flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-sm font-bold truncate">{doc?.title || 'Публичная заметка'}</div>
          {doc?.updatedAt ? (
            <div className="text-[11px] text-zinc-500">
              Обновлено: {new Date(doc.updatedAt).toLocaleString()}
            </div>
          ) : null}
        </div>
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2 rounded-xl border border-white/10 hover:bg-white/10 cursor-pointer"
          title="Переключить тему"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-8">
        {loading ? (
          <div className="text-center text-sm text-zinc-500 py-16">Загрузка публикации...</div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm text-red-300">
            {error}
          </div>
        ) : passwordRequired ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadShare(password);
            }}
            className="max-w-sm mx-auto rounded-2xl border border-white/15 bg-[var(--bg-secondary)] p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <Lock className="w-4 h-4 text-amber-400" /> Заметка защищена паролем
            </div>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Введите пароль доступа..."
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium cursor-pointer"
            >
              Открыть заметку
            </button>
          </form>
        ) : (
          <div
            ref={containerRef}
            className="pz-prose select-text pb-16"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </main>
    </div>
  );
};
