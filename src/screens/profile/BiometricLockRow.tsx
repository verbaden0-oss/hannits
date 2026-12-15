import { ScanFace } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Icon, Toggle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useAppLockStore } from '../../state/appLock'
import { isNativeIos, openNativeAppSettings } from '../../state/nativeIos'
import { useUiStore } from '../../state/ui'

/** Переключатель входа по Face ID / Touch ID (показывается только в нативном `.ipa`, где доступна биометрия). */
export function BiometricLockRow({ divider = false }: { divider?: boolean }) {
  const supported = useAppLockStore((s) => s.supported)
  const biometryKind = useAppLockStore((s) => s.biometryKind)
  const biometryDenied = useAppLockStore((s) => s.biometryDenied)
  const enabled = useAppLockStore((s) => s.enabled)
  const authenticating = useAppLockStore((s) => s.authenticating)
  const setEnabled = useAppLockStore((s) => s.setEnabled)
  const toast = useUiStore((s) => s.toast)

  if (!supported && !(biometryDenied && isNativeIos())) return null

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
      } else if (outcome === 'denied') {
        toast(copy.deniedHint)
      } else {
        toast(copy.authFailedToast)
      }
    })
  }

  return (
    <div className={['flex w-full flex-col gap-1 py-1.5', divider ? 'row-separator' : ''].join(' ')}>
      <div className="flex w-full items-center gap-1.5">
        <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={ScanFace} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-body font-medium leading-snug">{title}</div>
          <div className="line-clamp-2 text-caption text-label-secondary">
            {biometryDenied ? copy.deniedHint : copy.subtitle}
          </div>
        </div>
        {supported && (
          <Toggle checked={enabled} disabled={authenticating} label={title} onChange={handleToggle} />
        )}
      </div>
      {biometryDenied && isNativeIos() && (
        <Button
          size="small"
          variant="secondary"
          onClick={() => {
            void openNativeAppSettings().then((ok) => { if (!ok) toast(copy.settingsFailed) })
          }}
        >
          {copy.openIosSettings}
        </Button>
      )}
    </div>
  )
}
