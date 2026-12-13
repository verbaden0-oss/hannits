import { useEffect, useRef } from 'react'
import { KeyRound, ScanFace } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useAppLockStore } from '../../state/appLock'

/** Полноэкранный экран защиты Stride по Face ID / Touch ID / код-паролю устройства. */
export function AppLockGate() {
  const locked = useAppLockStore((s) => s.locked)
  const authenticating = useAppLockStore((s) => s.authenticating)
  const biometryKind = useAppLockStore((s) => s.biometryKind)
  const unlock = useAppLockStore((s) => s.unlock)
  const autoTried = useRef(false)

  useEffect(() => {
    if (!locked) {
      autoTried.current = false
      return
    }
    if (autoTried.current) return
    autoTried.current = true
    void unlock().then((ok) => {
      if (ok) haptic(HAPTIC_SUCCESS)
    })
  }, [locked, unlock])

  if (!locked) return null

  const copy = ru.profile.biometrics
  const actionLabel =
    biometryKind === 'faceId'
      ? copy.unlockAction
      : biometryKind === 'touchId'
        ? copy.unlockTouchIdAction
        : copy.unlockPasscodeAction

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.lockedTitle}
      className="ambient fixed inset-0 z-[85] flex flex-col items-center justify-center px-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <Card padding={3} className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
        <span className="flex size-7 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={biometryKind === 'passcode' ? KeyRound : ScanFace} size={28} />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 className="text-title font-bold text-label">{copy.lockedTitle}</h2>
          <p className="text-body text-label-secondary">{copy.lockedHint}</p>
        </div>
        <Button
          disabled={authenticating}
          onClick={() => {
            void unlock().then((ok) => {
              if (ok) haptic(HAPTIC_SUCCESS)
            })
          }}
        >
          {authenticating ? copy.unlocking : actionLabel}
        </Button>
      </Card>
    </div>
  )
}
