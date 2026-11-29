import { useEffect, useRef, useState } from 'react'
import { Check, GitBranch, Loader2, ShieldPlus } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, Sheet } from '../../design/components'
import { openChatSheet } from '../../design/navigation'
import { today } from '../../engine/dates'
import { detectCrisis } from '../../engine/coach/crisis'
import { useCoachAiStore } from '../../state/coachAi'
import { useRecoveryStore } from '../../state/recovery'
import { useSyncStore } from '../../state/sync'
import { useUiStore } from '../../state/ui'
import { CrisisCard } from './CrisisCard'
import { RecoveryStepNav } from './RecoveryStepNav'
import { ThoughtConsentSheet } from './ThoughtConsentSheet'

export interface LapseReviewSheetProps {
  open: boolean
  onClose: () => void
}

const EMPTY = {
  whatHappened: '',
  triggers: '',
  thoughts: '',
  feelings: '',
  whatHelped: '',
  nextTime: '',
}

/** Разбор срыва без осуждения + ДБТ-цепочка и точка разрыва (#112b). */
export function LapseReviewSheet({ open, onClose }: LapseReviewSheetProps) {
  const saveLapse = useRecoveryStore((s) => s.saveLapse)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const updatePlan = useRecoveryStore((s) => s.update)
  const toast = useUiStore((s) => s.toast)

  const syncSession = useSyncStore((s) => s.session)
  const coachSettings = useCoachAiStore((s) => s.settings)
  const hasThoughtConsent = useCoachAiStore((s) => s.hasThoughtConsent)
  const setThoughtConsent = useCoachAiStore((s) => s.setThoughtConsent)
  const analyzeLapse = useCoachAiStore((s) => s.analyzeLapse)

  const [date, setDate] = useState(today())
  const [fields, setFields] = useState(EMPTY)
  const [step, setStep] = useState(1)
  const [analyzing, setAnalyzing] = useState(false)
  const [showConsent, setShowConsent] = useState(false)
  const [crisisActive, setCrisisActive] = useState(false)
  const [chain, setChain] = useState<string[]>([])
  const [breakPoint, setBreakPoint] = useState('')
  const [barrier, setBarrier] = useState('')
  const [barrierAdded, setBarrierAdded] = useState(false)

  const stepTopRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      abortRef.current = null
      return
    }
    setDate(today())
    setFields(EMPTY)
    setStep(1)
    setAnalyzing(false)
    setShowConsent(false)
    setCrisisActive(false)
    setChain([])
    setBreakPoint('')
    setBarrier('')
    setBarrierAdded(false)
  }, [open])

  useEffect(() => {
    if (open) stepTopRef.current?.scrollIntoView({ block: 'start' })
  }, [open, step])

  const set = (key: keyof typeof EMPTY) => (value: string) => setFields((prev) => ({ ...prev, [key]: value }))
  const toList = (value: string): string[] => (value.trim() ? [value.trim()] : [])

  const canAnalyzeDbt = Boolean(
    coachSettings?.enabled &&
    syncSession?.token &&
    fields.whatHappened.trim().length >= 4,
  )

  const runDbtAnalysis = async (token: string) => {
    const controller = new AbortController()
    abortRef.current = controller
    setAnalyzing(true)
    try {
      const res = await analyzeLapse(
        {
          whatHappened: fields.whatHappened.trim(),
          triggers: fields.triggers.trim(),
          thoughts: fields.thoughts.trim(),
          feelings: fields.feelings.trim(),
          whatHelped: fields.whatHelped.trim(),
        },
        token,
        controller.signal,
      )
      if (res?.crisis) {
        setCrisisActive(true)
        return
      }
      if (res && Array.isArray(res.chain) && res.chain.length > 0) {
        setChain(res.chain)
        setBreakPoint(res.breakPoint ?? '')
        setBarrier(res.barrier ?? '')
        setBarrierAdded(false)
        if (!fields.nextTime.trim() && res.breakPoint) {
          setFields((prev) => ({ ...prev, nextTime: res.breakPoint! }))
        }
      } else {
        toast(ru.coachAi.lapse.error)
      }
    } catch {
      if (!controller.signal.aborted) toast(ru.coachAi.lapse.error)
    } finally {
      setAnalyzing(false)
      abortRef.current = null
    }
  }

  const handleAnalyzeClick = () => {
    const joined = [fields.whatHappened, fields.triggers, fields.thoughts, fields.feelings, fields.whatHelped].join(' ')
    if (detectCrisis(joined, ru.coachAi.lexicon.crisis)) {
      setCrisisActive(true)
      return
    }
    if (!syncSession?.token) return
    if (!hasThoughtConsent) {
      setShowConsent(true)
      return
    }
    void runDbtAnalysis(syncSession.token)
  }

  const handleAddBarrier = async () => {
    const clean = barrier.trim()
    if (!clean || barrierAdded) return
    if (!recoveryPlan.barriers.includes(clean)) {
      await updatePlan({ barriers: [...recoveryPlan.barriers, clean] })
    }
    setBarrierAdded(true)
    toast(ru.coachAi.lapse.barrierAdded)
  }

  const save = async () => {
    if (!fields.whatHappened.trim()) return
    try {
      await saveLapse({
        date,
        whatHappened: fields.whatHappened.trim(),
        triggers: toList(fields.triggers),
        thoughts: toList(fields.thoughts),
        feelings: toList(fields.feelings),
        whatHelped: toList(fields.whatHelped),
        nextTime: fields.nextTime.trim(),
        chain: chain.length > 0 ? chain : undefined,
        breakPoint: breakPoint.trim() || undefined,
        episodeType: 'slip',
        aveChecked: true,
      })
      toast(ru.plan.recovery.lapse.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  const input = (key: keyof typeof EMPTY, label: string, placeholder: string) => (
    <label className="flex flex-col gap-0.5">
      <span className="text-caption font-semibold text-label-secondary">{label}</span>
      <textarea
        className="field resize-none bg-background"
        rows={2}
        value={fields[key]}
        onChange={(e) => set(key)(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
    </label>
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onBack={step > 1 ? () => setStep((current) => Math.max(1, current - 1)) : undefined}
      label={ru.plan.recovery.lapse.title}
    >
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <div ref={stepTopRef}>
          <h2 className="text-title font-bold">{ru.plan.recovery.lapse.title}</h2>
          <p className="text-body text-label-secondary">{ru.plan.recovery.lapse.intro}</p>
        </div>
        {crisisActive && (
          <CrisisCard supportContact={recoveryPlan.supportContact} onClose={() => setCrisisActive(false)} />
        )}
        <p className="text-body text-label-secondary">{ru.plan.recovery.lapse.steps[step - 1]}</p>
        {step === 1 && (
          <>
            <label className="flex flex-col gap-0.5">
              <span className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.lapse.dateLabel}</span>
              <input type="date" className="field bg-background" value={date} onChange={(e) => setDate(e.target.value)} aria-label={ru.plan.recovery.lapse.dateLabel} />
            </label>
            {input('whatHappened', ru.plan.recovery.lapse.whatLabel, ru.plan.recovery.lapse.whatPlaceholder)}
            {input('triggers', ru.plan.recovery.lapse.triggersLabel, ru.plan.recovery.lapse.triggersPlaceholder)}
          </>
        )}
        {step === 2 && (
          <>
            {input('thoughts', ru.plan.recovery.lapse.thoughtsLabel, ru.plan.recovery.lapse.thoughtsPlaceholder)}
            {input('feelings', ru.plan.recovery.lapse.feelingsLabel, ru.plan.recovery.lapse.feelingsPlaceholder)}
            {input('whatHelped', ru.plan.recovery.lapse.helpedLabel, ru.plan.recovery.lapse.helpedPlaceholder)}
            {canAnalyzeDbt && (
              <div className="flex flex-col gap-1">
                <Button variant="secondary" onClick={handleAnalyzeClick} disabled={analyzing}>
                  <Icon icon={analyzing ? Loader2 : GitBranch} size={18} />
                  <span>{analyzing ? ru.coachAi.lapse.analyzing : ru.coachAi.lapse.action}</span>
                </Button>
                <p className="px-0.5 text-caption text-label-secondary">{ru.coachAi.lapse.actionHint}</p>
              </div>
            )}
          </>
        )}
        {step >= 2 && chain.length > 0 && (
          <Card padding={2} className="flex flex-col gap-1.5 border border-accent/25">
            <h3 className="text-body font-semibold">{ru.coachAi.lapse.chainTitle}</h3>
            <ol className="flex flex-col gap-1">
              {chain.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1 text-body">
                  <span className="flex size-3 shrink-0 items-center justify-center rounded-full bg-accent/15 text-caption font-bold text-accent">
                    {idx + 1}
                  </span>
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ol>
            {breakPoint && (
              <div className="flex flex-col gap-0.5 rounded-field bg-surface-muted p-1.5">
                <span className="text-caption font-semibold text-accent">{ru.coachAi.lapse.breakPointLabel}</span>
                <p className="text-body">{breakPoint}</p>
              </div>
            )}
            {barrier && (
              <div className="flex flex-col gap-1">
                <span className="text-caption font-semibold text-label-secondary">{ru.coachAi.lapse.barrierLabel}</span>
                <p className="text-body font-medium">{barrier}</p>
                <Button variant={barrierAdded ? 'ghost' : 'secondary'} onClick={() => void handleAddBarrier()} disabled={barrierAdded}>
                  <Icon icon={barrierAdded ? Check : ShieldPlus} size={16} />
                  <span>{barrierAdded ? ru.coachAi.lapse.barrierAdded : ru.coachAi.lapse.addBarrier}</span>
                </Button>
              </div>
            )}
          </Card>
        )}
        {step === 3 && input('nextTime', ru.plan.recovery.lapse.nextLabel, ru.plan.recovery.lapse.nextPlaceholder)}
        {step >= 2 && Boolean(fields.whatHappened.trim()) && (
          <Button
            variant="secondary"
            onClick={() => {
              const summary = fields.whatHappened.trim()
              onClose()
              openChatSheet({
                mode: 'lapse_chain',
                prompt: ru.plan.recovery.lapse.chatPrompt(summary),
              })
            }}
          >
            {ru.plan.recovery.lapse.discussInChat}
          </Button>
        )}
        <RecoveryStepNav
          step={step}
          total={3}
          canContinue={step !== 1 || Boolean(fields.whatHappened.trim())}
          isLast={step === 3}
          onBack={() => setStep((current) => Math.max(1, current - 1))}
          onContinue={() => step === 3 ? void save() : setStep((current) => Math.min(3, current + 1))}
        />
      </div>
      <ThoughtConsentSheet
        open={showConsent}
        onClose={() => setShowConsent(false)}
        onAccept={() => {
          setThoughtConsent(true)
          setShowConsent(false)
          if (syncSession?.token) void runDbtAnalysis(syncSession.token)
        }}
        onManual={() => setShowConsent(false)}
      />
    </Sheet>
  )
}
