import type { MotivationFollowUp } from '../../db/types'
import { ru } from '../../content/ru'
import type { MotivationProgress } from '../../engine/motivationInterview'
import { Button, Card } from '../../design/components'

const copy = ru.motivation

function Trend({ label, delta }: { label: string; delta: number | null }) {
  if (delta === null) return null
  const description = delta > 0
    ? copy.progress.rise(delta)
    : delta < 0
      ? copy.progress.fall(Math.abs(delta))
      : copy.progress.steady
  return <p className="text-caption text-label-secondary">{label}: {description}</p>
}

export function MotivationInterviewIntro({
  progress,
  followUpSaving,
  followUpMessage,
  onRecordFollowUp,
}: {
  progress: MotivationProgress
  followUpSaving: boolean
  followUpMessage: string
  onRecordFollowUp: (id: string, outcome: MotivationFollowUp) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Card padding={1} className="flex flex-col gap-1">
        <h2 className="text-headline font-semibold">{copy.intro.title}</h2>
        <p className="text-body text-label-secondary">{copy.intro.description}</p>
        <p className="text-caption text-label-secondary">{copy.intro.privacy}</p>
        <p className="text-caption text-label-secondary">{copy.intro.note}</p>
      </Card>
      <Card padding={1} className="flex flex-col gap-0.5">
        <h2 className="text-subhead font-semibold">{copy.progress.title}</h2>
        {progress.latest ? (
          <>
            <p className="text-caption text-label-secondary">
              {copy.progress.sessions(progress.sessionCount)} · {copy.progress.importance(progress.latest.importance)}
            </p>
            <p className="text-caption text-label-secondary">
              {copy.progress.confidence(progress.latest.confidence)}
            </p>
            <Trend label={copy.progress.importanceLabel} delta={progress.importanceDelta} />
            <Trend label={copy.progress.confidenceLabel} delta={progress.confidenceDelta} />
            <p className="text-caption text-label-secondary">
              {copy.progress.tried(progress.completedSteps + progress.partialSteps)}
            </p>
          </>
        ) : <p className="text-caption text-label-secondary">{copy.progress.empty}</p>}
      </Card>
      {progress.pendingFollowUp && (
        <Card padding={1} className="flex flex-col gap-1">
          <h2 className="text-subhead font-semibold">{copy.followUp.title}</h2>
          <p className="text-caption text-label-secondary">{copy.followUp.hint}</p>
          <p className="text-body">
            {progress.pendingFollowUp.nextStep === 'task'
              ? progress.pendingFollowUp.nextStepText
              : copy.nextSteps.find((step) => step.key === progress.pendingFollowUp?.nextStep)?.title}
          </p>
          <div className="flex flex-wrap gap-0.5">
            {([
              ['done', copy.followUp.done],
              ['partial', copy.followUp.partial],
              ['notNow', copy.followUp.notNow],
            ] as const).map(([outcome, label]) => (
              <Button
                key={outcome}
                variant="secondary"
                className="flex-1"
                disabled={followUpSaving}
                onClick={() => onRecordFollowUp(progress.pendingFollowUp!.id, outcome)}
              >
                {label}
              </Button>
            ))}
          </div>
        </Card>
      )}
      {followUpMessage && (
        <p role="status" className="text-caption text-label-secondary">{followUpMessage}</p>
      )}
    </div>
  )
}
