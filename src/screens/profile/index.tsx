import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarChart3, Bell, ChevronRight, Flame, LifeBuoy, MessageCircle, Settings, User } from 'lucide-react'
import type { ThemeSetting } from '../../db/types'
import { ru } from '../../content/ru'
import { Card, EntityTile, Icon, Screen, SectionTitle, Segmented } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { useDeviceStore } from '../../state/device'
import { useRecoveryView } from '../../state/planView'
import { useProfileStore } from '../../state/profile'
import { useProgress } from '../../state/progress'
import { useSyncStore } from '../../state/sync'
import { ProfileSettingsSheet } from './ProfileSettingsSheet'

const THEME_OPTIONS = [
  { value: 'system', label: ru.profile.themes.system },
  { value: 'light', label: ru.profile.themes.light },
  { value: 'dark', label: ru.profile.themes.dark },
] as const satisfies readonly { value: ThemeSetting; label: string }[]

/**
 * Профиль — личный хаб без лишних полей:
 * карточка аккаунта с аватаром, сводка «Мой ритм» со ссылкой в «Прогресс»,
 * системный блок (напоминания + восстановление) и единая шторка настроек.
 */
export function ProfileScreen() {
  const navigate = useNavigate()
  const settings = useProfileStore((s) => s.profile.settings)
  const theme = useDeviceStore((s) => s.theme)
  const setTheme = useDeviceStore((s) => s.setTheme)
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
      <div className="grid grid-cols-2 gap-1">
        <EntityTile
          wide
          flipped={false}
          color="var(--color-ring-green)"
          label={ru.profile.rhythmOpen}
          onPress={() => navigate('/progress')}
          leading={
            <div className="flex w-full items-center justify-between gap-1">
              <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                <Icon icon={BarChart3} size={20} />
              </span>
              <span className="flex items-center gap-1 text-caption font-semibold tabular-nums text-label-secondary">
                <span className="inline-flex items-center gap-0.5 text-warning">
                  <Icon icon={Flame} size={13} />
                  {progress.records.bestStreak}
                </span>
                <span>·</span>
                <span>{progress.records.doneDays}</span>
                <span>·</span>
                <span className="text-ring-green-label">
                  {ru.progress.earnedOf(progress.earnedCount, progress.achievements.length)}
                </span>
              </span>
            </div>
          }
          title={ru.profile.progressRowTitle}
          meta={<span className="truncate">{ru.profile.progressRowHint}</span>}
          progress={progress.achievements.length > 0 ? progress.earnedCount / progress.achievements.length : null}
        />
      </div>

      <SectionTitle>{ru.profile.systemTitle}</SectionTitle>
      <div className="grid grid-cols-2 gap-1">
        <EntityTile
          flipped={false}
          color="var(--color-accent)"
          label={`${ru.profile.reminders}. ${settings.reminderTime ?? ru.profile.remindersOff}`}
          onPress={() => setSettingsOpen(true)}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={Bell} size={20} />
            </span>
          }
          title={ru.profile.reminders}
          meta={<span className="truncate tabular-nums">{settings.reminderTime ?? ru.profile.remindersOff}</span>}
        />
        <EntityTile
          flipped={false}
          color="var(--color-ring-blue)"
          label={`${ru.plan.recovery.title}. ${recovery.plan.enabled ? ru.profile.recoveryOn(recovery.days) : ru.profile.recoveryOff}`}
          onPress={() => navigate('/recovery')}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
              <Icon icon={LifeBuoy} size={20} />
            </span>
          }
          title={ru.tabs.recovery}
          meta={
            <span className="truncate tabular-nums">
              {recovery.plan.enabled ? ru.profile.recoveryOn(recovery.days) : ru.profile.recoveryOff}
            </span>
          }
        />
        <EntityTile
          wide
          flipped={false}
          color="var(--color-accent)"
          label={`${ru.coachAi.chat.title}. ${ru.coachAi.chat.subtitle}`}
          onPress={() => openChatSheet()}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={MessageCircle} size={20} />
            </span>
          }
          title={ru.coachAi.chat.title}
          meta={<span className="truncate">{ru.coachAi.chat.subtitle}</span>}
        />
      </div>

      <Card padding={2} className="flex flex-col gap-1">
        <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">{ru.profile.theme}</span>
        <Segmented<ThemeSetting>
          label={ru.profile.theme}
          value={theme}
          onChange={setTheme}
          options={THEME_OPTIONS}
        />
      </Card>

      <ProfileSettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Screen>
  )
}
