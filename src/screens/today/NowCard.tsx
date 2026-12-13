import { CircleCheck, ListTodo, PenLine, Play, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon } from '../../design/components'
import type { NowStep, NowStepKind } from '../../engine/nowStep'

const STEP_ICON: Record<NowStepKind, LucideIcon> = {
  habit: CircleCheck,
  task: ListTodo,
  practice: Play,
  reflection: PenLine,
  rest: Sparkles,
}

const STEP_ACTION: Record<NowStepKind, string | null> = {
  habit: ru.today.nowHabitAction,
  task: ru.today.nowTaskAction,
  practice: ru.today.nowPracticeAction,
  reflection: ru.today.nowReflectionAction,
  rest: null,
}

function stepTitle(step: NowStep): string {
  if (step.kind === 'reflection') return ru.today.nowReflectionTitle
  if (step.kind === 'rest') return ru.today.nowRestTitle
  return step.title
}

function stepHint(step: NowStep): string {
  if (step.kind === 'reflection') return ru.today.nowReflectionHint
  if (step.kind === 'rest') return ru.today.nowRestHint
  return step.at ? ru.today.nowAt(step.at) : ru.today.nowAnytime
}

export interface NowCardProps {
  step: NowStep
  /** Совет Наставника именно к этому шагу. */
  reason?: string | null
  onAction: (step: NowStep) => void
}

/** «Сейчас» / «Дальше»: один шаг дня с одной кнопкой. */
export function NowCard({ step, reason = null, onAction }: NowCardProps) {
  const action = STEP_ACTION[step.kind]
  return (
    <Card padding={2} className="flex flex-wrap items-center justify-end gap-1.5">
      <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
        <Icon icon={STEP_ICON[step.kind]} size={20} />
      </span>
      {/* Длинному названию и крупному шрифту кнопка не мешает: она уходит на строку ниже */}
      <div className="flex min-w-1/2 flex-1 flex-col">
        <span className="text-caption font-semibold uppercase text-accent">
          {step.due ? ru.today.nowTitle : ru.today.nowLaterTitle}
        </span>
        <span className="break-words text-body font-semibold">{stepTitle(step)}</span>
        <span className="truncate text-caption text-label-secondary">{stepHint(step)}</span>
        {reason && (
          <span className="mt-0.5 flex items-start gap-0.5 text-caption text-label-secondary">
            <Icon icon={Sparkles} size={14} className="mt-0.5 shrink-0 text-accent" />
            <span>{reason}</span>
          </span>
        )}
      </div>
      {action && (
        <Button className="shrink-0" onClick={() => onAction(step)}>
          {action}
        </Button>
      )}
    </Card>
  )
}