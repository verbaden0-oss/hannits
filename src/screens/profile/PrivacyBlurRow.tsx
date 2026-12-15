import { EyeOff } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, Toggle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useDeviceStore } from '../../state/device'
import { isNativeIos } from '../../state/nativeIos'
import { useUiStore } from '../../state/ui'

/** Переключатель скрытия экрана в списке недавних приложений iOS (включён по умолчанию в `.ipa`). */
export function PrivacyBlurRow({ divider = false }: { divider?: boolean }) {
  const privacyBlur = useDeviceStore((s) => s.privacyBlur)
  const setPrivacyBlur = useDeviceStore((s) => s.setPrivacyBlur)
  const toast = useUiStore((s) => s.toast)

  if (!isNativeIos()) return null

  const copy = ru.profile.privacyBlur

  const handleToggle = (next: boolean) => {
    setPrivacyBlur(next)
    haptic(HAPTIC_SUCCESS)
    toast(next ? copy.enabledToast : copy.disabledToast)
  }

  return (
    <div className={['flex w-full items-center gap-1.5 py-1.5', divider ? 'row-separator' : ''].join(' ')}>
      <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
        <Icon icon={EyeOff} size={19} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-body font-medium leading-snug">{copy.title}</div>
        <div className="line-clamp-2 text-caption text-label-secondary">{copy.subtitle}</div>
      </div>
      <Toggle checked={privacyBlur} label={copy.title} onChange={handleToggle} />
    </div>
  )
}
