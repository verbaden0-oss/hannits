import { useState } from 'react'
import { motion } from 'framer-motion'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon } from '../../design/components'
import { useMotion } from '../../design/motion'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { AccountForm } from '../shell/AccountForm'

/** Профиль: аккаунт и синхронизация. Без входа — форма; со входом — статус, «Синхронизировать», «Выйти». Удаление аккаунта — внизу экрана профиля. */
export function SyncCard() {
  const m = useMotion()
  const session = useSyncStore((s) => s.session)
  const status = useSyncStore((s) => s.status)
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt)
  const error = useSyncStore((s) => s.error)
  const syncNow = useSyncStore((s) => s.syncNow)
  const logout = useSyncStore((s) => s.logout)
  const toast = useUiStore((s) => s.toast)
  const [confirmLogout, setConfirmLogout] = useState(false)

  if (!session) {
    return (
      <Card className="flex flex-col gap-1">
        <p className="text-caption text-label-secondary">{error === 'auth' ? ru.sync.errors.auth : ru.sync.hint}</p>
        <AccountForm onDone={() => toast(ru.sync.loggedIn)} />
      </Card>
    )
  }

  const syncing = status === 'syncing'
  // Нет связи — спокойно (синхронизируем позже); настоящая ошибка — предупреждением.
  const problem = status === 'error'
  const waiting = status === 'offline'
  const time = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null
  // Подзаголовок статуса — только ошибка или время последней синхронизации; email — одной строкой ниже, без дубля.
  const sub = problem && error ? ru.sync.errors[error] : time ? ru.sync.lastSync(time) : null

  return (
    <Card className="flex flex-col gap-1">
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
        <div className="flex min-w-0 flex-col">
          <span className="text-body font-semibold">{ru.sync.status[status]}</span>
          {sub && <span className="truncate text-caption text-label-secondary">{sub}</span>}
        </div>
      </div>
      <p className="text-caption text-label-secondary">{ru.sync.signedInAs(session.email)}</p>
      <div className="flex gap-1">
        <Button variant="secondary" className="flex-1 bg-background" disabled={syncing} onClick={() => void syncNow()}>
          <Icon icon={RefreshCw} size={18} />
          {ru.sync.syncNow}
        </Button>
        <Button variant="ghost" className="text-danger" onClick={() => setConfirmLogout(true)}>
          {ru.sync.logout}
        </Button>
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
    </Card>
  )
}
