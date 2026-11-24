import { useEffect, useState } from 'react'
import { ArrowRight, HeartHandshake } from 'lucide-react'
import type {
  MotivationFollowUp,
  MotivationInterviewSession,
} from '../../db/types'
import { ru } from '../../content/ru'
import type { MotivationProgress } from '../../engine/motivationInterview'
import { Button, Icon, Sheet } from '../../design/components'
import { haptic } from '../../design/haptics'
import { MotivationInterviewQuestion, type MotivationDraft, type MotivationQuestionKey } from './MotivationInterviewQuestion'
import { MotivationInterviewIntro } from './MotivationInterviewIntro'
import { MotivationInterviewSummary } from './MotivationInterviewSummary'

const copy = ru.motivation
const questions: readonly MotivationQuestionKey[] = [
  'focus',
  'gives',
  'costs',
  'importance',
  'confidence',
  'value',
  'nextStep',
]

function emptyDraft(): MotivationDraft {
  return {
    focus: '',
    whatItGives: '',
    whatItCosts: '',
    importance: null,
    importanceReason: '',
    confidence: null,
    confidenceSupport: '',
    value: null,
    nextStep: 'none',
    nextStepText: '',
  }
}

export interface MotivationInterviewSheetProps {
  open: boolean
  onClose: () => void
  progress: MotivationProgress
  values: readonly string[]
  canDiscussWithCoach: boolean
  onSave: (draft: MotivationDraft) => Promise<MotivationInterviewSession>
  onRecordFollowUp: (id: string, outcome: MotivationFollowUp) => Promise<void>
  onDiscussWithCoach: (prompt: string) => void
  onStartNextStep: (session: MotivationInterviewSession) => void
}

export function MotivationInterviewSheet({
  open,
  onClose,
  progress,
  values,
  canDiscussWithCoach,
  onSave,
  onRecordFollowUp,
  onDiscussWithCoach,
  onStartNextStep,
}: MotivationInterviewSheetProps) {
  const [mode, setMode] = useState<'intro' | 'interview' | 'saved'>('intro')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [draft, setDraft] = useState<MotivationDraft>(emptyDraft)
  const [savedSession, setSavedSession] = useState<MotivationInterviewSession | null>(null)
  const [saving, setSaving] = useState(false)
  const [followUpSaving, setFollowUpSaving] = useState(false)
  const [followUpMessage, setFollowUpMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setMode('intro')
      setQuestionIndex(0)
      setDraft(emptyDraft())
      setSavedSession(null)
      setSaving(false)
      setFollowUpSaving(false)
      setFollowUpMessage('')
      setError('')
    }
  }, [open])

  const currentQuestion = questions[questionIndex]
  const canAdvance =
    mode !== 'interview' ||
    currentQuestion !== 'nextStep' ||
    draft.nextStep !== 'task' ||
    draft.nextStepText.trim().length > 0

  const begin = () => {
    setMode('interview')
    setQuestionIndex(0)
    setError('')
    haptic()
  }

  const goBack = () => {
    if (mode === 'saved') {
      setMode(savedSession ? 'intro' : 'interview')
      if (!savedSession) setQuestionIndex(questions.length - 1)
      return
    }
    if (mode === 'interview' && questionIndex > 0) {
      setQuestionIndex((index) => index - 1)
      return
    }
    onClose()
  }

  const skipQuestion = () => {
    if (currentQuestion === 'nextStep') {
      setDraft((previous) => ({ ...previous, nextStep: 'none', nextStepText: '' }))
    }
    if (questionIndex < questions.length - 1) setQuestionIndex((index) => index + 1)
    else setMode('saved')
    setError('')
  }

  const advance = () => {
    if (!canAdvance) return
    if (questionIndex < questions.length - 1) {
      setQuestionIndex((index) => index + 1)
    } else {
      setMode('saved')
    }
    setError('')
    haptic()
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const result = await onSave(draft)
      setSavedSession(result)
      setMode('saved')
    } catch {
      setError(copy.controls.saveError)
    } finally {
      setSaving(false)
    }
  }

  const recordFollowUp = async (id: string, outcome: MotivationFollowUp) => {
    setFollowUpSaving(true)
    setFollowUpMessage('')
    try {
      await onRecordFollowUp(id, outcome)
      setFollowUpMessage(copy.followUp.saved)
      haptic()
    } catch {
      setFollowUpMessage(copy.controls.saveError)
    } finally {
      setFollowUpSaving(false)
    }
  }

  const footer = mode === 'intro' ? (
    <Button className="w-full" onClick={begin}>{copy.intro.start}</Button>
  ) : mode === 'interview' ? (
    <div className="flex gap-1">
      <Button variant="secondary" className="flex-1" onClick={skipQuestion}>
        {copy.controls.skip}
      </Button>
      <Button className="flex-1" onClick={advance} disabled={!canAdvance}>
          {copy.controls.next}
        <Icon icon={ArrowRight} size={18} />
      </Button>
    </div>
  ) : savedSession ? (
    <div className="flex flex-col gap-1">
      {savedSession.nextStep !== 'none' && (
        <Button
          className="w-full"
          onClick={() => {
            onClose()
            onStartNextStep(savedSession)
          }}
        >
          {savedSession.nextStep === 'task' ? copy.review.taskAdded : copy.review.nextStep}
        </Button>
      )}
      <Button variant="secondary" className="w-full" onClick={onClose}>
        {copy.review.finish}
      </Button>
    </div>
  ) : (
    <Button className="w-full" onClick={save} disabled={saving}>
      {saving ? copy.controls.next : copy.review.next}
    </Button>
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={copy.title}
      fullScreen
      onBack={goBack}
      footer={footer}
    >
      <div className="flex flex-col gap-2 px-2 pb-2 pt-1">
        <div className="flex items-center gap-1.5">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={HeartHandshake} size={18} />
          </span>
          <h1 className="text-title font-bold">{copy.title}</h1>
          {mode === 'interview' && (
            <span className="ml-auto text-caption text-label-secondary">
              {questionIndex + 1}/{questions.length}
            </span>
          )}
        </div>

        {mode === 'intro' && (
          <MotivationInterviewIntro
            progress={progress}
            followUpSaving={followUpSaving}
            followUpMessage={followUpMessage}
            onRecordFollowUp={(id, outcome) => void recordFollowUp(id, outcome)}
          />
        )}

        {mode === 'interview' && currentQuestion && (
          <>
            <div
              className="h-1 overflow-hidden rounded-full bg-fill"
              role="progressbar"
              aria-label={`${questionIndex + 1}/${questions.length}`}
              aria-valuemin={1}
              aria-valuemax={questions.length}
              aria-valuenow={questionIndex + 1}
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${((questionIndex + 1) / questions.length) * 100}%` }}
              />
            </div>
            <MotivationInterviewQuestion
              step={currentQuestion}
              draft={draft}
              values={values}
              onChange={(patch) => setDraft((previous) => ({ ...previous, ...patch }))}
            />
          </>
        )}

        {mode === 'saved' && (
          <MotivationInterviewSummary
            session={savedSession}
            draft={draft}
            canDiscussWithCoach={canDiscussWithCoach}
            onDiscussWithCoach={(prompt) => {
              onClose()
              onDiscussWithCoach(prompt)
            }}
          />
        )}
        {error && mode !== 'saved' && <p role="alert" className="px-2 text-caption text-warning">{error}</p>}
      </div>
    </Sheet>
  )
}
