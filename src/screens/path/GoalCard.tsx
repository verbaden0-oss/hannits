import { motion } from 'framer-motion'
import {
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Pencil,
  RotateCcw,
  Snowflake,
  Target,
} from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import type { Goal, Habit } from '../../db/types'
import { EntityTile, Icon, type ActionMenuItem, type ActionMenuQuickItem } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import type { GoalView } from '../../state/planView'
import type { SkillListRow } from '../../state/skillViews'

export type GoalTone = 'green' | 'blue'

export interface GoalCardProps {
  view: GoalView
  tone: GoalTone
  expanded: boolean
  wide?: boolean
  onExpand: () => void
  habit: Habit | null
  skill: SkillListRow | null
  onEdit: () => void
  onStatus: (status: Goal['status']) => void
  onOpenHabit: () => void
  onOpenSkill: () => void
  onOpenNext: () => void
}

const TONE = {
  green: {
    cssColor: 'var(--color-ring-green)',
    badgeBg: 'bg-ring-green/15',
    badgeText: 'text-ring-green-label',
  },
  blue: {
    cssColor: 'var(--color-ring-blue)',
    badgeBg: 'bg-ring-blue/15',
    badgeText: 'text-ring-blue-label',
  },
} satisfies Record<GoalTone, Record<'cssColor' | 'badgeBg' | 'badgeText', string>>

function deadlineText(view: GoalView): string {
  if (view.deadline === 'done') return ru.plan.goal.deadline.done
  if (view.deadline === 'none' || view.daysLeft === null) {
    return view.goal.targetDate ? formatDate(view.goal.targetDate) : ru.plan.goal.deadline.none
  }
  if (view.daysLeft < 0) return ru.plan.goal.deadline.overdue(Math.abs(view.daysLeft))
  if (view.daysLeft <= 7) return ru.plan.goal.deadline.soon(view.daysLeft)
  return ru.plan.goal.deadline.ok(view.daysLeft)
}

function nextStepLabel(view: GoalView): string {
  if (view.next?.kind === 'milestone') return view.next.milestone.title
  if (view.next?.kind === 'task') return view.next.task.title
  return ru.pathLayout.noNextStep
}

/** Плитка цели на вкладке «Путь»: лицо — прогресс и срок, оборот — следующий шаг и опора. */
export function GoalCard({
  view,
  tone,
  expanded,
  wide = false,
  onExpand,
  habit,
  skill,
  onEdit,
  onStatus,
  onOpenHabit,
  onOpenSkill,
  onOpenNext,
}: GoalCardProps) {
  const m = useMotion()
  const goal = view.goal
  const palette = TONE[tone]
  const pct = Math.round(view.progress.ratio * 100)
  const isMuted = goal.status !== 'active'

  const quickItems: ActionMenuQuickItem[] = [
    { id: 'next', icon: ArrowRight, label: ru.pathLayout.nextStep, onSelect: onOpenNext },
    { id: 'edit', icon: Pencil, label: ru.plan.goal.editAction, onSelect: onEdit },
  ]

  const items: ActionMenuItem[] = []
  if (habit) {
    items.push({
      id: 'habit',
      icon: ArrowRight,
      label: `${ru.pathLayout.habit}: ${habit.title}`,
      onSelect: onOpenHabit,
    })
  }
  if (skill) {
    items.push({
      id: 'skill',
      icon: BookOpen,
      label: `${ru.pathLayout.skill}: ${skill.skill.title}`,
      onSelect: onOpenSkill,
    })
  }
  if (goal.status === 'active') {
    items.push({
      id: 'pause',
      icon: Snowflake,
      label: ru.plan.goal.status.paused,
      dividerBefore: items.length > 0,
      onSelect: () => onStatus('paused'),
    })
  } else if (goal.status === 'paused') {
    items.push({
      id: 'resume',
      icon: RotateCcw,
      label: ru.plan.goal.reopen,
      dividerBefore: items.length > 0,
      onSelect: () => onStatus('active'),
    })
  }

  const meta = view.progress.hasPlan
    ? ru.plan.goal.progress(view.progress.done, view.progress.total)
    : deadlineText(view)

  const linkLabel = habit
    ? habit.title
    : skill
      ? skill.skill.title
      : goal.why || ru.pathLayout.noLinks

  return (
    <EntityTile
      wide={wide}
      muted={isMuted}
      flipped={expanded}
      color={palette.cssColor}
      label={goal.title}
      onPress={onExpand}
      leading={
        <div className="flex w-full items-center justify-between gap-1">
          <span
            className={[
              'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
              palette.badgeBg,
              palette.badgeText,
            ].join(' ')}
          >
            <Icon icon={Target} size={20} />
          </span>
          <span className={['text-caption font-semibold tabular-nums', palette.badgeText].join(' ')}>
            {ru.path.goalProgressShort(pct)}
          </span>
        </div>
      }
      title={goal.title}
      meta={<span className="truncate">{meta}</span>}
      progress={view.progress.hasPlan ? view.progress.ratio : null}
      back={
        <>
          <div className="flex items-center gap-1 pr-5">
            <span
              className={[
                'flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full',
                palette.badgeBg,
                palette.badgeText,
              ].join(' ')}
            >
              <Icon icon={ArrowDownRight} size={20} />
            </span>
            <span className={['text-tab-label font-semibold uppercase', palette.badgeText].join(' ')}>
              {ru.pathLayout.nextStep}
            </span>
          </div>
          <span className="mt-auto line-clamp-1 text-body font-semibold">{nextStepLabel(view)}</span>
          <div className="flex items-center justify-between gap-1">
            <span className="min-w-0 flex-1 truncate text-caption text-label-secondary">{linkLabel}</span>
            <motion.button
              type="button"
              whileTap={m.pressIcon.whileTap}
              transition={m.spring}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                haptic()
                onOpenNext()
              }}
              className="inline-flex min-h-3.5 shrink-0 items-center gap-0.5 rounded-full bg-card px-1.5 py-0.5 text-caption font-semibold text-accent shadow-xs"
            >
              <span>{view.next ? ru.path.openGoalStep : ru.path.actionEdit}</span>
              <Icon icon={ChevronRight} size={14} />
            </motion.button>
          </div>
        </>
      }
      menu={{
        label: ru.today.tileMore(goal.title),
        quickItems,
        items,
      }}
    />
  )
}
