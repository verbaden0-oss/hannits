import type { MotivationInterviewSession, MotivationNextStep } from '../../db/types'
import { ru } from '../../content/ru'
import { Card, Slider } from '../../design/components'

export type MotivationQuestionKey =
  | 'focus'
  | 'gives'
  | 'costs'
  | 'importance'
  | 'confidence'
  | 'value'
  | 'nextStep'

export type MotivationDraft = Omit<
  MotivationInterviewSession,
  'id' | 'date' | 'createdAt' | 'followUp'
>

interface MotivationInterviewQuestionProps {
  step: MotivationQuestionKey
  draft: MotivationDraft
  values: readonly string[]
  onChange: (patch: Partial<MotivationDraft>) => void
}

const copy = ru.motivation

function TextAnswer({
  value,
  label,
  placeholder,
  maxLength,
  onChange,
}: {
  value: string
  label: string
  placeholder: string
  maxLength: number
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-caption font-semibold text-label-secondary">{label}</span>
      <textarea
        className="field resize-none bg-background"
        rows={3}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      <span className="text-right text-caption text-label-secondary">
        {value.length}/{maxLength}
      </span>
    </label>
  )
}

function StepChoice({
  selected,
  title,
  hint,
  onClick,
}: {
  selected: boolean
  title: string
  hint: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={[
        'touch flex min-h-[var(--stride-button-height)] w-full flex-col items-start justify-center gap-0.5 rounded-card border px-1.5 py-1 text-left',
        selected ? 'border-accent bg-accent/10' : 'border-separator bg-card',
      ].join(' ')}
    >
      <span className="text-body font-semibold">{title}</span>
      <span className="text-caption text-label-secondary">{hint}</span>
    </button>
  )
}

export function MotivationInterviewQuestion({
  step,
  draft,
  values,
  onChange,
}: MotivationInterviewQuestionProps) {
  return (
    <div className="flex flex-col gap-2 px-2 pb-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-title font-bold">{copy.steps[step].title}</h2>
        <p className="text-body text-label-secondary">{copy.steps[step].hint}</p>
      </div>

      {step === 'focus' && (
        <TextAnswer
          value={draft.focus}
          label={copy.steps.focus.title}
          placeholder={copy.steps.focus.placeholder}
          maxLength={160}
          onChange={(focus) => onChange({ focus })}
        />
      )}
      {step === 'gives' && (
        <TextAnswer
          value={draft.whatItGives}
          label={copy.steps.gives.title}
          placeholder={copy.steps.gives.placeholder}
          maxLength={240}
          onChange={(whatItGives) => onChange({ whatItGives })}
        />
      )}
      {step === 'costs' && (
        <TextAnswer
          value={draft.whatItCosts}
          label={copy.steps.costs.title}
          placeholder={copy.steps.costs.placeholder}
          maxLength={240}
          onChange={(whatItCosts) => onChange({ whatItCosts })}
        />
      )}
      {step === 'importance' && (
        <>
          <Card padding={1} className="flex flex-col gap-1.5">
            <Slider
              value={draft.importance ?? 5}
              min={0}
              max={10}
              onChange={(importance) => onChange({ importance })}
              label={copy.steps.importance.title}
              minLabel={copy.steps.importance.min}
              maxLabel={copy.steps.importance.max}
              valueText={draft.importance === null ? '—' : `${draft.importance}/10`}
            />
            <button
              type="button"
              aria-pressed={draft.importance === null}
              className="touch self-start rounded-full bg-fill px-1.5 text-caption text-label-secondary"
              onClick={() => onChange({ importance: null })}
            >
              {copy.steps.importance.skip}
            </button>
          </Card>
          <TextAnswer
            value={draft.importanceReason}
            label={copy.steps.importance.followUp}
            placeholder={copy.steps.importance.placeholder}
            maxLength={200}
            onChange={(importanceReason) => onChange({ importanceReason })}
          />
        </>
      )}
      {step === 'confidence' && (
        <>
          <Card padding={1} className="flex flex-col gap-1.5">
            <Slider
              value={draft.confidence ?? 5}
              min={0}
              max={10}
              onChange={(confidence) => onChange({ confidence })}
              label={copy.steps.confidence.title}
              minLabel={copy.steps.confidence.min}
              maxLabel={copy.steps.confidence.max}
              valueText={draft.confidence === null ? '—' : `${draft.confidence}/10`}
            />
            <button
              type="button"
              aria-pressed={draft.confidence === null}
              className="touch self-start rounded-full bg-fill px-1.5 text-caption text-label-secondary"
              onClick={() => onChange({ confidence: null })}
            >
              {copy.steps.confidence.skip}
            </button>
          </Card>
          <TextAnswer
            value={draft.confidenceSupport}
            label={copy.steps.confidence.followUp}
            placeholder={copy.steps.confidence.placeholder}
            maxLength={200}
            onChange={(confidenceSupport) => onChange({ confidenceSupport })}
          />
        </>
      )}
      {step === 'value' && (
        <>
          {values.length === 0 && (
            <p className="text-caption text-label-secondary">{copy.steps.value.noValues}</p>
          )}
          {values.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {values.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.value === value}
                  onClick={() => onChange({ value: draft.value === value ? null : value })}
                  className={[
                    'touch min-h-[var(--stride-touch)] rounded-full px-1.5 text-body font-semibold',
                    draft.value === value ? 'bg-accent text-on-accent' : 'bg-fill text-label-primary',
                  ].join(' ')}
                >
                  {value}
                </button>
              ))}
            </div>
          )}
          <TextAnswer
            value={draft.value ?? ''}
            label={copy.steps.value.title}
            placeholder={copy.steps.value.placeholder}
            maxLength={120}
            onChange={(value) => onChange({ value: value || null })}
          />
        </>
      )}
      {step === 'nextStep' && (
        <>
          <div className="flex flex-col gap-1">
            {copy.nextSteps.map((choice) => (
              <StepChoice
                key={choice.key}
                selected={draft.nextStep === choice.key}
                title={choice.title}
                hint={choice.hint}
                onClick={() => onChange({
                  nextStep: choice.key as MotivationNextStep,
                  ...(choice.key !== 'task' ? { nextStepText: '' } : {}),
                })}
              />
            ))}
          </div>
          {draft.nextStep === 'task' && (
            <TextAnswer
              value={draft.nextStepText}
              label={copy.steps.nextStep.taskPlaceholder}
              placeholder={copy.steps.nextStep.taskPlaceholder}
              maxLength={160}
              onChange={(nextStepText) => onChange({ nextStepText })}
            />
          )}
        </>
      )}
    </div>
  )
}
