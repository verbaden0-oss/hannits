import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BarChart3,
  Bell,
  Camera,
  ChevronRight,
  Cloud,
  Database,
  Flame,
  LifeBuoy,
  MessageCircle,
  Palette,
  Settings,
  Sparkles,
} from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, EntityTile, Icon, Screen, SectionTitle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { openChatSheet } from '../../design/navigation'
import { AvatarError, processAvatarFile } from '../../state/avatar'
import { useCoachAiStore } from '../../state/coachAi'
import { useDeviceStore } from '../../state/device'
import { useRecoveryView } from '../../state/planView'
import { useProfileStore } from '../../state/profile'
import { useProgress } from '../../state/progress'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { UserAvatar } from '../shell/UserAvatar'
import { ProfileSettingsSheet, type SettingsSectionId } from './ProfileSettingsSheet'

/**
 * Профиль и настройки — единый плиточный хаб в стиле Stride (iOS 26 HIG):
 * карточка профиля с кастомной аватаркой, «Мой ритм», плитки всех разделов настроек
 * и быстрый переход в шторку с нужной секцией.
 */
export function ProfileScreen() {
  const m = useMotion()
  const navigate = useNavigate()
  const profile = useProfileStore((s) => s.profile)
  const updateProfile = useProfileStore((s) => s.update)
  const theme = useDeviceStore((s) => s.theme)
  const session = useSyncStore((s) => s.session)
  const syncStatus = useSyncStore((s) => s.status)
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt)
  const coachSettings = useCoachAiStore((s) => s.settings)
  const toast = useUiStore((s) => s.toast)
  const progress = useProgress()
  const recovery = useRecoveryView()

  const avatarInput = useRef<HTMLInputElement>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('root')
  const [savingAvatar, setSavingAvatar] = useState(false)

  const openSettings = (section: SettingsSectionId = 'root') => {
    setSettingsSection(section)
    setSettingsOpen(true)
  }

  const onQuickAvatarPicked = async (file: File | undefined) => {
    if (!file || savingAvatar) return
    setSavingAvatar(true)
    try {
      const dataUrl = await processAvatarFile(file)
      await updateProfile({ avatar: dataUrl })
      haptic(HAPTIC_SUCCESS)
      toast(ru.profile.avatar.saved)
    } catch (err) {
      const code = err instanceof AvatarError ? err.code : 'decode-failed'
      toast(ru.profile.avatar.errors[code])
    } finally {
      setSavingAvatar(false)
    }
  }

  const syncTime = lastSyncAt
    ? new Date(lastSyncAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : null
  const displayName = profile.name.trim() || (session ? session.email : ru.profile.localTitle)
  const accountHint = session
    ? syncTime
      ? `${ru.sync.status[syncStatus]} · ${syncTime}`
      : ru.sync.status[syncStatus]
    : ru.profile.localHint
  const syncDotTone = !session
    ? 'bg-label-secondary/50'
    : syncStatus === 'error'
      ? 'bg-warning'
      : syncStatus === 'offline'
        ? 'bg-label-secondary'
        : 'bg-ring-green'

  const coachToneKey = (coachSettings?.tone ?? 'direct') as 'soft' | 'direct' | 'hard'
  const coachStatusText = coachSettings?.enabled
    ? ru.profile.settingsItems.coachOn(ru.coachAi.tones[coachToneKey]?.title ?? '')
    : ru.profile.settingsItems.coachOff

  const trailing = (
    <motion.button
      type="button"
      whileTap={m.pressIcon.whileTap}
      transition={m.spring}
      onClick={() => {
        haptic()
        openSettings('root')
      }}
      aria-label={ru.profile.settingsTitle}
      className="touch flex items-center justify-center text-accent"
    >
      <Icon icon={Settings} size={22} />
    </motion.button>
  )

  return (
    <Screen title={ru.screens.profile} trailing={trailing} back="/today">
      <Card padding={2} className="flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          disabled={savingAvatar}
          onClick={() => {
            haptic()
            avatarInput.current?.click()
          }}
          aria-label={profile.avatar ? ru.profile.avatar.change : ru.profile.avatar.upload}
          className="relative shrink-0 rounded-full"
        >
          <UserAvatar
            src={profile.avatar}
            name={profile.name}
            email={session?.email}
            size="lg"
            className="ring-2 ring-accent/20"
          />
          <span className="absolute bottom-0 right-0 flex size-3.5 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm ring-2 ring-card">
            <Icon icon={Camera} size={14} />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={m.press.whileTap}
          transition={m.spring}
          onClick={() => {
            haptic()
            openSettings('profile')
          }}
          aria-label={ru.profile.editProfile}
          className="touch flex min-w-0 flex-1 items-center gap-1 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-title font-bold leading-tight">{displayName}</span>
            {profile.identity?.trim() && (
              <span className="truncate text-caption text-label">{profile.identity.trim()}</span>
            )}
            <span className="flex items-center gap-1 truncate text-caption text-label-secondary">
              <span className={['size-1 shrink-0 rounded-full', syncDotTone].join(' ')} aria-hidden="true" />
              <span className="truncate tabular-nums">{accountHint}</span>
            </span>
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary/70" />
        </motion.button>
      </Card>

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
          color={syncStatus === 'error' ? 'var(--color-warning)' : 'var(--color-accent)'}
          label={`${ru.profile.settingsItems.account}. ${session ? ru.sync.status[syncStatus] : ru.profile.settingsItems.accountOff}`}
          onPress={() => openSettings('account')}
          leading={
            <span
              className={[
                'flex size-[var(--stride-list-icon)] items-center justify-center rounded-full',
                syncStatus === 'error'
                  ? 'bg-warning/15 text-warning'
                  : session
                    ? 'bg-accent/15 text-accent'
                    : 'bg-fill text-label-secondary',
              ].join(' ')}
            >
              <Icon icon={Cloud} size={20} />
            </span>
          }
          title={ru.profile.settingsItems.account}
          meta={
            <span className="truncate tabular-nums">
              {session ? (syncTime ? `${ru.sync.status[syncStatus]} · ${syncTime}` : ru.sync.status[syncStatus]) : ru.profile.settingsItems.accountOff}
            </span>
          }
        />

        <EntityTile
          flipped={false}
          color="var(--color-ring-blue)"
          label={`${ru.profile.settingsItems.coach}. ${coachStatusText}`}
          onPress={() => openSettings('coach')}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
              <Icon icon={Sparkles} size={20} />
            </span>
          }
          title={ru.profile.settingsItems.coach}
          meta={<span className="truncate">{coachStatusText}</span>}
        />

        <EntityTile
          flipped={false}
          color="var(--color-warning)"
          label={`${ru.profile.reminders}. ${profile.settings.reminderTime ?? ru.profile.remindersOff}`}
          onPress={() => openSettings('reminders')}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning/15 text-warning">
              <Icon icon={Bell} size={20} />
            </span>
          }
          title={ru.profile.reminders}
          meta={<span className="truncate tabular-nums">{profile.settings.reminderTime ?? ru.profile.remindersOff}</span>}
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
          flipped={false}
          color="var(--color-ring-green)"
          label={`${ru.profile.settingsItems.appearance}. ${ru.profile.themes[theme]}`}
          onPress={() => openSettings('appearance')}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
              <Icon icon={Palette} size={20} />
            </span>
          }
          title={ru.profile.settingsItems.appearance}
          meta={<span className="truncate">{ru.profile.themes[theme]}</span>}
        />

        <EntityTile
          flipped={false}
          color="var(--color-ring-red)"
          label={`${ru.profile.data}. ${ru.profile.settingsItems.dataShort}`}
          onPress={() => openSettings('data')}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
              <Icon icon={Database} size={20} />
            </span>
          }
          title={ru.profile.data}
          meta={<span className="truncate">{ru.profile.settingsItems.dataShort}</span>}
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

      <input
        ref={avatarInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void onQuickAvatarPicked(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <ProfileSettingsSheet
        open={settingsOpen}
        initialSection={settingsSection}
        onClose={() => setSettingsOpen(false)}
      />
    </Screen>
  )
}
