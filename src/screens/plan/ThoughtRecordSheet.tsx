import { useEffect, useRef, useState } from 'react'
import { ru } from '../../content/ru'
import { Sheet } from '../../design/components'
import { today } from '../../engine/dates'
import { useRecoveryStore } from '../../state/recovery'
import { useUiStore } from '../../state/ui'
import { RecoveryStepNav } from './RecoveryStepNav'

export interface ThoughtRecordSheetProps {
  open: boolean
  onClose: () => void
}

const EMPTY = {
  situation: '',
  automaticThought: '',
  emotions: '',
  evidenceFor: '',
  evidenceAgainst: '',
  balancedThought: '',
  action: '',
}

/** КПТ-дневник из семи колонок: отделить факт от автоматической мысли. */
export function ThoughtRecordSheet({ open, onClose }: ThoughtRecordSheetProps) {
  const saveThought = useRecoveryStore((s) => s.saveThought)
  const toast = useUiStore((s) => s.toast)
  const [fields, setFields] = useState(EMPTY)
  const [step, setStep] = useState(1)
  const stepTopRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setFields(EMPTY)
    setStep(1)
  }, [open])

  useEffect(() => {
    if (open) stepTopRef.current?.scrollIntoView({ block: 'start' })
  }, [open, step])

  const set = (key: keyof typeof EMPTY) => (value: string) => setFields((prev) => ({ ...prev, [key]: value }))
  const hasSituation = Boolean(fields.situation.trim() || fields.automaticThought.trim())

  const save = async () => {
    if (!hasSituation) return
    try {
      await saveThought({ date: today(), ...fields, situation: fields.situation.trim(), automaticThought: fields.automaticThought.trim() })
      toast(ru.plan.recovery.thought.saved)
      onClose()
    } catch {
      toast(ru.common.saveError)
    }
  }

  const field = (key: keyof typeof EMPTY, label: string, rows = 2) => (
    <label className="flex flex-col gap-0.5">
      <span className="text-caption font-semibold text-label-secondary">{label}</span>
      <textarea
        className="field resize-none bg-background"
        rows={rows}
        value={fields[key]}
        onChange={(e) => set(key)(e.target.value)}
        aria-label={label}
      />
    </label>
  )

  return (
    <Sheet open={open} onClose={onClose} label={ru.plan.recovery.thought.title}>
      <div className="flex flex-col gap-1.5 px-2 pb-3 pt-1">
        <div ref={stepTopRef}>
          <h2 className="text-title font-bold">{ru.plan.recovery.thought.title}</h2>
          <p className="text-body text-label-secondary">{ru.plan.recovery.thought.intro}</p>
        </div>
        <p className="text-body text-label-secondary">{ru.plan.recovery.thought.steps[step - 1]}</p>
        {step === 1 && (
          <>
            {field('situation', ru.plan.recovery.thought.situation)}
            {field('automaticThought', ru.plan.recovery.thought.automatic)}
          </>
        )}
        {step === 2 && (
          <>
            {field('emotions', ru.plan.recovery.thought.emotions)}
            {field('evidenceFor', ru.plan.recovery.thought.evidenceFor, 3)}
            {field('evidenceAgainst', ru.plan.recovery.thought.evidenceAgainst, 3)}
          </>
        )}
        {step === 3 && (
          <>
            {field('balancedThought', ru.plan.recovery.thought.balanced, 3)}
            {field('action', ru.plan.recovery.thought.action)}
          </>
        )}
        <RecoveryStepNav
          step={step}
          total={3}
          canContinue={step === 1 ? hasSituation : true}
          isLast={step === 3}
          onBack={() => setStep((current) => Math.max(1, current - 1))}
          onContinue={() => step === 3 ? void save() : setStep((current) => Math.min(3, current + 1))}
        />
      </div>
    </Sheet>
  )
}
