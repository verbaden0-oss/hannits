import { Lock } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon } from '../../design/components'
import { useSyncStore } from '../../state/sync'
import { AccountForm } from './AccountForm'

/** Полноэкранный экран входа: без авторизации по почте и паролю приложение недоступно. */
export function AuthGate() {
  const expired = useSyncStore((s) => s.error === 'auth')
  return (
    <div
      role="main"
      aria-label={ru.sync.gateTitle}
      className="ambient fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <Card padding={3} className="flex w-full max-w-sm flex-col gap-2">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="flex size-7 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={Lock} size={26} />
          </span>
          <div className="flex flex-col gap-0.5">
            <h1 className="text-title font-bold text-label">{ru.sync.gateTitle}</h1>
            <p className="text-body text-label-secondary">{expired ? ru.sync.errors.auth : ru.sync.gateHint}</p>
          </div>
        </div>
        <AccountForm allowRegistration={false} />
      </Card>
    </div>
  )
}
