import { useState } from 'react'
import { motion } from 'framer-motion'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { AccountForm } from '../shell/AccountForm'

/** Встроенный блок «Аккаунт и синхронизация» внутри шторки настроек профиля. */
export function SyncPanel() {
  const m = useMotion()
  const session = useSyncStore((s) => s.session)
  const status = useSyncStore((s) => s.status)
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt)
  const error = useSyncStore((s) => s.error)
  const syncNow = useSyncStore((s) => s.syncNow)
  const logout = useSyncStore((s) => s.logout)
  const toast = useUiStore((s) => s.toast)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [confirmUnsynced, setConfirmUnsynced] = useState(false)

  const eraseAndLogout = async () => {
    if ((await logout('erase')) === 'unsynced') setConfirmUnsynced(true)
  }

  const syncing = status === 'syncing'
  const problem = status === 'error'
  const waiting = status === 'offline'
  const time = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null
  const sub = problem && error ? ru.sync.errors[error] : time ? ru.sync.lastSync(time) : null

  return (
    <>
      <Card className="flex flex-col gap-1.5 bg-background">
        {!session ? (
          <>
            <p className="text-caption text-label-secondary">{error === 'auth' ? ru.sync.errors.auth : ru.sync.hint}</p>
            <AccountForm onDone={() => toast(ru.sync.loggedIn)} />
          </>
        ) : (
          <>
            <div className="flex items-center gap-1">
              <span
                className={[
                  'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
                  problem ? 'bg-warning/15 text-warning' : waiting ? 'bg-fill text-label-secondary' : 'bg-accent/15 text-accent',
                ].join(' ')}
              >
                <motion.span className="flex" animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 1, ease: 'linear' } : m.spring}>
                  <Icon icon={syncing ? RefreshCw : problem || waiting ? CloudOff : Cloud} size={20} />
                </motion.span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body font-semibold">{ru.sync.status[status]}</span>
                <span className="truncate text-caption text-label-secondary">{sub ?? ru.sync.signedInAs(session.email)}</span>
              </span>
            </div>
            <div className="flex gap-1">
              <Button variant="secondary" className="flex-1 bg-card" disabled={syncing} onClick={() => void syncNow()}>
                <Icon icon={RefreshCw} size={18} />
                {ru.sync.syncNow}
              </Button>
              <Button variant="ghost" className="text-danger" onClick={() => setConfirmLogout(true)}>
                {ru.sync.logout}
              </Button>
            </div>
          </>
        )}
      </Card>

      <ConfirmSheet
        open={confirmLogout}
        title={ru.sync.logoutTitle}
        message={ru.sync.logoutHint}
        altLabel={ru.sync.logoutKeep}
        onAlt={() => void logout('keep')}
        confirmLabel={ru.sync.logoutErase}
        danger
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => void eraseAndLogout()}
      />
      <ConfirmSheet
        open={confirmUnsynced}
        title={ru.sync.unsyncedTitle}
        message={ru.sync.unsyncedHint}
        altLabel={ru.sync.unsyncedWait}
        onAlt={() => void syncNow()}
        confirmLabel={ru.sync.unsyncedErase}
        danger
        onClose={() => setConfirmUnsynced(false)}
        onConfirm={() => void logout('erase', { force: true })}
      />
    </>
  )
}
