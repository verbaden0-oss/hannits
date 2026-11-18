import { useEffect, useRef, useState } from 'react'
import { Bell, Download, Upload } from 'lucide-react'
import { enableNotifications, notificationStatus, showNotification, type NotificationStatus } from '../../state/reminders'
import type { ThemeSetting } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, Screen, SectionTitle, Segmented, Sheet, Toggle } from '../../design/components'
import { useProfileStore } from '../../state/profile'
import { useDeviceStore } from '../../state/device'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { describeImportError, exportData, importData } from '../../state/backup'
import { SyncCard } from './SyncCard'

const DEFAULT_TIME = '08:00'

export function ProfileScreen() {
  const profile = useProfileStore((s) => s.profile)
  const update = useProfileStore((s) => s.update)
  const toast = useUiStore((s) => s.toast)
  const [name, setName] = useState(profile.name)
  const [identity, setIdentity] = useState(profile.identity ?? '')
  const fileInput = useRef<HTMLInputElement>(null)
  const [notify, setNotify] = useState<NotificationStatus>(() => notificationStatus())

  const settings = profile.settings
  const theme = useDeviceStore((s) => s.theme)
  const setTheme = useDeviceStore((s) => s.setTheme)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [showHow, setShowHow] = useState(false)

  // Вернулся из настроек браузера — статус уведомлений мог измениться.
  useEffect(() => {
    const refresh = () => setNotify(notificationStatus())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const saveIdentity = () => {
    if (name !== profile.name || identity !== (profile.identity ?? '')) {
      void update({ name: name.trim(), identity: identity.trim() || null })
    }
  }

  const signedIn = useSyncStore((s) => s.session !== null)
  const deleteAccount = useSyncStore((s) => s.deleteAccount)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const onImport = async (file: File | undefined, mode: 'replace' | 'merge') => {
    if (!file) return
    try {
      await importData(file, mode)
      const p = useProfileStore.getState().profile
      setName(p.name)
      setIdentity(p.identity ?? '')
      toast(ru.profile.imported)
    } catch (e) {
      toast(describeImportError(e))
    }
  }

  return (
    <Screen title={ru.screens.profile} tabbed>
      <SectionTitle>{ru.sync.title}</SectionTitle>
      <SyncCard />

      <SectionTitle>{ru.profile.identity}</SectionTitle>
      <Card className="flex flex-col gap-1">
        <input
          className="field bg-background"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveIdentity}
          placeholder={ru.profile.namePlaceholder}
          aria-label={ru.profile.namePlaceholder}
          autoComplete="given-name"
        />
        <textarea
          aria-label={ru.profile.identity}
          rows={2}
          className="field resize-none bg-background"
          value={identity}
          onChange={(e) => setIdentity(e.target.value)}
          onBlur={saveIdentity}
          placeholder={ru.profile.identityPlaceholder}
        />
      </Card>

      <SectionTitle>{ru.profile.theme}</SectionTitle>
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

      <SectionTitle>{ru.profile.reminders}</SectionTitle>
      <Card className="flex flex-col gap-1">
        <Toggle
          checked={settings.reminderTime !== null}
          onChange={(on) => {
            if (on) void enableNotifications().then(setNotify)
            void update({ settings: { ...settings, reminderTime: on ? DEFAULT_TIME : null } })
          }}
          label={ru.profile.reminderTime}
        >
          {ru.profile.reminderTime}
        </Toggle>
        {settings.reminderTime !== null && (
          <input
            type="time"
            className="field bg-background"
            value={settings.reminderTime}
            onChange={(e) => void update({ settings: { ...settings, reminderTime: e.target.value || DEFAULT_TIME } })}
            aria-label={ru.profile.reminderTime}
          />
        )}
        <p className="text-caption text-label-secondary">{ru.profile.reminderNote}</p>
        <p className="text-caption text-label-secondary">{ru.reminders.status[notify]}</p>
        {notify === 'default' && (
          <Button onClick={() => void enableNotifications().then(setNotify)}>
            <Icon icon={Bell} size={20} />
            {ru.reminders.enable}
          </Button>
        )}
        {notify === 'granted' && (
          <Button
            variant="secondary"
            className="bg-background"
            onClick={() => void showNotification(ru.reminders.testTitle, ru.reminders.testBody, 'stride-test')}
          >
            {ru.reminders.test}
          </Button>
        )}
        {notify === 'denied' && (
          <Button variant="secondary" className="bg-background" onClick={() => setShowHow(true)}>
            {ru.reminders.howEnable}
          </Button>
        )}
        <p className="text-caption text-label-secondary">{ru.reminders.limits}</p>
      </Card>
      <Sheet
        open={showHow}
        onClose={() => {
          setShowHow(false)
          setNotify(notificationStatus())
        }}
        label={ru.reminders.howTitle}
      >
        <div className="flex flex-col gap-1 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.reminders.howTitle}</h2>
          <ol className="flex flex-col gap-1">
            {ru.reminders.howSteps.map((step, i) => (
              <li key={step} className="flex items-start gap-1">
                <span className="text-body font-semibold text-accent">{i + 1}.</span>
                <span className="text-body">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </Sheet>

      <SectionTitle>{ru.profile.data}</SectionTitle>
      <Card className="flex flex-col gap-1">
        <p className="text-caption text-label-secondary">{ru.profile.dataHint}</p>
        <Button
          variant="secondary"
          className="bg-background"
          onClick={() => {
            void exportData().then(() => toast(ru.profile.exported))
          }}
        >
          <Icon icon={Download} size={20} />
          {ru.profile.export}
        </Button>
        <Button variant="secondary" className="bg-background" onClick={() => fileInput.current?.click()}>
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
      </Card>
      {signedIn && (
        <>
          <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmDelete(true)}>
            {ru.sync.deleteAccount}
          </Button>
          <ConfirmSheet
            open={confirmDelete}
            title={ru.sync.deleteTitle}
            message={ru.sync.deleteHint}
            confirmLabel={ru.sync.deleteAction}
            danger
            onClose={() => setConfirmDelete(false)}
            onConfirm={() => void deleteAccount().then(() => toast(ru.sync.deleted)).catch(() => toast(ru.sync.errors.server))}
          />
        </>
      )}
      <p className="text-center text-caption text-label-secondary">{ru.profile.version(__APP_VERSION__)}</p>
    </Screen>
  )
}
