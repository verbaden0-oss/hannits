import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  Camera,
  Check,
  ChevronRight,
  Cloud,
  Database,
  Download,
  Palette,
  Sparkles,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import type { ThemeSetting } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, ListRow, Segmented, Sheet, Toggle } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { AvatarError, processAvatarFile } from '../../state/avatar'
import { describeImportError, exportData, importData, inspectBackupFile, type BackupPreview } from '../../state/backup'
import { useCoachAiStore } from '../../state/coachAi'
import { TEXT_SCALES, useDeviceStore, type TextScale } from '../../state/device'
import { openNativeAppSettings } from '../../state/nativeIos'
import { useProfileStore } from '../../state/profile'
import { isNativeRemindersPlatform, refreshNativeNotificationStatus } from '../../state/nativeReminders'
import {
  enableNotifications,
  notificationStatus,
  sendTestPushNotification,
  showNotification,
  type NotificationStatus,
} from '../../state/reminders'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { UserAvatar } from '../shell/UserAvatar'
import { BiometricLockRow } from './BiometricLockRow'
import { CoachSettings } from './CoachSettings'
import { PrivacyBlurRow } from './PrivacyBlurRow'
import { SyncPanel } from './SyncCard'
import { TelegramPanel } from './TelegramPanel'

const DEFAULT_TIME = '08:00'

export type SettingsSectionId = 'root' | 'profile' | 'account' | 'coach' | 'reminders' | 'appearance' | 'data'

const THEME_OPTIONS = [
  { value: 'system', label: ru.profile.themes.system },
  { value: 'light', label: ru.profile.themes.light },
  { value: 'dark', label: ru.profile.themes.dark },
] as const satisfies readonly { value: ThemeSetting; label: string }[]

type TextScaleKey = `${TextScale}`

const TEXT_SCALE_OPTIONS: readonly { value: TextScaleKey; label: string }[] = TEXT_SCALES.map((scale) => ({
  value: `${scale}` as TextScaleKey,
  label: `${scale}%`,
}))

/** Шторка с нумерованными шагами («как включить уведомления»). */
function HowSheet({
  open,
  title,
  steps,
  onClose,
}: {
  open: boolean
  title: string
  steps: readonly string[]
  onClose: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{title}</h2>
        <Card className="bg-inset">
          <ol className="flex flex-col gap-1.5">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-1">
                <span className="flex size-3 shrink-0 items-center justify-center rounded-full bg-accent/15 text-caption font-bold text-accent">
                  {i + 1}
                </span>
                <span className="text-body">{step}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </Sheet>
  )
}


function SectionHeader({
  icon,
  iconTone,
  title,
  subtitle,
}: {
  icon: LucideIcon
  iconTone: string
  title: string
  subtitle?: string
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', iconTone].join(' ')}>
        <Icon icon={icon} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 text-title font-bold leading-snug">{title}</h2>
        {subtitle && <p className="line-clamp-2 text-caption leading-snug text-label-secondary">{subtitle}</p>}
      </div>
    </div>
  )
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="px-1 text-caption font-semibold uppercase tracking-wide text-label-secondary">
        {title}
      </span>
      <Card padding={1} className="flex flex-col bg-inset px-1.5 py-0.5">
        {children}
      </Card>
    </div>
  )
}

export interface ProfileSettingsSheetProps {
  open: boolean
  initialSection?: SettingsSectionId
  onClose: () => void
}

/**
 * Единая шторка настроек в стиле iOS 26 HIG / Stride:
 * двухуровневая навигация с кнопкой «Назад», редактор профиля и аватарки,
 * Аккаунт и облако, ИИ-Наставник, Напоминания и Telegram, Оформление и Данные.
 */
