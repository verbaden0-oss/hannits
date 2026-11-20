import {
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  ChevronDown,
  Flag,
  Pencil,
  Plus,
  RotateCcw,
  Snowflake,
  Sparkles,
} from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import type { Goal, Habit } from '../../db/types'
import { Button, Card, HabitIcon, Icon } from '../../design/components'
import { ActionMenu } from '../../design/components/ActionMenu'
import type { GoalView } from '../../state/planView'
import type { SkillListRow } from '../../state/skillViews'

export type GoalTone = 'green' | 'blue'

export interface GoalCardProps {
  view: GoalView
  index: number
  tone: GoalTone
  expanded: boolean
  onExpand: () => void
  habit: Habit | null
  skill: SkillListRow | null
  onEdit: () => void
  onStatus: (status: Goal['status']) => void
  onOpenHabit: () => void
  onOpenSkill: () => void
  onOpenNext: () => void
  onAddTask: () => void
}

const TONE = {
  green: {
    label: 'text-ring-green-label',
    solid: 'bg-ring-green',
    track: 'bg-ring-green/15',
    surface: 'bg-ring-green/10',
  },
  blue: {
    label: 'text-ring-blue-label',
    solid: 'bg-ring-blue',
    track: 'bg-ring-blue/15',
    surface: 'bg-ring-blue/10',
  },
} satisfies Record<GoalTone, Record<'label' | 'solid' | 'track' | 'surface', string>>

function deadlineText(view: GoalView): string {
  if (view.deadline === 'done') return ru.plan.goal.deadline.done
  if (view.deadline === 'none' || view.daysLeft === null) return ru.plan.goal.deadline.none
  if (view.daysLeft < 0) return ru.plan.goal.deadline.overdue(Math.abs(view.daysLeft))
  if (view.deadline === 'soon') return ru.plan.goal.deadline.soon(view.daysLeft)
  return ru.plan.goal.deadline.ok(view.daysLeft)
}

function nextStepLabel(view: GoalView): string {
  if (view.next?.kind === 'milestone') return view.next.milestone.title
  if (view.next?.kind === 'task') return view.next.task.title
  return ru.pathLayout.noNextStep
}

export function GoalCard({
  view,
  index,
  tone,
  expanded,
  onExpand,
  habit,
  skill,
  onEdit,
  onStatus,
  onOpenHabit,
  onOpenSkill,
  onOpenNext,
  onAddTask,
}: GoalCardProps) {
  const goal = view.goal
  const color = TONE[tone]
  const actions = [
    { id: 'edit', icon: Pencil, label: ru.plan.goal.editAction, onSelect: onEdit },
    ...(goal.status === 'active'
      ? [{ id: 'pause', icon: Snowflake, label: ru.plan.goal.status.paused, onSelect: () => onStatus('paused') }]
      : goal.status === 'paused'
        ? [{ id: 'resume', icon: RotateCcw, label: ru.plan.goal.reopen, onSelect: () => onStatus('active') }]
        : []),
  ]

  return (
    <Card padding={2} className="flex flex-col gap-1">
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={onExpand}
          aria-expanded={expanded}
          className="touch flex min-w-0 flex-1 items-start gap-1 text-left"
        >
          <span className={['mt-0.5 flex size-4 shrink-0 flex-col items-center text-caption font-semibold tabular-nums', color.label].join(' ')}>
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body font-semibold">{goal.title}</span>
            <span className="mt-0.5 flex items-start gap-0.5 text-caption text-label-secondary">
              <Icon icon={Sparkles} size={14} className={['mt-0.5 shrink-0', color.label].join(' ')} />
              <span>{goal.why || ru.plan.goal.whyLabel}</span>
            </span>
          </span>
          <Icon icon={ChevronDown} size={18} className={['mt-1 shrink-0 transition-transform', expanded ? 'rotate-180' : ''].join(' ')} />
        </button>
        <ActionMenu label={ru.today.tileMore(goal.title)} items={actions} />
      </div>

      <div className="ml-4 flex flex-col gap-0.5">
        <div
          role="progressbar"
          aria-label={`${ru.pathLayout.progress}: ${goal.title}`}
          aria-valuenow={Math.round(view.progress.ratio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className={['h-[var(--stride-progress-height)] overflow-hidden rounded-full', color.track].join(' ')}
        >
          <span
            className={['block h-full rounded-full transition-[width]', color.solid].join(' ')}
            style={{ width: `${Math.round(view.progress.ratio * 100)}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-0.5 text-caption text-label-secondary">
          <span className="font-medium text-label">
            {view.progress.hasPlan
              ? ru.plan.goal.progress(view.progress.done, view.progress.total)
              : ru.plan.goal.noPlan}
            {' · '}
            {ru.pathLayout.progressBasis}
          </span>
          <span className={['inline-flex items-center gap-0.5', color.label].join(' ')}>
            <Icon icon={Flag} size={14} />
            {goal.targetDate ? formatDate(goal.targetDate) : ru.plan.goal.deadline.none}
          </span>
        </div>
        <span className="text-caption text-label-secondary">{ru.plan.goal.status[goal.status]} · {deadlineText(view)}</span>
      </div>

      {expanded && (
        <div className="ml-4 mt-1 flex flex-col gap-1 border-t border-separator/40 pt-1">
          <p className={['text-tab-label font-semibold uppercase', color.label].join(' ')}>{ru.pathLayout.supporting}</p>
          {habit && (
            <button type="button" onClick={onOpenHabit} className="touch flex items-center gap-1 rounded-button bg-fill/50 p-1 text-left">
              <HabitIcon name={habit.icon} color={habit.color} size={36} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-caption font-semibold">{habit.title}</span>
                <span className="truncate text-tab-label text-label-secondary">{habit.progression[habit.level] ?? habit.mini}</span>
              </span>
              <span className="text-tab-label text-label-secondary">{ru.pathLayout.habit}</span>
            </button>
          )}
          {skill && (
            <button type="button" onClick={onOpenSkill} className="touch flex items-center gap-1 rounded-button bg-fill/50 p-1 text-left">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-button bg-ring-green/15 text-ring-green-label">
                <BookOpen size={18} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-caption font-semibold">{skill.skill.title}</span>
                <span className="truncate text-tab-label text-label-secondary">
                  {skill.stage
                    ? `${ru.skills.stageOf(skill.skill.currentStage + 1, skill.skill.stages.length)} · ${ru.skills.sessionsProgress(skill.done, skill.stage.targetSessions)}`
                    : ru.skills.finished}
                </span>
              </span>
              <span className="text-tab-label text-label-secondary">{ru.pathLayout.skill}</span>
            </button>
          )}
          {!habit && !skill && <p className="text-caption text-label-secondary">{ru.pathLayout.noLinks}</p>}
          <button
            type="button"
            onClick={onOpenNext}
            className={['touch flex items-center gap-1 rounded-button p-1 text-left', color.surface].join(' ')}
          >
            <span className={['flex size-8 shrink-0 items-center justify-center rounded-button bg-card', color.label].join(' ')}>
              <ArrowDownRight size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={['text-tab-label font-semibold uppercase', color.label].join(' ')}>{ru.pathLayout.nextStep}</span>
              <span className="truncate text-caption font-medium">{nextStepLabel(view)}</span>
            </span>
            <Icon icon={ArrowRight} size={18} className={['shrink-0', color.label].join(' ')} />
          </button>
          {goal.status !== 'done' && (
            <Button variant="secondary" className="w-full" onClick={onAddTask}>
              <Icon icon={Plus} size={18} />
              {ru.pathLayout.addTaskToGoal}
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
