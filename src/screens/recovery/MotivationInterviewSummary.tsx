import { Check, MessageCircle } from 'lucide-react'
import type { MotivationInterviewSession } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, Icon } from '../../design/components'
import type { MotivationDraft } from './MotivationInterviewQuestion'

const copy = ru.motivation

export function MotivationInterviewSummary({
  session,
  draft,
  canDiscussWithCoach,
  onDiscussWithCoach,
}: {
  session: MotivationInterviewSession | null
  draft: MotivationDraft
  canDiscussWithCoach: boolean
  onDiscussWithCoach: (prompt: string) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {session ? (
        <>
          <Card padding={1} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-0.5 text-accent">
              <Icon icon={Check} size={18} />
              <h2 className="text-subhead font-semibold">{copy.review.saved}</h2>
            </div>
            <p className="text-body">{copy.review.summary(session)}</p>
            <p className="text-caption text-label-secondary">
              {session.nextStep === 'task'
                ? session.nextStepText
                : copy.nextSteps.find((step) => step.key === session.nextStep)?.title ?? copy.review.noStep}
            </p>
          </Card>
          {session.nextStep === 'none' && (
            <p className="text-caption text-label-secondary">{copy.review.noStep}</p>
          )}
          {canDiscussWithCoach ? (
            <Card padding={1} className="flex flex-col gap-1">
              <h2 className="text-subhead font-semibold">{copy.review.disclosureTitle}</h2>
              <p className="text-caption text-label-secondary">{copy.review.disclosure}</p>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => onDiscussWithCoach(copy.mentorPrompt(session))}
              >
                <Icon icon={MessageCircle} size={18} />
                {copy.review.discuss}
              </Button>
            </Card>
          ) : (
            <p className="text-caption text-label-secondary">{copy.review.noAi}</p>
          )}
        </>
      ) : (
        <>
          <Card padding={1} className="flex flex-col gap-0.5">
            <h2 className="text-headline font-semibold">{copy.review.title}</h2>
            <p className="text-caption text-label-secondary">
              {copy.steps.focus.title}: {draft.focus || '—'}
            </p>
            <p className="text-caption text-label-secondary">
              {copy.steps.gives.title}: {draft.whatItGives || '—'}
            </p>
            <p className="text-caption text-label-secondary">
              {copy.steps.costs.title}: {draft.whatItCosts || '—'}
            </p>
            <p className="text-caption text-label-secondary">
              {copy.progress.importance(draft.importance)} · {copy.progress.confidence(draft.confidence)}
            </p>
            <p className="text-caption text-label-secondary">
              {draft.nextStep === 'task'
                ? draft.nextStepText
                : copy.nextSteps.find((step) => step.key === draft.nextStep)?.title ?? copy.review.noStep}
            </p>
          </Card>
          {draft.nextStep === 'none' && (
            <p className="text-caption text-label-secondary">{copy.review.noStep}</p>
          )}
        </>
      )}
    </div>
  )
}
