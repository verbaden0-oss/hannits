import { useEffect, useId, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon, Segmented, Toggle } from '../../design/components'
import { useCoachAiStore } from '../../state/coachAi'
import { useSyncStore } from '../../state/sync'
import { CoachConsentSheet } from './CoachConsentSheet'

type CoachToneOption = 'soft' | 'direct' | 'hard'

export function CoachSettings() {
  const session = useSyncStore((s) => s.session)
  const token = session?.token ?? null
  const settings = useCoachAiStore((s) => s.settings)
  const loadSettings = useCoachAiStore((s) => s.loadSettings)
  const updateSettings = useCoachAiStore((s) => s.updateSettings)
  const disableCoach = useCoachAiStore((s) => s.disableCoach)

  const setNotesConsent = useCoachAiStore((s) => s.setNotesConsent)
  const setPersonaMap = useCoachAiStore((s) => s.setPersonaMap)
  const busy = useCoachAiStore((s) => s.consentBusy)

  const [consentOpen, setConsentOpen] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const notesHintId = useId()
  const personaHintId = useId()

  // Согласия живут на сервере: при открытии показываем то, что подтвердил он.
  useEffect(() => {
    if (token) void loadSettings(token)
  }, [token, loadSettings])

  const notesOn = Boolean(settings?.notesAvailable && settings.notesConsentAt)
  const enabled = Boolean(settings?.enabled)
  const tone = (settings?.tone ?? 'direct') as CoachToneOption
  const push = Boolean(settings?.push)

  const hasSession = Boolean(token)

  const handleToggle = (checked: boolean) => {
    setSaveFailed(false)
    if (checked) {
      if (!hasSession) return
      setConsentOpen(true)
    } else {
      void disableCoach(token).then((saved) => setSaveFailed(!saved))
    }
  }

  const handleNotesToggle = (allowed: boolean) => {
    setSaveFailed(false)
    void setNotesConsent(token, allowed).then((saved) => setSaveFailed(!saved))
  }

  const handlePersonaToggle = (enabledMap: boolean) => {
    setSaveFailed(false)
    void setPersonaMap(token, enabledMap).then((saved) => setSaveFailed(!saved))
  }

  const handleConsentAccept = () => {
    setConsentOpen(false)
    void updateSettings({ enabled: true, consent_at: new Date().toISOString() }, token)
  }

  const handleToneChange = (nextTone: CoachToneOption) => {
    void updateSettings({ tone: nextTone }, token)
  }

  const handlePushToggle = (nextPush: boolean) => {
    void updateSettings({ push: nextPush }, token)
  }

  const toneHint = ru.coachAi.tones[tone]?.hint ?? ''

  return (
    <div className="flex flex-col gap-1">
      {!hasSession ? (
        <Card className="flex items-start gap-1.5 border border-warning/30 bg-background">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Icon icon={AlertCircle} size={20} />
          </span>
          <div className="flex flex-col">
            <span className="text-body font-semibold">{ru.coachAi.settings.needsAccount}</span>
            <span className="text-caption text-label-secondary">{ru.coachAi.settings.enableHint}</span>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-2 bg-background">
          <Toggle
            checked={enabled}
            disabled={busy}
            onChange={handleToggle}
            label={ru.coachAi.settings.enable}
          >
            <span className="flex flex-col text-left">
              <span className="text-body font-semibold">{ru.coachAi.settings.enable}</span>
              <span className="text-caption text-label-secondary">{ru.coachAi.settings.enableHint}</span>
            </span>
          </Toggle>

          {settings?.notesAvailable && (
            <div className="row-separator pt-1">
              {/* Отозвать доступ можно всегда, даже когда Наставник выключен. */}
              <Toggle
                label={ru.coachAi.settings.notes}
                describedBy={notesHintId}
                checked={notesOn}
                disabled={busy || (!enabled && !notesOn)}
                onChange={handleNotesToggle}
              >
                <span className="block text-left font-semibold">{ru.coachAi.settings.notes}</span>
              </Toggle>
              <p id={notesHintId} className="text-caption text-label-secondary">
                {ru.coachAi.settings.notesHint}
                {!enabled && !notesOn && ` ${ru.coachAi.settings.notesOffHint}`}
              </p>
              {notesOn && (
                <div className="pt-1">
                  <Toggle
                    label={ru.coachAi.settings.personaMap}
                    describedBy={personaHintId}
                    checked={Boolean(settings.personaMap)}
                    disabled={busy}
                    onChange={handlePersonaToggle}
                  >
                    <span className="block text-left font-semibold">{ru.coachAi.settings.personaMap}</span>
                  </Toggle>
                  <p id={personaHintId} className="text-caption text-label-secondary">{ru.coachAi.settings.personaMapHint}</p>
                </div>
              )}
            </div>
          )}

          {enabled && (
            <details className="text-caption text-label-secondary">
              <summary className="touch cursor-pointer content-center font-semibold text-accent">{ru.coachAi.consent.factsTitle}</summary>
              <p>{ru.coachAi.consent.facts(notesOn)}</p>
            </details>
          )}

          {saveFailed && <p role="alert" className="text-caption text-warning">{ru.coachAi.settings.saveFailed}</p>}

          {enabled && (
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-1.5 pt-1 row-separator">
              <span className="text-caption font-semibold uppercase text-label-secondary">
                {ru.coachAi.settings.toneTitle}
              </span>
              <Segmented<CoachToneOption>
                label={ru.coachAi.settings.toneTitle}
                value={tone}
                onChange={handleToneChange}
                options={[
                  { value: 'soft', label: ru.coachAi.tones.soft.title },
                  { value: 'direct', label: ru.coachAi.tones.direct.title },
                  { value: 'hard', label: ru.coachAi.tones.hard.title },
                ]}
              />
              <p className="text-caption text-label-secondary">{toneHint}</p>

              <div className="pt-1">
                <Toggle
                  checked={push}
                  onChange={handlePushToggle}
                  label={ru.coachAi.settings.push}
                >
                  <span className="flex flex-col text-left">
                    <span className="text-body font-semibold">{ru.coachAi.settings.push}</span>
                    <span className="text-caption text-label-secondary">{ru.coachAi.settings.pushHint}</span>
                  </span>
                </Toggle>
              </div>
            </fieldset>
          )}
        </Card>
      )}

      <CoachConsentSheet
        open={consentOpen}
        notesOn={notesOn}
        onClose={() => setConsentOpen(false)}
        onAccept={handleConsentAccept}
      />
    </div>
  )
}
