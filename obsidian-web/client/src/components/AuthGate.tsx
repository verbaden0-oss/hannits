import React, { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const AuthGate: React.FC = () => {
  const login = useAppStore((s) => s.login);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(password);
    } catch (err) {
      setError((err as Error).message || 'Неверный пароль');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#0d0e12] text-zinc-100 p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(139,92,246,0.18),transparent_55%)] pointer-events-none" />
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-900/70 backdrop-blur-xl p-8 shadow-2xl shadow-black/50 relative z-10"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="h-12 w-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">ObsidianWeb VPS</h1>
            <p className="text-xs text-zinc-400">Защищённый доступ к вашей базе знаний</p>
          </div>
        </div>

        <label className="block text-xs font-medium text-zinc-400 mb-2">Пароль хранилища</label>
        <div className="relative mb-4">
          <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Введите пароль доступа..."
            className="w-full rounded-xl bg-black/40 border border-white/10 pl-10 pr-4 py-3 text-sm text-zinc-100 focus:outline-none focus:border-violet-500/70 transition"
          />
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !password}
          className="w-full rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium py-3 text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <span>{loading ? 'Проверка...' : 'Войти в хранилище'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
