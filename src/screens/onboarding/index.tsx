import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ru } from '../../content/ru'
import { Button, RingStack } from '../../design/components'
import { AccountForm } from '../shell/AccountForm'
import { useProfileStore } from '../../state/profile'
import { syncErrorText, useSyncStore } from '../../state/sync'

/** Вход уже выполнен: ждём данные аккаунта, а не показываем вход второй раз. */
function AccountLoading() {
  const updateProfile = useProfileStore((state) => state.update)
  const onboarded = useProfileStore((state) => state.profile.onboarded)
  const error = useSyncStore((state) => state.error)
  const status = useSyncStore((state) => state.status)
  const synced = useSyncStore((state) => state.status === 'idle' && state.lastSyncAt !== null)
  const syncNow = useSyncStore((state) => state.syncNow)
  const [saveFailed, setSaveFailed] = useState(false)

  const open = () => {
    setSaveFailed(false)
    void updateProfile({ onboarded: true }).catch(() => setSaveFailed(true))
  }

  // Данные пришли, а профиль не заполнен — это новый аккаунт: открываем приложение.
  useEffect(() => {
    if (!synced || onboarded) return
    void updateProfile({ onboarded: true }).catch(() => setSaveFailed(true))
  }, [synced, onboarded, updateProfile])

  const problem = saveFailed ? ru.common.saveError : error && status !== 'syncing' ? syncErrorText(error) : null
  return (
    <main className="ambient flex h-full flex-col items-center justify-center gap-2 overflow-y-auto px-3 pt-safe text-center">
      <h1 className="text-title font-bold">{ru.appName}</h1>
      {problem ? (
        <>
          <p role="alert" className="text-body text-label-secondary">{problem}</p>
          <div className="flex w-full max-w-sm flex-col gap-1">
            <Button onClick={() => void syncNow()}>{ru.common.retry}</Button>
            <Button variant="ghost" onClick={open}>{ru.onboarding.openAnyway}</Button>
          </div>
        </>
      ) : (
        <p role="status" aria-live="polite" className="text-body text-label-secondary">{ru.onboarding.loadingData}</p>
      )}
    </main>
  )
}

/** Entry point for returning users and people who want to begin locally. */
export function OnboardingScreen() {
  const navigate = useNavigate()
  const updateProfile = useProfileStore((state) => state.update)
  const onboarded = useProfileStore((state) => state.profile.onboarded)
  const pending = useSyncStore((state) => state.pending)
  const signedIn = useSyncStore((state) => state.session !== null)

  const [authBusy, setAuthBusy] = useState(false)
  const [guestBusy, setGuestBusy] = useState(false)
  const [guestError, setGuestError] = useState<string | null>(null)
  const authBusyRef = useRef(false)
  const guestBusyRef = useRef(false)

  useEffect(() => {
    if (onboarded) navigate('/today', { replace: true })
  }, [onboarded, navigate])

  const finishEntry = async () => {
    await updateProfile({ onboarded: true })
    navigate('/today', { replace: true })
  }

  const continueAsGuest = async () => {
    if (
      guestBusyRef.current ||
      authBusyRef.current ||
      useSyncStore.getState().pending
    ) {
      return
    }

    guestBusyRef.current = true
    setGuestBusy(true)
    setGuestError(null)
    try {
      await finishEntry()
    } catch {
      setGuestError(ru.common.saveError)
    } finally {
      guestBusyRef.current = false
      setGuestBusy(false)
    }
  }

  const accountBusyChanged = (busy: boolean) => {
    authBusyRef.current = busy
    setAuthBusy(busy)
  }

  const guestUnavailable = authBusy || guestBusy || Boolean(pending)

  if (signedIn) return <AccountLoading />

  return (
    <main className="ambient flex h-full flex-col overflow-y-auto px-2 py-3 pt-safe">
      <section
        aria-labelledby="welcome-heading"
        className="mx-auto my-auto flex w-full max-w-lg shrink-0 flex-col gap-3 pb-[max(var(--stride-space-3),env(safe-area-inset-bottom))]"
      >
        <header className="flex flex-col items-center gap-2 text-center">
          <div className="relative flex h-16 w-16 items-center justify-center" aria-hidden="true">
            <RingStack
              size={128}
              stroke={11}
              gap={3}
              rings={[
                { ratio: 0.78, hasPlan: true, color: 'var(--color-ring-red)' },
                { ratio: 0.63, hasPlan: true, color: 'var(--color-ring-green)' },
                { ratio: 0.46, hasPlan: true, color: 'var(--color-ring-blue)' },
              ]}
            />
            <span className="absolute text-title font-bold tracking-[-0.04em]">{ru.appName}</span>
          </div>
          <div className="flex flex-col gap-1">
            <h1 id="welcome-heading" className="text-large-title font-bold tracking-[-0.04em]">
              {ru.onboarding.welcomeTitle}
            </h1>
            <p className="mx-auto max-w-[34ch] text-body text-label-secondary">
              {ru.onboarding.welcomeHint}
            </p>
          </div>
        </header>

        <section className="surface flex flex-col gap-2 rounded-card p-2" aria-labelledby="login-heading">
          <h2 id="login-heading" className="px-1 text-title font-semibold">
            {ru.onboarding.loginTitle}
          </h2>
          <fieldset disabled={guestBusy} className="m-0 min-w-0 border-0 p-0">
            <AccountForm
              onBusyChange={accountBusyChanged}
              onDone={finishEntry}
            />
          </fieldset>
          {authBusy && (
            <p role="status" aria-live="polite" className="px-1 text-caption text-label-secondary">
              {ru.onboarding.entering}
            </p>
          )}

          <div className="flex items-center gap-2 py-1" role="separator" aria-label={ru.onboarding.divider}>
            <span className="h-px flex-1 bg-separator" />
            <span className="text-caption text-label-secondary">{ru.onboarding.divider}</span>
            <span className="h-px flex-1 bg-separator" />
          </div>

          <Button
            variant="secondary"
            className="w-full"
            disabled={guestUnavailable}
            aria-busy={guestBusy}
            onClick={() => void continueAsGuest()}
          >
            {guestBusy ? ru.onboarding.entering : ru.onboarding.guest}
          </Button>
          <p className="px-1 text-caption text-label-secondary">{ru.onboarding.guestHint}</p>
          {guestError && (
            <p role="alert" className="px-1 text-caption text-danger">
              {guestError}
            </p>
          )}
        </section>
      </section>
    </main>
  )
}
