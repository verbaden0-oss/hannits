import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarChart3, Bell, ChevronRight, LifeBuoy, Settings, User } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon, Screen, SectionTitle } from '../../design/components'
import { useRecoveryView } from '../../state/planView'
import { useProfileStore } from '../../state/profile'
import { useProgress } from '../../state/progress'
import { useSyncStore } from '../../state/sync'
import { ProfileSettingsSheet } from './ProfileSettingsSheet'

/**
 * Профиль — личный хаб без лишних полей:
 * карточка аккаунта с аватаром, сводка «Мой ритм» со ссылкой в «Прогресс»,
 * системный блок (напоминания + восстановление) и единая шторка настроек.
 */
export function ProfileScreen() {
  const navigate = useNavigate()
  const settings = useProfileStore((s) => s.profile.settings)
  const session = useSyncStore((s) => s.session)
  const syncStatus = useSyncStore((s) => s.status)
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt)
  const progress = useProgress()
  const recovery = useRecoveryView()

  const [settingsOpen, setSettingsOpen] = useState(false)

  const syncTime = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null
  const accountTitle = session ? session.email : ru.profile.localTitle
  const accountHint = session
    ? syncTime
      ? `${ru.sync.status[syncStatus]} · ${syncTime}`
      : ru.sync.status[syncStatus]
    : ru.profile.localHint
  const initial = session?.email.trim().charAt(0).toUpperCase() || null

  const trailing = (
    <button
      type="button"
      onClick={() => setSettingsOpen(true)}
      aria-label={ru.profile.settingsTitle}
      className="touch flex items-center justify-center text-accent"
    >
      <Icon icon={Settings} size={22} />
    </button>
  )

  return (
    <Screen title={ru.screens.profile} trailing={trailing} back="/today">
      <button type="button" onClick={() => setSettingsOpen(true)} className="touch w-full text-left">
        <Card padding={2} className="flex items-center gap-2">
          <span className="flex size-[var(--stride-avatar)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-title font-bold text-accent">
            {initial ? initial : <Icon icon={User} size={24} />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold">{accountTitle}</span>
            <span className="truncate text-caption text-label-secondary">{accountHint}</span>
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
        </Card>
      </button>

      <SectionTitle>{ru.profile.rhythmTitle}</SectionTitle>
      <Card padding={1}>
        <button
          type="button"
          onClick={() => navigate('/progress')}
          aria-label={ru.profile.rhythmOpen}
          className="touch flex w-full items-center gap-1 p-1 text-left"
        >
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1">
            <div className="flex flex-col">
              <span className="text-title font-bold tabular-nums">{progress.records.bestStreak}</span>
              <span className="truncate text-caption text-label-secondary">{ru.profile.rhythmStreak}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-title font-bold tabular-nums">{progress.records.doneDays}</span>
              <span className="truncate text-caption text-label-secondary">{ru.profile.rhythmDays}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-title font-bold tabular-nums">
                {ru.progress.earnedOf(progress.earnedCount, progress.achievements.length)}
              </span>
              <span className="truncate text-caption text-label-secondary">{ru.profile.rhythmAwards}</span>
            </div>
          </div>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
        </button>
        <div className="row-separator">
          <button
            type="button"
            onClick={() => navigate('/progress')}
            className="touch flex w-full items-center gap-2 p-1 text-left"
          >
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
              <Icon icon={BarChart3} size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold">{ru.profile.progressRowTitle}</span>
              <span className="truncate text-caption text-label-secondary">{ru.profile.progressRowHint}</span>
            </span>
            <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
          </button>
        </div>
      </Card>

      <SectionTitle>{ru.profile.systemTitle}</SectionTitle>
      <Card padding={1}>
        <ul className="flex flex-col">
          <li>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="touch flex w-full items-center gap-2 p-1 text-left"
            >
              <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon icon={Bell} size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body font-semibold">{ru.profile.reminders}</span>
                <span className="truncate text-caption text-label-secondary">
                  {settings.reminderTime ?? ru.profile.remindersOff}
                </span>
              </span>
              <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
            </button>
          </li>
          <li className="row-separator-icon">
            <button
              type="button"
              onClick={() => navigate('/recovery')}
              className="touch flex w-full items-center gap-2 p-1 text-left"
            >
              <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
                <Icon icon={LifeBuoy} size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body font-semibold">{ru.plan.recovery.title}</span>
                <span className="truncate text-caption text-label-secondary">
                  {recovery.plan.enabled ? ru.profile.recoveryOn(recovery.days) : ru.profile.recoveryOff}
                </span>
              </span>
              <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
            </button>
          </li>
        </ul>
      </Card>

      <ProfileSettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Screen>
  )
}
