import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, Sheet } from '../../design/components'
import { useMotion } from '../../design/motion'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { AccountForm } from '../shell/AccountForm'

/** Профиль: одна строка со статусом синхронизации; вход, «Синхронизировать» и «Выйти» — в шторке. */
export function SyncCard() {
  const m = useMotion()
  const session = useSyncStore((s) => s.session)
  const status = useSyncStore((s) => s.status)
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt)
  const error = useSyncStore((s) => s.error)
  const syncNow = useSyncStore((s) => s.syncNow)
  const logout = useSyncStore((s) => s.logout)
  const toast = useUiStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const syncing = status === 'syncing'
  const problem = status === 'error'
  const waiting = status === 'offline'
  const time = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null
  const sub = problem && error ? ru.sync.errors[error] : time ? ru.sync.lastSync(time) : null
  const title = session ? ru.sync.status[status] : ru.sync.title
  const hint = session ? (sub ?? ru.sync.signedInAs(session.email)) : ru.sync.hint

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="touch w-full text-left">
        <Card padding={1} className="flex items-center gap-1">
          <span
            className={[
              'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
              !session ? 'bg-fill text-label-secondary' : problem ? 'bg-warning/15 text-warning' : waiting ? 'bg-fill text-label-secondary' : 'bg-accent/15 text-accent',
            ].join(' ')}
          >
            <motion.span className="flex" animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 1, ease: 'linear' } : m.spring}>
              <Icon icon={session ? (syncing ? RefreshCw : problem || waiting ? CloudOff : Cloud) : CloudOff} size={20} />
            </motion.span>
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold">{title}</span>
            <span className="truncate text-caption text-label-secondary">{hint}</span>
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
        </Card>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label={ru.sync.title}>
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.sync.title}</h2>
          {!session ? (
            <>
              <p className="text-caption text-label-secondary">{error === 'auth' ? ru.sync.errors.auth : ru.sync.hint}</p>
              <AccountForm
                onDone={() => {
                  setOpen(false)
                  toast(ru.sync.loggedIn)
                }}
              />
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
                  <Icon icon={problem || waiting ? CloudOff : Cloud} size={20} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-body font-semibold">{ru.sync.status[status]}</span>
                  {sub && <span className="text-caption text-label-secondary">{sub}</span>}
                </span>
              </div>
              <p className="text-caption text-label-secondary">{ru.sync.signedInAs(session.email)}</p>
              <Button variant="secondary" className="bg-background" disabled={syncing} onClick={() => void syncNow()}>
                <Icon icon={RefreshCw} size={18} />
                {ru.sync.syncNow}
              </Button>
              <Button variant="ghost" className="text-danger" onClick={() => setConfirmLogout(true)}>
                {ru.sync.logout}
              </Button>
            </>
          )}
        </div>
        <ConfirmSheet
          open={confirmLogout}
          title={ru.sync.logoutTitle}
          message={ru.sync.logoutHint}
          altLabel={ru.sync.logoutKeep}
          onAlt={() => void logout('keep')}
          confirmLabel={ru.sync.logoutErase}
          danger
          onClose={() => setConfirmLogout(false)}
          onConfirm={() => void logout('erase')}
        />
      </Sheet>
    </>
  )
}
