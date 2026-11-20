import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronRight, Database, Download, LifeBuoy, Upload } from 'lucide-react'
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

/** Шторка с нумерованными шагами («как включить/установить»). */
function HowSheet({ open, title, steps, note, onClose }: { open: boolean; title: string; steps: readonly string[]; note?: string; onClose: () => void }) {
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
        {note && <p className="text-caption text-label-secondary">{note}</p>}
      </div>
    </Sheet>
  )
}

export function ProfileScreen() {
  const navigate = useNavigate()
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
  const [showInstall, setShowInstall] = useState(false)
  const [dataOpen, setDataOpen] = useState(false)

  // Вернулся из настроек браузера — статус уведомлений мог измениться.
  useEffect(() => {
    const refresh = () => setNotify(notificationStatus())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const nameRef = useRef(name)
  const identityRef = useRef(identity)
  nameRef.current = name
  identityRef.current = identity

  const saveIdentity = () => {
    const p = useProfileStore.getState().profile
    const nextName = nameRef.current.trim()
    const nextIdentity = identityRef.current.trim() || null
    if (nextName !== p.name || nextIdentity !== (p.identity ?? '')) {
      void useProfileStore.getState().update({ name: nextName, identity: nextIdentity })
    }
  }

  // Сохранение при уходе со вкладки: смена вкладки не всегда даёт blur полю.
  useEffect(() => () => saveIdentity(), [])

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
          onKeyDown={(e) => {
            if (e.key === 'Enter') saveIdentity()
          }}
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
      <HowSheet
        open={showHow}
        title={ru.reminders.howTitle}
        steps={ru.reminders.howSteps}
        onClose={() => {
          setShowHow(false)
          setNotify(notificationStatus())
        }}
      />

      <SectionTitle>{ru.profile.data}</SectionTitle>
      <button type="button" onClick={() => setDataOpen(true)} className="touch text-left">
        <Card padding={1} className="flex items-center gap-1">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary">
            <Icon icon={Database} size={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body font-semibold">{ru.profile.data}</span>
            <span className="truncate text-caption text-label-secondary">{ru.profile.dataHint}</span>
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
        </Card>
      </button>
      <Sheet open={dataOpen} onClose={() => setDataOpen(false)} label={ru.profile.data}>
        <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.profile.data}</h2>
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
          {signedIn && (
            <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
              {ru.sync.deleteAccount}
            </Button>
          )}
        </div>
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
      <SectionTitle>{ru.profile.more}</SectionTitle>
      <button type="button" onClick={() => navigate('/plan/recovery')} className="touch text-left">
        <Card padding={2} className="flex items-center gap-2">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={LifeBuoy} size={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body font-semibold">{ru.plan.recovery.title}</span>
            <span className="truncate text-caption text-label-secondary">{ru.profile.recoveryHint}</span>
          </span>
          <Icon icon={ChevronRight} size={18} className="shrink-0 text-label-secondary" />
        </Card>
      </button>
      <SectionTitle>{ru.profile.about}</SectionTitle>
      <Card className="flex flex-col gap-1">
        <p className="text-caption text-label-secondary">{ru.profile.aboutFree}</p>
        <p className="text-caption text-label-secondary">{ru.profile.version(__APP_VERSION__)}</p>
        <Button variant="secondary" className="bg-background" onClick={() => setShowInstall(true)}>
          {ru.profile.aboutInstall}
        </Button>
      </Card>
      <HowSheet open={showInstall} title={ru.install.iosTitle} steps={ru.install.iosSteps} note={ru.install.iosNote} onClose={() => setShowInstall(false)} />
    </Screen>
  )
}
