import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Bell,
  Camera,
  ChevronRight,
  Cloud,
  Database,
  LifeBuoy,
  Palette,
  Sparkles,
} from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon, ListRow, Screen, SectionTitle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { AvatarError, processAvatarFile } from '../../state/avatar'
import { useCoachAiStore } from '../../state/coachAi'
import { useDeviceStore } from '../../state/device'
import { useRecoveryView } from '../../state/planView'
import { useProfileStore } from '../../state/profile'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { UserAvatar } from '../shell/UserAvatar'
import { BiometricLockRow } from './BiometricLockRow'
import { PrivacyBlurRow } from './PrivacyBlurRow'
import { ProfileSettingsSheet, type SettingsSectionId } from './ProfileSettingsSheet'

/**
 * Профиль и настройки: карточка профиля с аватаркой и список разделов в стиле iOS Settings;
 * строка открывает шторку сразу на нужной секции. Прогресс и чат доступны из «Плана» и таб-бара.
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

  const recovery = useRecoveryView()

  const avatarInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useSearchParams()
  const sectionParam = search.get('settings')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('root')
  const [savingAvatar, setSavingAvatar] = useState(false)

  useEffect(() => {
    if (sectionParam !== 'coach' && sectionParam !== 'account') return
    setSettingsSection(sectionParam)
    setSettingsOpen(true)
    const next = new URLSearchParams(search)
    next.delete('settings')
    setSearch(next, { replace: true })
  }, [sectionParam, search, setSearch])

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

  return (
    <Screen title={ru.screens.profile} back="/today">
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

      <SectionTitle>{ru.profile.systemTitle}</SectionTitle>
      <Card padding={2} className="flex flex-col">
        <ListRow
          icon={Cloud}
          iconTone={
            syncStatus === 'error'
              ? 'bg-warning/15 text-warning'
              : session
                ? 'bg-accent/15 text-accent'
                : 'bg-fill text-label-secondary'
          }
          title={ru.profile.settingsItems.account}
          value={session ? accountHint : ru.profile.settingsItems.accountOff}
          onPress={() => openSettings('account')}
        />
        <ListRow
          divider
          icon={Sparkles}
          iconTone="bg-ring-blue/15 text-ring-blue-label"
          title={ru.profile.settingsItems.coach}
          value={coachStatusText}
          onPress={() => openSettings('coach')}
        />
        <ListRow
          divider
          icon={Bell}
          iconTone="bg-warning/15 text-warning"
          title={ru.profile.reminders}
          value={profile.settings.reminderTime ?? ru.profile.remindersOff}
          onPress={() => openSettings('reminders')}
        />
        <ListRow
          divider
          icon={LifeBuoy}
          iconTone="bg-ring-blue/15 text-ring-blue-label"
          title={ru.tabs.recovery}
          value={recovery.plan.enabled ? ru.profile.recoveryOn(recovery.days) : ru.profile.recoveryOff}
          onPress={() => navigate('/recovery')}
        />
        <ListRow
          divider
          icon={Palette}
          iconTone="bg-ring-green/15 text-ring-green-label"
          title={ru.profile.settingsItems.appearance}
          value={ru.profile.themes[theme]}
          onPress={() => openSettings('appearance')}
        />
        <ListRow
          divider
          icon={Database}
          iconTone="bg-ring-red/15 text-ring-red-label"
          title={ru.profile.data}
          value={ru.profile.settingsItems.dataShort}
          onPress={() => openSettings('data')}
        />
        <PrivacyBlurRow divider />
        <BiometricLockRow divider />
      </Card>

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
