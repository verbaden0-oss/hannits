import { useEffect, useRef, useState } from 'react'
import { ru } from '../../content/ru'
import { Sheet } from '../../design/components'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'
import { RecoveryStepNav } from './RecoveryStepNav'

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

/** Разбор срыва без осуждения: цепочка «что было → мысль → чувство → что поможет». */
export function LapseReviewSheet({ open, onClose }: LapseReviewSheetProps) {
  const saveLapse = useRecoveryStore((s) => s.saveLapse)
  const toast = useUiStore((s) => s.toast)
  const [date, setDate] = useState(today())
  const [fields, setFields] = useState(EMPTY)
  const [step, setStep] = useState(1)
  const stepTopRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setDate(today())
    setFields(EMPTY)
    setStep(1)
  }, [open])

  useEffect(() => {
    if (open) stepTopRef.current?.scrollIntoView({ block: 'start' })
  }, [open, step])

  const set = (key: keyof typeof EMPTY) => (value: string) => setFields((prev) => ({ ...prev, [key]: value }))
  const toList = (value: string): string[] => (value.trim() ? [value.trim()] : [])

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
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.lapse.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <div ref={stepTopRef}>
          <h2 className="text-title font-bold">{ru.plan.recovery.lapse.title}</h2>
          <p className="text-body text-label-secondary">{ru.plan.recovery.lapse.intro}</p>
        </div>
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
          </>
        )}
        {step === 3 && input('nextTime', ru.plan.recovery.lapse.nextLabel, ru.plan.recovery.lapse.nextPlaceholder)}
        <RecoveryStepNav
          step={step}
          total={3}
          canContinue={step !== 1 || Boolean(fields.whatHappened.trim())}
          isLast={step === 3}
          onBack={() => setStep((current) => Math.max(1, current - 1))}
          onContinue={() => step === 3 ? void save() : setStep((current) => Math.min(3, current + 1))}
        />
      </div>
    </Sheet>
  )
}
