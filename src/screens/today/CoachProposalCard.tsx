import { motion } from 'framer-motion'
import {
  Check,
  Eye,
  ListChecks,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import { Icon } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { BridgeAction, BridgeDomain, ChatSnapshotV2 } from '../../engine/coach'
import type { BridgeCreatedTarget } from '../../state/bridgeExecutor'

export interface ProposalState {
  status: 'idle' | 'busy' | 'done'
  undo?: () => Promise<void>
  target?: BridgeCreatedTarget
}

const DOMAIN_STYLE: Record<BridgeDomain, { icon: LucideIcon; tone: string }> = {
  today: { icon: Sparkles, tone: 'bg-accent/15 text-accent' },
  plan: { icon: ListChecks, tone: 'bg-warning/15 text-warning' },
  path: { icon: Target, tone: 'bg-ring-green/15 text-ring-green-label' },
  recovery: { icon: Shield, tone: 'bg-ring-blue/15 text-ring-blue-label' },
}

export function countPending(
  proposals: readonly { id: string }[] | undefined,
  states: Record<string, ProposalState>,
): number {
  if (!proposals) return 0
  let count = 0
  for (const proposal of proposals) {
    if (states[proposal.id]?.status !== 'done') count += 1
  }
  return count
}

function editDetails(action: BridgeAction, snapshot: ChatSnapshotV2): string[] {
  const fields = ru.coachAi.chat.editFields
  const values = ru.coachAi.chat.editValues
  const details: string[] = []
  const add = (label: string, value: string) => details.push(`${label}: ${value}`)
  const formatDay = (date: string | null) =>
    date ? formatDate(date, Number(date.slice(0, 4))) : values.noDate
  const formatTime = (time: string | null) => time ?? values.noTime
  const formatDays = (days: readonly number[]) => days.map((day) => ru.weekdaysShort[day - 1]).join(', ')

  if (action.kind === 'update_task') {
    const target = snapshot.tasks.find((task) => task.id === action.taskId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.date !== undefined) add(fields.date, formatDay(patch.date))
    if (patch.time !== undefined) add(fields.time, formatTime(patch.time))
    if (patch.durationMin !== undefined) add(fields.duration, patch.durationMin === null ? values.noDuration : values.minutes(patch.durationMin))
    if (patch.priority !== undefined) add(fields.priority, [values.highPriority, values.normalPriority, values.lowPriority][patch.priority - 1])
    if (patch.goalId !== undefined) {
      add(fields.goal, patch.goalId ? snapshot.goals.find((goal) => goal.id === patch.goalId)?.title ?? values.noGoal : values.noGoal)
    }
  } else if (action.kind === 'update_habit') {
    const target = snapshot.habits.find((habit) => habit.id === action.habitId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.time !== undefined) add(fields.time, formatTime(patch.time))
    if (patch.days !== undefined) add(fields.days, formatDays(patch.days))
    if (patch.anchor !== undefined) add(fields.anchor, patch.anchor ?? values.noAnchor)
    if (patch.level !== undefined) add(fields.level, values.level(patch.level + 1))
    if (patch.fallback !== undefined) add(fields.fallback, patch.fallback ?? values.noFallback)
    if (patch.obstacle !== undefined) add(fields.obstacle, patch.obstacle ?? values.noObstacle)
  } else if (action.kind === 'update_goal') {
    const target = snapshot.goals.find((goal) => goal.id === action.goalId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.why !== undefined) add(fields.why, patch.why ?? values.noWhy)
    if (patch.targetDate !== undefined) add(fields.date, formatDay(patch.targetDate))
  } else if (action.kind === 'update_skill') {
    const target = snapshot.skills.find((skill) => skill.id === action.skillId)?.title
    if (target) add(ru.coachAi.chat.editTarget, target)
    const patch = action.patch
    if (patch.title !== undefined) add(fields.title, patch.title)
    if (patch.goal !== undefined) add(fields.goal, patch.goal)
    if (patch.days !== undefined) add(fields.days, formatDays(patch.days))
    if (patch.minutesPerSession !== undefined) add(fields.minutes, values.minutes(patch.minutesPerSession))
    if (patch.stageWeeks !== undefined) add(fields.stageWeeks, values.weeks(patch.stageWeeks))
  } else if (action.kind === 'save_thought_record') {
    add(fields.thought, action.automaticThought)
    add(fields.balancedThought, action.balancedThought)
  } else if (action.kind === 'log_urge') {
    const score = action.intensityAfter != null ? `${action.intensity} -> ${action.intensityAfter}/10` : `${action.intensity}/10`
    add(fields.intensity, score)
    if (action.copingUsed) add(fields.outcome, action.copingUsed)
  } else if (action.kind === 'save_lapse_review') {
    if (action.breakPoint) add(fields.breakPoint, action.breakPoint)
    add(fields.nextTime, action.nextTime)
  } else if (action.kind === 'upsert_belief') {
    add(fields.belief, action.statement)
    if (action.reframe) add(fields.reframe, action.reframe)
  } else if (action.kind === 'create_experiment') {
    add(fields.hypothesis, action.hypothesis)
    add(fields.experimentAction, action.action)
  } else if (action.kind === 'update_coping_card') {
    if (action.patch.title) add(fields.title, action.patch.title)
    if (action.patch.action) add(fields.nextTime, action.patch.action)
  }
  return details
}

export interface ActionProposalCardProps {
  domain: BridgeDomain
  action: BridgeAction
  snapshot: ChatSnapshotV2
  title: string
  ctaLabel: string
  state: ProposalState
  onApply: () => void
  onUndo: () => void
  onInspect?: () => void
}

export function ActionProposalCard({
  domain,
  action,
  snapshot,
  title,
  ctaLabel,
  state,
  onApply,
  onUndo,
  onInspect,
}: ActionProposalCardProps) {
  const m = useMotion()
  const cfg = DOMAIN_STYLE[domain]
  const details = editDetails(action, snapshot)
  const isEdit = action.kind === 'update_task' || action.kind === 'update_habit' || action.kind === 'update_goal' || action.kind === 'update_skill'
  return (
    <motion.div
      variants={m.chipPop}
      initial="initial"
      animate="animate"
      transition={m.spring}
      className="surface flex w-full max-w-sm flex-col gap-1 rounded-card px-2 py-1 shadow-sm"
    >
      <div className="flex min-w-0 items-start gap-1">
        <span
          className={[
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
            cfg.tone,
          ].join(' ')}
        >
          <Icon icon={cfg.icon} size={12} />
        </span>
        <span className="min-w-0 flex-1 break-words text-caption font-semibold leading-tight text-label">
          {title}
        </span>
      </div>
      {details.length > 0 && (
        <p className="break-words text-caption leading-snug text-label-secondary">
          <span className="font-semibold">{ru.coachAi.chat.editDetails}: </span>
          {details.join(' · ')}
        </p>
      )}
      {state.status === 'done' ? (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-ring-green/15 px-1.5 py-0.5 text-tab-label font-semibold text-ring-green-label">
            <Icon icon={Check} size={12} />
            <span>{ru.coachAi.chat.applied}</span>
          </span>
          {(state.target || state.undo) && (
            <div className="flex shrink-0 items-center gap-1">
              {state.target && onInspect && (
                <motion.button
                  type="button"
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    onInspect()
                  }}
                  aria-label={ru.coachAi.chat.inspectAdded}
                  className="flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-accent/12 text-accent"
                >
                  <Icon icon={Eye} size={12} />
                </motion.button>
              )}
              {state.undo && (
                <motion.button
                  type="button"
                  whileTap={m.pressIcon.whileTap}
                  transition={m.spring}
                  onClick={() => {
                    haptic()
                    onUndo()
                  }}
                  aria-label={isEdit ? ru.coachAi.chat.undoEdit : ru.coachAi.chat.deleteAdded}
                  className="flex size-[var(--stride-touch)] items-center justify-center rounded-full bg-danger/10 text-danger"
                >
                  <Icon icon={isEdit ? RotateCcw : Trash2} size={12} />
                </motion.button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex justify-end pt-0.5">
          <motion.button
            type="button"
            disabled={state.status === 'busy'}
            whileTap={state.status === 'busy' ? undefined : m.press.whileTap}
            transition={m.spring}
            onClick={() => {
              haptic()
              onApply()
            }}
            className="inline-flex min-h-[var(--stride-touch)] min-w-[var(--stride-touch)] items-center justify-center rounded-full bg-accent px-3 py-1 text-tab-label font-medium text-on-accent shadow-sm disabled:opacity-40"
          >
            {state.status === 'busy' ? '…' : ctaLabel}
          </motion.button>
        </div>
      )}
    </motion.div>
  )
}
