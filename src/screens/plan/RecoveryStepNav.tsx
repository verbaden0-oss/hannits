import { ru } from '../../content/ru'
import { Button } from '../../design/components'

export interface RecoveryStepNavProps {
  step: number
  total: number
  canContinue: boolean
  isLast: boolean
  onBack: () => void
  onContinue: () => void
}

/** Короткая навигация для многошаговых практик восстановления. */
export function RecoveryStepNav({ step, total, canContinue, isLast, onBack, onContinue }: RecoveryStepNavProps) {
  return (
    <div className="flex flex-col gap-1">
      <span aria-live="polite" className="text-caption font-semibold text-label-secondary">
        {ru.plan.recovery.stepper.step(step, total)}
      </span>
      <div aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={index < step ? 'h-1 flex-1 rounded-full bg-accent' : 'h-1 flex-1 rounded-full bg-fill'}
          />
        ))}
      </div>
      <div className="flex gap-1">
        {step > 1 && (
          <Button variant="secondary" className="flex-1 bg-background" onClick={onBack}>
            {ru.plan.recovery.stepper.back}
          </Button>
        )}
        <Button className="flex-1" onClick={onContinue} disabled={!canContinue}>
          {isLast ? ru.plan.recovery.stepper.save : ru.plan.recovery.stepper.next}
        </Button>
      </div>
    </div>
  )
}
