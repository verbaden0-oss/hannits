import { useState } from 'react'
import { ru } from '../../content/ru'
import { Button } from '../../design/components'
import { describeSyncError, useSyncStore } from '../../state/sync'

export interface AccountFormProps {
  /** Вход прошёл (первая синхронизация уже выполнена). */
  onDone?: () => void
}

/** Вход или регистрация по email и паролю. Поля — с автозаполнением менеджера паролей. */
export function AccountForm({ onDone }: AccountFormProps) {
  const login = useSyncStore((s) => s.login)
  const register = useSyncStore((s) => s.register)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pending = useSyncStore((s) => s.pending)
  const resolvePending = useSyncStore((s) => s.resolvePending)
  const cancelPending = useSyncStore((s) => s.cancelPending)

  const submit = async () => {
    if (busy) return
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(ru.sync.errors['bad-credentials'])
      return
    }
    if (mode === 'register' && password.length < 8) {
      setError(ru.sync.errors['weak-password'])
      return
    }
    if (password.length < 1) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      const outcome = await (mode === 'login' ? login(email, password) : register(email, password))
      if (outcome === 'done') onDone?.()
    } catch (e) {
      setError(describeSyncError(e))
    } finally {
      setBusy(false)
    }
  }

  const resolve = async (choice: 'replace' | 'merge') => {
    setBusy(true)
    try {
      await resolvePending(choice)
      onDone?.()
    } catch (e) {
      setError(describeSyncError(e))
    } finally {
      setBusy(false)
    }
  }

  // На устройстве данные другого аккаунта: не смешиваем молча.
  if (pending) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold">{ru.sync.otherDataTitle}</p>
        <p className="text-caption text-label-secondary">{ru.sync.otherDataHint(pending.email)}</p>
        <Button onClick={() => void resolve('replace')} disabled={busy}>
          {ru.sync.otherDataReplace}
        </Button>
        <Button variant="secondary" className="bg-background" onClick={() => void resolve('merge')} disabled={busy}>
          {ru.sync.otherDataMerge}
        </Button>
        <Button variant="ghost" onClick={cancelPending} disabled={busy}>
          {ru.common.cancel}
        </Button>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <input
        className="field bg-background"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={ru.sync.email}
        aria-label={ru.sync.email}
      />
      <input
        className="field bg-background"
        type="password"
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={mode === 'register' ? `${ru.sync.password} · ${ru.sync.passwordHint}` : ru.sync.password}
        aria-label={ru.sync.password}
      />
      {error && (
        <p role="alert" className="px-1 text-caption text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={email.trim().length === 0 || password.length === 0 || busy}>
        {mode === 'login' ? ru.sync.login : ru.sync.register}
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          setMode(mode === 'login' ? 'register' : 'login')
          setError(null)
        }}
      >
        {mode === 'login' ? ru.sync.switchToRegister : ru.sync.switchToLogin}
      </Button>
    </form>
  )
}
