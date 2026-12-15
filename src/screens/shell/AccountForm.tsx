import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon, Toggle } from '../../design/components'
import { describeSyncError, useSyncStore } from '../../state/sync'

export interface AccountFormProps {
  /** Вход прошёл (первая синхронизация уже выполнена). */
  onDone?: () => void | Promise<void>
  allowRegistration?: boolean
  onBusyChange?: (busy: boolean) => void
}

/** Вход по email и паролю. Поля — с автозаполнением менеджера паролей. */
export function AccountForm({ onDone, allowRegistration = false, onBusyChange }: AccountFormProps) {
  const login = useSyncStore((s) => s.login)
  const register = useSyncStore((s) => s.register)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [includePrivate, setIncludePrivate] = useState(false)

  const pending = useSyncStore((s) => s.pending)
  const resolvePending = useSyncStore((s) => s.resolvePending)
  const cancelPending = useSyncStore((s) => s.cancelPending)

  const setWorking = (value: boolean) => {
    setBusy(value)
    onBusyChange?.(value)
  }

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
    setWorking(true)
    setError(null)
    try {
      const outcome = await (mode === 'login' ? login(email, password) : register(email, password))
      if (outcome === 'done') await onDone?.()
    } catch (e) {
      setError(describeSyncError(e))
    } finally {
      setWorking(false)
    }
  }

  const resolve = async (choice: 'replace' | 'merge') => {
    if (busy) return
    setWorking(true)
    setError(null)
    try {
      await resolvePending(choice, { includePrivate })
      await onDone?.()
    } catch (e) {
      setError(describeSyncError(e))
    } finally {
      setWorking(false)
    }
  }

  // На устройстве данные другого аккаунта: не смешиваем молча.
  if (pending) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold">{ru.sync.otherDataTitle}</p>
        <p className="text-caption text-label-secondary">{ru.sync.otherDataHint(pending.email)}</p>
        {error && <p role="alert" className="px-1 text-caption text-danger">{error}</p>}
        <Button onClick={() => void resolve('replace')} disabled={busy}>
          {ru.sync.otherDataReplace}
        </Button>
        <Button variant="secondary" onClick={() => void resolve('merge')} disabled={busy}>
          {ru.sync.otherDataMerge}
        </Button>
        <Toggle checked={includePrivate} onChange={setIncludePrivate} disabled={busy} label={ru.sync.otherDataIncludePrivate}>
          {ru.sync.otherDataIncludePrivate}
        </Toggle>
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
        className="field"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        disabled={busy}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={ru.sync.email}
        aria-label={ru.sync.email}
      />
      <div className="relative flex items-center">
        <input
          className="field w-full pr-[var(--stride-touch)]"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          type={showPassword ? 'text' : 'password'}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          disabled={busy}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === 'register' ? `${ru.sync.password} · ${ru.sync.passwordHint}` : ru.sync.password}
          aria-label={ru.sync.password}
        />
        <button
          type="button"
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? ru.sync.hidePassword : ru.sync.showPassword}
          aria-pressed={showPassword}
          className="touch absolute right-0 flex size-[var(--stride-touch)] items-center justify-center rounded-button text-label-secondary"
        >
          <Icon icon={showPassword ? EyeOff : Eye} size={19} />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-1 text-caption text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={email.trim().length === 0 || password.length === 0 || busy}>
        {mode === 'login' ? ru.sync.login : ru.sync.register}
      </Button>
      {allowRegistration && <Button
        variant="ghost"
        disabled={busy}
        onClick={() => {
          setMode(mode === 'login' ? 'register' : 'login')
          setError(null)
        }}
      >
        {mode === 'login' ? ru.sync.switchToRegister : ru.sync.switchToLogin}
      </Button>}
    </form>
  )
}
