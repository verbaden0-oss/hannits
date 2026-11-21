import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, ChevronDown, Download, Upload } from 'lucide-react'
import type { ThemeSetting } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, Segmented, Sheet, Toggle } from '../../design/components'
import { describeImportError, exportData, importData } from '../../state/backup'
import { useDeviceStore } from '../../state/device'
import { useProfileStore } from '../../state/profile'
import { enableNotifications, notificationStatus, sendTestPushNotification, showNotification, type NotificationStatus } from '../../state/reminders'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { SyncPanel } from './SyncCard'
import { TelegramPanel } from './TelegramPanel'
import { CoachSettings } from './CoachSettings'

const DEFAULT_TIME = '08:00'

/** Шторка с нумерованными шагами («как включить уведомления»). */
function HowSheet({ open, title, steps, onClose }: { open: boolean; title: string; steps: readonly string[]; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div className="flex flex-col gap-1 px-2 pb-3 pt-1">
        <h2 className="text-title font-bold">{title}</h2>
        <ol className="flex flex-col gap-1">
          {steps.map((step, i) => (
            <li key={step} className="flex items-start gap-1">
              <span className="text-body font-semibold text-accent">{i + 1}.</span>
              <span className="text-body">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  )
}

export interface ProfileSettingsSheetProps {
  open: boolean
  onClose: () => void
}

function SettingsSection({
  title,
  children,
  initialOpen = false,
}: {
  title: string
  children: ReactNode
  initialOpen?: boolean
}) {
  const [expanded, setExpanded] = useState(initialOpen)

  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-caption font-semibold uppercase text-label-secondary">
        <button
          type="button"
          className="touch flex w-full items-center justify-between gap-1 px-1 text-left"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <span>{title}</span>
          <Icon icon={ChevronDown} size={18} className={['transition-transform', expanded ? 'rotate-180' : ''].join(' ')} />
        </button>
      </h3>
      <div className={expanded ? 'flex flex-col gap-2' : 'hidden'}>{children}</div>
    </section>
  )
}

/**
 * Единая шторка настроек профиля:
 * Аккаунт и синхронизация, Тема, Напоминания и Данные (экспорт/импорт/удаление аккаунта).
 */
export function ProfileSettingsSheet({ open, onClose }: ProfileSettingsSheetProps) {
  const profile = useProfileStore((s) => s.profile)
  const update = useProfileStore((s) => s.update)
  const theme = useDeviceStore((s) => s.theme)
  const setTheme = useDeviceStore((s) => s.setTheme)
  const signedIn = useSyncStore((s) => s.session !== null)
  const deleteAccount = useSyncStore((s) => s.deleteAccount)
  const toast = useUiStore((s) => s.toast)

  const fileInput = useRef<HTMLInputElement>(null)
  const [notify, setNotify] = useState<NotificationStatus>(() => notificationStatus())
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [showHow, setShowHow] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const settings = profile.settings

  // Вернулся из настроек браузера — статус уведомлений мог измениться.
  useEffect(() => {
    const refresh = () => setNotify(notificationStatus())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const onImport = async (file: File | undefined, mode: 'replace' | 'merge') => {
    if (!file) return
    try {
      await importData(file, mode)
      toast(ru.profile.imported)
    } catch (e) {
      toast(describeImportError(e))
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label={ru.profile.settingsTitle}>
      <div className="flex flex-col gap-2 px-2 pb-3 pt-1">
        <div>
          <h2 className="text-title font-bold">{ru.profile.settingsTitle}</h2>
          <p className="text-caption text-label-secondary">{ru.profile.settingsHint}</p>
        </div>

        <SettingsSection title={ru.sync.title} initialOpen>
          <SyncPanel />
        </SettingsSection>

        <SettingsSection title={ru.profile.reminders}>
          <TelegramPanel active={open} />
          <section className="flex flex-col gap-1">
            <h3 className="px-1 text-caption font-semibold uppercase text-label-secondary">{ru.profile.reminders}</h3>
            <Card className="flex flex-col gap-1 bg-background">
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
                  onChange={(e) => void update({ settings: { ...settings, reminderTime: e.target.value || DEFAULT_TIME } }).catch(() => toast(ru.common.saveError))}
                  aria-label={ru.profile.reminderTime}
                />
              )}
              <p className="text-caption text-label-secondary">{ru.profile.reminderNote}</p>
              <p className="text-caption text-label-secondary">{ru.reminders.status[notify]}</p>
              {notify === 'default' && (
                <Button onClick={() => void enableNotifications().then(setNotify).catch(() => toast(ru.common.saveError))}>
                  <Icon icon={Bell} size={20} />
                  {ru.reminders.enable}
                </Button>
              )}
              {notify === 'granted' && (
                <Button
                  variant="secondary"
                  className="bg-card"
                  onClick={() => {
                    void showNotification(ru.reminders.testTitle, ru.reminders.testBody, 'stride-test').catch(() => toast(ru.common.saveError))
                    void sendTestPushNotification().catch(() => undefined)
                  }}
                >
                  {ru.reminders.test}
                </Button>
              )}
              {notify === 'denied' && (
                <Button variant="secondary" className="bg-card" onClick={() => setShowHow(true)}>
                  {ru.reminders.howEnable}
                </Button>
              )}
              <p className="text-caption text-label-secondary">{ru.reminders.limits}</p>
            </Card>
          </section>
        </SettingsSection>

        <SettingsSection title={ru.coachAi.settings.title}>
          <CoachSettings />
        </SettingsSection>

        <SettingsSection title={ru.profile.theme}>
          <Segmented<ThemeSetting>
            label={ru.profile.theme}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: ru.profile.themes.system },
              { value: 'light', label: ru.profile.themes.light },
              { value: 'dark', label: ru.profile.themes.dark },
            ]}
          />
        </SettingsSection>

        <SettingsSection title={ru.profile.data}>
          <Card className="flex flex-col gap-1 bg-background">
            <p className="text-caption text-label-secondary">{ru.profile.dataHint}</p>
            <Button
              variant="secondary"
              className="bg-card"
              onClick={() => {
                void exportData().then(() => toast(ru.profile.exported)).catch(() => toast(ru.common.saveError))
              }}
            >
              <Icon icon={Download} size={20} />
              {ru.profile.export}
            </Button>
            <Button variant="secondary" className="bg-card" onClick={() => fileInput.current?.click()}>
              <Icon icon={Upload} size={20} />
              {ru.profile.import}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                setPendingFile(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />
            {signedIn && (
              <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
                {ru.sync.deleteAccount}
              </Button>
            )}
          </Card>
        </SettingsSection>
      </div>

      <HowSheet
        open={showHow}
        title={ru.reminders.howTitle}
        steps={ru.reminders.howSteps}
        onClose={() => {
          setShowHow(false)
          setNotify(notificationStatus())
        }}
      />
      <ConfirmSheet
        open={pendingFile !== null}
        title={ru.profile.importTitle}
        message={signedIn ? ru.profile.importConfirmSynced : ru.profile.importConfirm}
        altLabel={ru.profile.importMerge}
        onAlt={() => void onImport(pendingFile ?? undefined, 'merge')}
        confirmLabel={signedIn ? ru.profile.importReplaceAll : ru.profile.importAction}
        danger
        onClose={() => setPendingFile(null)}
        onConfirm={() => void onImport(pendingFile ?? undefined, 'replace')}
      />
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
