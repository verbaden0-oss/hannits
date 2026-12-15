import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Wind } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, OpenEyesMark, OrbitDial } from '../../design/components'
import { HAPTIC_SUCCESS, haptic, warmUpAudio } from '../../design/haptics'
import { useWakeLock } from '../../design/wakeLock'
import { useAppLockStore } from '../../state/appLock'
import { BreathWord, BreathingOrb, OrbSpace } from '../sos/BreathingOrb'
import { WaitTimer } from '../sos/WaitTimer'

type EmergencyPhase = 'breathe' | 'wait' | 'done'
const EMERGENCY_WAIT_MIN = 3

/**
 * Полноэкранный экран защиты OpenEyes по Face ID / Touch ID / код-паролю устройства.
 * Позволяет пройти экстренную дыхательную паузу SOS без доступа к личным записям до разблокировки.
 */
export function AppLockGate() {
  const locked = useAppLockStore((s) => s.locked)
  const authenticating = useAppLockStore((s) => s.authenticating)
  const biometryKind = useAppLockStore((s) => s.biometryKind)
  const emergencySosOpen = useAppLockStore((s) => s.emergencySosOpen)
  const unlock = useAppLockStore((s) => s.unlock)
  const openEmergencySos = useAppLockStore((s) => s.openEmergencySos)
  const closeEmergencySos = useAppLockStore((s) => s.closeEmergencySos)
  const autoTried = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const panel = dialog.current
    if (!locked || !panel) return
    panel.showModal()
    return () => panel.close()
  }, [locked])
  const [sosPhase, setSosPhase] = useState<EmergencyPhase>('wait')

  useWakeLock(locked && emergencySosOpen && (sosPhase === 'breathe' || sosPhase === 'wait'))

  const finishEmergencyWait = useCallback(() => {
    setSosPhase((prev) => (prev === 'wait' ? 'done' : prev))
  }, [])

  useEffect(() => {
    if (!locked || !emergencySosOpen) {
      setSosPhase('wait')
    }
  }, [locked, emergencySosOpen])

  useEffect(() => {
    if (!locked) {
      autoTried.current = false
      return
    }
    if (emergencySosOpen || autoTried.current) return
    autoTried.current = true
    void unlock().then((ok) => {
      if (ok) haptic(HAPTIC_SUCCESS)
    })
  }, [locked, emergencySosOpen, unlock])

  if (!locked) return null

  const copy = ru.profile.biometrics
  const actionLabel =
    biometryKind === 'faceId'
      ? copy.unlockAction
      : biometryKind === 'touchId'
        ? copy.unlockTouchIdAction
        : copy.unlockPasscodeAction

  const handleUnlock = () => {
    void unlock().then((ok) => {
      if (ok) haptic(HAPTIC_SUCCESS)
    })
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => event.preventDefault()}
      role="dialog"
      aria-modal="true"
      aria-label={emergencySosOpen ? ru.sos.title : copy.lockedTitle}
      className="ambient fixed inset-0 z-[85] m-0 h-full max-h-none w-full max-w-none flex-col items-center justify-center-safe text-label open:flex overflow-y-auto px-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {emergencySosOpen ? (
        <Card padding={3} className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
          {sosPhase === 'breathe' && (
            <>
              <OrbSpace size="var(--stride-dial-size-large)">
                <BreathingOrb>
                  <BreathWord className="text-title font-bold leading-none" />
                </BreathingOrb>
              </OrbSpace>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-title font-bold text-label">{ru.sos.breatheTitle}</h2>
                <p className="text-body text-label-secondary">{ru.sos.breatheHint}</p>
              </div>
              <div className="flex w-full flex-col gap-1">
                <Button
                  onClick={() => {
                    warmUpAudio()
                    setSosPhase('wait')
                  }}
                >
                  {copy.emergencySosTimer}
                </Button>
                <Button variant="ghost" onClick={closeEmergencySos}>
                  {copy.emergencySosBack}
                </Button>
              </div>
            </>
          )}

          {sosPhase === 'wait' && (
            <>
              <WaitTimer minutes={EMERGENCY_WAIT_MIN} onDone={finishEmergencyWait} />
              <div className="flex flex-col gap-0.5">
                <h2 className="text-title font-bold text-label">{ru.sos.waitTitle}</h2>
                <p className="text-body text-label-secondary">{ru.sos.waitHint}</p>
              </div>
              <div className="flex w-full flex-col gap-1">
                <Button variant="secondary" onClick={finishEmergencyWait}>
                  {ru.sos.finishEarly}
                </Button>
                <Button variant="ghost" onClick={closeEmergencySos}>
                  {copy.emergencySosBack}
                </Button>
              </div>
            </>
          )}

          {sosPhase === 'done' && (
            <>
              <span className="flex size-7 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                <Icon icon={Wind} size={26} />
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-title font-bold text-label">{copy.emergencySosDoneTitle}</h2>
                <p className="text-body text-label-secondary">{copy.emergencySosDoneHint}</p>
              </div>
              <div className="flex w-full flex-col gap-1">
                <Button disabled={authenticating} onClick={handleUnlock}>
                  {authenticating ? copy.unlocking : actionLabel}
                </Button>
                <Button variant="secondary" onClick={() => setSosPhase('breathe')}>
                  {copy.emergencySosRepeat}
                </Button>
              </div>
            </>
          )}
        </Card>
      ) : (
        <Card padding={3} className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
          <div aria-hidden="true">
            <OrbitDial
              size="var(--stride-gate-dial-size)"
              main={{ ratio: 0.72, hasPlan: true, color: 'var(--color-ring-habits)' }}
              label={copy.lockedTitle}
              center={
                <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <OpenEyesMark size={28} />
                </span>
              }
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <h2 className="text-title font-bold text-label">{copy.lockedTitle}</h2>
            <p className="text-body text-label-secondary">{copy.lockedHint}</p>
          </div>
          <div className="flex w-full flex-col gap-1">
            <Button disabled={authenticating} onClick={handleUnlock}>
              {authenticating ? copy.unlocking : actionLabel}
            </Button>
            <Button
              variant="ghost"
              disabled={authenticating}
              onClick={() => {
                warmUpAudio()
                openEmergencySos()
              }}
            >
              <Icon icon={Wind} size={18} />
              {copy.emergencySosAction}
            </Button>
          </div>
        </Card>
      )}
    </dialog>
  )
}
