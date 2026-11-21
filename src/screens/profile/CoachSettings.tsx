import { useState } from 'react'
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
  const updateSettings = useCoachAiStore((s) => s.updateSettings)
  const disableCoach = useCoachAiStore((s) => s.disableCoach)

  const [consentOpen, setConsentOpen] = useState(false)

  const enabled = Boolean(settings?.enabled)
  const tone = (settings?.tone ?? 'direct') as CoachToneOption
  const push = Boolean(settings?.push)

  const hasSession = Boolean(token)

  const handleToggle = (checked: boolean) => {
    if (checked) {
      if (!hasSession) return
      setConsentOpen(true)
    } else {
      void disableCoach(token)
    }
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
            onChange={handleToggle}
            label={ru.coachAi.settings.enable}
          >
            <span className="flex flex-col text-left">
              <span className="text-body font-semibold">{ru.coachAi.settings.enable}</span>
              <span className="text-caption text-label-secondary">{ru.coachAi.settings.enableHint}</span>
            </span>
          </Toggle>

          {enabled && (
            <div className="flex flex-col gap-1.5 pt-1 row-separator">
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
            </div>
          )}
        </Card>
      )}

      <CoachConsentSheet
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        onAccept={handleConsentAccept}
      />
    </div>
  )
}
