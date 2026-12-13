import { ScanFace } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, Toggle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useAppLockStore } from '../../state/appLock'
import { useUiStore } from '../../state/ui'

/** Переключатель входа по Face ID / Touch ID (показывается только в нативном `.ipa`, где доступна биометрия). */
export function BiometricLockRow({ divider = false }: { divider?: boolean }) {
  const supported = useAppLockStore((s) => s.supported)
  const biometryKind = useAppLockStore((s) => s.biometryKind)
  const enabled = useAppLockStore((s) => s.enabled)
  const authenticating = useAppLockStore((s) => s.authenticating)
  const setEnabled = useAppLockStore((s) => s.setEnabled)
  const toast = useUiStore((s) => s.toast)

  if (!supported) return null

  const copy = ru.profile.biometrics
  const title =
    biometryKind === 'faceId'
      ? copy.title
      : biometryKind === 'touchId'
        ? copy.touchIdTitle
        : copy.passcodeTitle

  const handleToggle = (next: boolean) => {
    void setEnabled(next).then((outcome) => {
      if (outcome === 'ok') {
        haptic(HAPTIC_SUCCESS)
        toast(next ? copy.enabledToast : copy.disabledToast)
      } else if (outcome === 'unavailable') {
        toast(copy.unavailableToast)
      } else {
        toast(copy.authFailedToast)
      }
    })
  }

  return (
    <div className={['flex w-full items-center gap-1.5 py-1.5', divider ? 'row-separator' : ''].join(' ')}>
      <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
        <Icon icon={ScanFace} size={19} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-body font-medium">{title}</div>
        <div className="truncate text-caption text-label-secondary">{copy.subtitle}</div>
      </div>
      <Toggle checked={enabled} disabled={authenticating} label={title} onChange={handleToggle} />
    </div>
  )
}