export function ProfileSettingsSheet({ open, initialSection = 'root', onClose }: ProfileSettingsSheetProps) {
  const m = useMotion()
  const profile = useProfileStore((s) => s.profile)
  const update = useProfileStore((s) => s.update)
  const theme = useDeviceStore((s) => s.theme)
  const setTheme = useDeviceStore((s) => s.setTheme)
  const textScale = useDeviceStore((s) => s.textScale)
  const setTextScale = useDeviceStore((s) => s.setTextScale)
  const session = useSyncStore((s) => s.session)
  const syncStatus = useSyncStore((s) => s.status)
  const deleteAccount = useSyncStore((s) => s.deleteAccount)
  const coachSettings = useCoachAiStore((s) => s.settings)
  const toast = useUiStore((s) => s.toast)

  const fileInput = useRef<HTMLInputElement>(null)
  const avatarInput = useRef<HTMLInputElement>(null)
  const [section, setSection] = useState<SettingsSectionId>(initialSection)
  const [notify, setNotify] = useState<NotificationStatus>(() => notificationStatus())
  const [pendingImport, setPendingImport] = useState<{ file: File; preview: BackupPreview } | null>(null)
  const [showHow, setShowHow] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [nameDraft, setNameDraft] = useState(profile.name)
  const [identityDraft, setIdentityDraft] = useState(profile.identity ?? '')
  const [savingAvatar, setSavingAvatar] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  const signedIn = session !== null
  const settings = profile.settings

  useEffect(() => {
    if (!open) return
    setSection(initialSection)
    setNameDraft(profile.name)
    setIdentityDraft(profile.identity ?? '')
  }, [open, initialSection, profile.name, profile.identity])

  // Вернулся из настроек браузера или iPhone — статус уведомлений мог измениться.
  useEffect(() => {
    const refresh = () => {
      if (isNativeRemindersPlatform()) void refreshNativeNotificationStatus().then(setNotify)
      else setNotify(notificationStatus())
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const onFilePicked = async (file: File | undefined) => {
    if (!file) return
    try {
      const preview = await inspectBackupFile(file)
      setPendingImport({ file, preview })
    } catch (e) {
      setPendingImport(null)
      toast(describeImportError(e))
    }
  }

  const onImport = async (file: File | undefined, mode: 'replace' | 'merge') => {
    if (!file) return
    try {
      await importData(file, mode)
      toast(ru.profile.imported)
    } catch (e) {
      toast(describeImportError(e))
    }
  }

  const onAvatarPicked = async (file: File | undefined) => {
    if (!file || savingAvatar) return
    setSavingAvatar(true)
    try {
      const dataUrl = await processAvatarFile(file)
      await update({ avatar: dataUrl })
      haptic(HAPTIC_SUCCESS)
      toast(ru.profile.avatar.saved)
    } catch (err) {
      const code = err instanceof AvatarError ? err.code : 'decode-failed'
      toast(ru.profile.avatar.errors[code])
    } finally {
      setSavingAvatar(false)
    }
  }

  const onRemoveAvatar = async () => {
    if (savingAvatar || !profile.avatar) return
    setSavingAvatar(true)
    try {
      await update({ avatar: null })
      haptic()
      toast(ru.profile.avatar.removed)
    } catch {
      toast(ru.common.saveError)
    } finally {
      setSavingAvatar(false)
    }
  }

  const onSaveProfile = async (event: FormEvent) => {
    event.preventDefault()
    if (savingProfile) return
    setSavingProfile(true)
    try {
      const cleanName = nameDraft.trim().slice(0, 60)
      const cleanIdentity = identityDraft.trim().slice(0, 140)
      await update({ name: cleanName, identity: cleanIdentity || null })
      haptic(HAPTIC_SUCCESS)
      toast(ru.profile.profileSaved)
    } catch {
      toast(ru.common.saveError)
    } finally {
      setSavingProfile(false)
    }
  }

  const coachToneKey = (coachSettings?.tone ?? 'direct') as 'soft' | 'direct' | 'hard'
  const coachSummary = coachSettings?.enabled
    ? ru.profile.settingsItems.coachOn(ru.coachAi.tones[coachToneKey]?.title ?? '')
    : ru.profile.settingsItems.coachOff
  const accountSummary = signedIn ? ru.sync.status[syncStatus] : ru.profile.settingsItems.accountOff
  const reminderSummary = settings.reminderTime ?? ru.profile.remindersOff
  const themeSummary = ru.profile.themes[theme]
  const displayName = profile.name.trim() || session?.email || ru.profile.localTitle
  const displaySub = profile.identity?.trim() || (signedIn ? session.email : ru.profile.profileCardHint)
  const profileDirty = nameDraft.trim() !== profile.name.trim() || identityDraft.trim() !== (profile.identity ?? '').trim()

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={section !== 'root' ? () => setSection('root') : undefined}
      label={ru.profile.settingsTitle}
    >
      <div className="flex flex-col gap-2 px-2 pb-3 pt-0.5">
        <AnimatePresence mode="wait" initial={false}>
          {section === 'root' && (
            <motion.div
              key="root"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <div>
                <h2 className="text-title font-bold">{ru.profile.settingsTitle}</h2>
                <p className="text-caption text-label-secondary">{ru.profile.settingsHint}</p>
              </div>

              <motion.button
                type="button"
                whileTap={m.press.whileTap}
                transition={m.spring}
                onClick={() => {
                  haptic()
                  setSection('profile')
                }}
                className="touch w-full text-left"
              >
                <Card padding={2} className="flex items-center gap-1.5 bg-inset">
                  <span className="relative shrink-0">
                    <UserAvatar src={profile.avatar} name={profile.name} email={session?.email} size="md" />
                    <span
                      className="absolute -bottom-0.5 -right-0.5 flex size-2.5 items-center justify-center rounded-full bg-accent text-on-accent ring-2 ring-background"
                      aria-hidden="true"
                    >
                      <Icon icon={Camera} size={11} />
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body font-semibold">{displayName}</span>
                    <span className="truncate text-caption text-label-secondary">{displaySub}</span>
                  </span>
                  <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary/70" />
                </Card>
              </motion.button>

              <SettingsGroup title={ru.profile.settingsGroups.account}>
                <ListRow
                  icon={Cloud}
                  iconTone={
                    syncStatus === 'error'
                      ? 'bg-warning/15 text-warning'
                      : signedIn
                        ? 'bg-accent/15 text-accent'
                        : 'bg-fill text-label-secondary'
                  }
                  title={ru.profile.settingsItems.account}
                  value={accountSummary}
                  onPress={() => setSection('account')}
                />
                <ListRow
                  icon={Sparkles}
                  iconTone="bg-ring-blue/15 text-ring-blue-label"
                  title={ru.profile.settingsItems.coach}
                  value={coachSummary}
                  onPress={() => setSection('coach')}
                  divider
                />
              </SettingsGroup>

              <SettingsGroup title={ru.profile.settingsGroups.experience}>
                <ListRow
                  icon={Bell}
                  iconTone="bg-warning/15 text-warning"
                  title={ru.profile.settingsItems.reminders}
                  value={reminderSummary}
                  onPress={() => setSection('reminders')}
                />
                <ListRow
                  icon={Palette}
                  iconTone="bg-ring-green/15 text-ring-green-label"
                  title={ru.profile.settingsItems.appearance}
                  value={themeSummary}
                  onPress={() => setSection('appearance')}
                  divider
                />
              </SettingsGroup>

              <SettingsGroup title={ru.profile.settingsGroups.storage}>
                <ListRow
                  icon={Database}
                  iconTone="bg-ring-red/15 text-ring-red-label"
                  title={ru.profile.settingsItems.data}
                  value={ru.profile.settingsItems.dataShort}
                  onPress={() => setSection('data')}
                />
                <PrivacyBlurRow divider />
                <BiometricLockRow divider />
              </SettingsGroup>
            </motion.div>
          )}

          {section === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Camera}
                iconTone="bg-accent/15 text-accent"
                title={ru.profile.profileCardTitle}
                subtitle={ru.profile.profileCardHint}
              />

              <Card padding={2} className="flex flex-col items-center gap-1.5 bg-inset">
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
                  className="relative rounded-full"
                >
                  <UserAvatar
                    src={profile.avatar}
                    name={nameDraft || profile.name}
                    email={session?.email}
                    size="lg"
                    className="ring-2 ring-accent/25"
                  />
                  <span className="absolute bottom-0 right-0 flex size-3.5 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm ring-2 ring-background">
                    <Icon icon={Camera} size={15} />
                  </span>
                </motion.button>

                <div className="flex w-full gap-1">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={savingAvatar}
                    onClick={() => avatarInput.current?.click()}
                  >
                    <Icon icon={Camera} size={18} />
                    {profile.avatar ? ru.profile.avatar.change : ru.profile.avatar.upload}
                  </Button>
                  {profile.avatar && (
                    <Button
                      variant="ghost"
                      className="text-danger"
                      disabled={savingAvatar}
                      onClick={() => void onRemoveAvatar()}
                      aria-label={ru.profile.avatar.remove}
                    >
                      <Icon icon={Trash2} size={18} />
                    </Button>
                  )}
                </div>
              </Card>

              <form onSubmit={(e) => void onSaveProfile(e)} className="flex flex-col gap-1.5">
                <Card padding={2} className="flex flex-col gap-1.5 bg-inset">
                  <label className="flex flex-col gap-0.5">
                    <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">
                      {ru.profile.nameLabel}
                    </span>
                    <input
                      type="text"
                      maxLength={60}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder={ru.profile.namePlaceholder}
                      className="field bg-card"
                    />
                  </label>

                  <label className="flex flex-col gap-0.5">
                    <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">
                      {ru.profile.identityLabel}
                    </span>
                    <input
                      type="text"
                      maxLength={140}
                      value={identityDraft}
                      onChange={(e) => setIdentityDraft(e.target.value)}
                      placeholder={ru.profile.identityPlaceholder}
                      className="field bg-card"
                    />
                  </label>
                </Card>

                <Button type="submit" disabled={!profileDirty || savingProfile}>
                  <Icon icon={Check} size={18} />
                  {ru.common.save}
                </Button>
              </form>
            </motion.div>
          )}

          {section === 'account' && (
            <motion.div
              key="account"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Cloud}
                iconTone="bg-accent/15 text-accent"
                title={ru.sync.title}
                subtitle={accountSummary}
              />
              <SyncPanel />
            </motion.div>
          )}

          {section === 'coach' && (
            <motion.div
              key="coach"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Sparkles}
                iconTone="bg-ring-blue/15 text-ring-blue-label"
                title={ru.coachAi.settings.title}
                subtitle={coachSummary}
              />
              <CoachSettings />
            </motion.div>
          )}

          {section === 'reminders' && (
            <motion.div
              key="reminders"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Bell}
                iconTone="bg-warning/15 text-warning"
                title={ru.profile.settingsItems.reminders}
                subtitle={reminderSummary}
              />
              <TelegramPanel active={open && section === 'reminders'} />
              <Card className="flex flex-col gap-1.5 bg-inset">
                <Toggle
                  checked={settings.reminderTime !== null}
                  onChange={(on) => {
                    if (on) void enableNotifications().then(setNotify).catch(() => toast(ru.common.saveError))
                    void update({ settings: { ...settings, reminderTime: on ? DEFAULT_TIME : null } }).catch(() => toast(ru.common.saveError))
                  }}
                  label={ru.profile.reminderTime}
                >
                  {ru.profile.reminderTime}
                </Toggle>
                {settings.reminderTime !== null && (
                  <input
                    type="time"
                    className="field bg-card"
                    value={settings.reminderTime}
                    onChange={(e) =>
                      void update({ settings: { ...settings, reminderTime: e.target.value || DEFAULT_TIME } }).catch(() =>
                        toast(ru.common.saveError),
                      )
                    }
                    aria-label={ru.profile.reminderTime}
                  />
                )}
                <p className="text-caption text-label-secondary">{ru.profile.reminderNote}</p>
                <p className="text-caption text-label-secondary">{isNativeRemindersPlatform() && notify === 'denied' ? ru.reminders.nativeDenied : ru.reminders.status[notify]}</p>
                {notify === 'default' && (
                  <Button onClick={() => void enableNotifications().then(setNotify).catch(() => toast(ru.common.saveError))}>
                    <Icon icon={Bell} size={20} />
                    {ru.reminders.enable}
                  </Button>
                )}
                {notify === 'granted' && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      void showNotification(ru.reminders.testTitle, ru.reminders.testBody, 'stride-test').catch(() =>
                        toast(ru.common.saveError),
                      )
                      void sendTestPushNotification().catch(() => undefined)
                    }}
                  >
                    {ru.reminders.test}
                  </Button>
                )}
                {notify === 'denied' && (
                  <div className="flex flex-col gap-1">
                    {isNativeRemindersPlatform() && (
                      <Button
                        onClick={() => {
                          void openNativeAppSettings().then((ok) => { if (!ok) setShowHow(true) })
                        }}
                      >
                        {ru.reminders.openIosSettings}
                      </Button>
                    )}
                    <Button variant="secondary" onClick={() => setShowHow(true)}>
                      {ru.reminders.howEnable}
                    </Button>
                  </div>
                )}
                <p className="text-caption text-label-secondary">{isNativeRemindersPlatform() ? ru.reminders.nativeLimits : ru.reminders.limits}</p>
              </Card>
            </motion.div>
          )}

          {section === 'appearance' && (
            <motion.div
              key="appearance"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Palette}
                iconTone="bg-ring-green/15 text-ring-green-label"
                title={ru.profile.settingsItems.appearance}
                subtitle={ru.profile.settingsItems.appearanceHint}
              />
              <Card padding={2} className="flex flex-col gap-1.5 bg-inset">
                <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">
                  {ru.profile.theme}
                </span>
                <Segmented<ThemeSetting>
                  label={ru.profile.theme}
                  value={theme}
                  onChange={setTheme}
                  options={THEME_OPTIONS}
                />
              </Card>
              <Card padding={2} className="flex flex-col gap-1.5 bg-inset">
                <span className="px-0.5 text-caption font-semibold uppercase text-label-secondary">
                  {ru.profile.textScale}
                </span>
                <Segmented<TextScaleKey>
                  label={ru.profile.textScale}
                  value={`${textScale}` as TextScaleKey}
                  onChange={(value) => setTextScale(Number(value) as TextScale)}
                  options={TEXT_SCALE_OPTIONS}
                />
                <p className="text-caption text-label-secondary">{ru.profile.textScaleHint}</p>
              </Card>
            </motion.div>
          )}

          {section === 'data' && (
            <motion.div
              key="data"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={m.spring}
              className="flex flex-col gap-2"
            >
              <SectionHeader
                icon={Database}
                iconTone="bg-ring-red/15 text-ring-red-label"
                title={ru.profile.settingsItems.data}
                subtitle={ru.profile.settingsItems.dataShort}
              />
              <Card padding={2} className="flex flex-col gap-1.5 bg-inset">
                <p className="text-caption text-label-secondary">{ru.profile.dataHint}</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void exportData().then((saved) => { if (saved) toast(ru.profile.exported) }).catch(() => toast(ru.common.saveError))
                  }}
                >
                  <Icon icon={Download} size={20} />
                  {ru.profile.export}
                </Button>
                <Button variant="secondary" onClick={() => fileInput.current?.click()}>
                  <Icon icon={Upload} size={20} />
                  {ru.profile.import}
                </Button>
                {signedIn && (
                  <div className="pt-1 row-separator">
                    <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
                      {ru.sync.deleteAccount}
                    </Button>
                  </div>
                )}
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <input
        ref={avatarInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void onAvatarPicked(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          void onFilePicked(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <HowSheet
        open={showHow}
        title={ru.reminders.howTitle}
        steps={isNativeRemindersPlatform() ? ru.reminders.nativeHowSteps : ru.reminders.howSteps}
        onClose={() => {
          setShowHow(false)
          setNotify(notificationStatus())
        }}
      />
      <ConfirmSheet
        open={pendingImport !== null}
        title={ru.profile.importTitle}
        message={signedIn ? ru.profile.importConfirmSynced : ru.profile.importConfirm}
        altLabel={ru.profile.importMerge}
        onAlt={() => void onImport(pendingImport?.file, 'merge')}
        confirmLabel={signedIn ? ru.profile.importReplaceAll : ru.profile.importAction}
        danger
        onClose={() => setPendingImport(null)}
        onConfirm={() => void onImport(pendingImport?.file, 'replace')}
      >
        {pendingImport && (
          <Card padding={2} className="flex flex-col gap-0.5 bg-inset">
            <p className="text-caption font-semibold text-label">
              {ru.profile.importPreviewTitle(
                pendingImport.preview.exportedDate
                  ? formatDate(pendingImport.preview.exportedDate, new Date().getFullYear())
                  : null,
              )}
            </p>
            <p className="text-caption tabular-nums text-label-secondary">
              {ru.profile.importPreviewCounts(
                pendingImport.preview.habits,
                pendingImport.preview.tasks,
                pendingImport.preview.goals,
                pendingImport.preview.skills,
                pendingImport.preview.reflections,
              )}
            </p>
            <p className="text-caption text-label-secondary">
              {pendingImport.preview.hasPrivateData
                ? ru.profile.importPreviewPrivate
                : ru.profile.importPreviewNoPrivate}
            </p>
            {!pendingImport.preview.hasPlanTables && (
              <p className="text-caption text-label-secondary">{ru.profile.importPreviewLegacyPlan}</p>
            )}
          </Card>
        )}
      </ConfirmSheet>
      <ConfirmSheet
        open={confirmDelete}
        title={ru.sync.deleteTitle}
        message={ru.sync.deleteHint}
        confirmLabel={ru.sync.deleteAction}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void deleteAccount().then(() => toast(ru.sync.deleted)).catch(() => toast(ru.sync.errors.server))}
      />
    </Sheet>
  )
}
