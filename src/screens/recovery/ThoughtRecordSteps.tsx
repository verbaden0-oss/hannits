import { Loader2, ScanSearch, X } from 'lucide-react'
import type { RecoveryPlan } from '../../db/types'
import { ru } from '../../content/ru'
import { Button, Card, Chip, Icon } from '../../design/components'
import { DISTORTIONS } from '../../engine/coach/distortions'
import { CrisisCard } from './CrisisCard'
import { ThoughtInsight } from './ThoughtInsight'

export interface ThoughtRecordFields {
  situation: string
  automaticThought: string
  emotions: string
  evidenceFor: string
  evidenceAgainst: string
  balancedThought: string
  action: string
}

export type ThoughtRecordFieldKey = keyof ThoughtRecordFields

export interface ThoughtRecordStepsProps {
  step: number
  fields: ThoughtRecordFields
  onChangeField: (key: ThoughtRecordFieldKey, value: string) => void
  supportContact: RecoveryPlan['supportContact']
  crisisActive: boolean
  onCloseCrisis: () => void
  analyzing: boolean
  isCrackActive: boolean
  onCrackThought: () => void
  onCancelAnalysis: () => void
  distortions: string[]
  payoff: string
  counter: string
  insightAction: { text: string; minutes: number } | null
  onDistortionsChange: (next: string[]) => void
  onTakeCounter: (text: string) => void
  onTakeAction: (text: string, minutes: number) => void
  isCounterTaken: boolean
  isActionAdded: boolean
  showManualChips: boolean
  onHideManualChips: () => void
  onToggleManualDistortion: (id: string) => void
}

export function ThoughtRecordSteps({
  step,
  fields,
  onChangeField,
  supportContact,
  crisisActive,
  onCloseCrisis,
  analyzing,
  isCrackActive,
  onCrackThought,
  onCancelAnalysis,
  distortions,
  payoff,
  counter,
  insightAction,
  onDistortionsChange,
  onTakeCounter,
  onTakeAction,
  isCounterTaken,
  isActionAdded,
  showManualChips,
  onHideManualChips,
  onToggleManualDistortion,
}: ThoughtRecordStepsProps) {
  const field = (key: ThoughtRecordFieldKey, label: string, rows = 2) => (
    <label className="flex flex-col gap-0.5">
      <span className="text-caption font-semibold text-label-secondary">{label}</span>
      <textarea
        className="field resize-none bg-background"
        rows={rows}
        value={fields[key]}
        onChange={(event) => onChangeField(key, event.target.value)}
        aria-label={label}
      />
    </label>
  )

  return (
    <>
      {step === 1 && (
        <>
          {field('situation', ru.plan.recovery.thought.situation)}
          {field('automaticThought', ru.plan.recovery.thought.automatic)}

          {crisisActive && <CrisisCard supportContact={supportContact} onClose={onCloseCrisis} />}

          {!crisisActive && (
            <div className="flex flex-col gap-1">
              {!analyzing && (
                <Button
                  variant="secondary"
                  className="bg-background text-accent"
                  disabled={!isCrackActive}
                  onClick={onCrackThought}
                >
                  <Icon icon={ScanSearch} size={18} />
                  {ru.coachAi.thought.action}
                </Button>
              )}

              {analyzing && (
                <Card padding={2} className="flex flex-col gap-1.5 border-accent/20 bg-accent/5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-accent">
                      <Icon icon={Loader2} size={18} className="animate-spin" />
                      <span className="text-body font-semibold">{ru.coachAi.thought.analyzing}</span>
                    </div>
                    <Button variant="ghost" className="text-caption" onClick={onCancelAnalysis}>
                      <Icon icon={X} size={16} />
                      {ru.coachAi.thought.cancel}
                    </Button>
                  </div>
                  <div className="flex flex-col gap-1 animate-pulse">
                    <div className="h-4 w-3/4 rounded-full bg-accent/15" />
                    <div className="h-3 w-1/2 rounded-full bg-accent/10" />
                    <div className="h-10 w-full rounded-field bg-card/60" />
                  </div>
                </Card>
              )}

              {(distortions.length > 0 || payoff || counter || insightAction) && !analyzing && (
                <ThoughtInsight
                  distortions={distortions}
                  payoff={payoff}
                  counter={counter}
                  action={insightAction ?? undefined}
                  onDistortionsChange={onDistortionsChange}
                  onTakeCounter={onTakeCounter}
                  onTakeAction={onTakeAction}
                  isCounterTaken={isCounterTaken}
                  isActionAdded={isActionAdded}
                />
              )}

              {showManualChips && !analyzing && (
                <Card padding={2} className="flex flex-col gap-1 bg-card/60">
                  <div className="flex items-center justify-between">
                    <span className="text-body font-semibold">
                      {ru.coachAi.thought.manualDistortionsTitle}
                    </span>
                    <button
                      type="button"
                      onClick={onHideManualChips}
                      aria-label={ru.common.cancel}
                      className="touch flex items-center justify-center text-label-secondary"
                    >
                      <Icon icon={X} size={16} />
                    </button>
                  </div>
                  <p className="text-caption text-label-secondary">
                    {ru.coachAi.thought.manualDistortionsHint}
                  </p>
                  <div className="flex flex-wrap gap-0.5 pt-0.5">
                    {DISTORTIONS.map((id) => {
                      const isSelected = distortions.includes(id)
                      const label = ru.coachAi.distortions[id]?.name ?? id
                      const hint = ru.coachAi.distortions[id]?.hint
                      return (
                        <Chip
                          key={id}
                          selected={isSelected}
                          onClick={() => onToggleManualDistortion(id)}
                          title={hint}
                        >
                          {label}
                        </Chip>
                      )
                    })}
                  </div>
                </Card>
              )}
            </div>
          )}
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
    </>
  )
}
