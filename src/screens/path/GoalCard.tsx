import {
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Pencil,
  RotateCcw,
  Snowflake,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import type { Goal, Habit } from '../../db/types'
import { ActionMenu, Button, FlipTile, Icon, type ActionMenuItem, type ActionMenuQuickItem } from '../../design/components'
import type { GoalView } from '../../state/planView'
import type { SkillListRow } from '../../state/skillViews'
import { GoalRing } from './GoalRing'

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

/** Верхняя строка плитки: срок цели, а у цели на паузе — ещё и сама пауза. */
function termOf(view: GoalView): { icon: LucideIcon; text: string; tone: string } {
  const text = deadlineText(view)
  if (view.goal.status === 'paused') {
    const paused = ru.plan.goal.status.paused
    return { icon: Snowflake, text: view.goal.targetDate ? `${paused} · ${text}` : paused, tone: 'text-label-secondary' }
  }
  if (view.deadline === 'done') return { icon: Check, text, tone: 'text-success' }
  const tone = view.deadline === 'overdue' ? 'text-warning' : view.deadline === 'soon' ? 'text-accent' : 'text-label-secondary'
  return { icon: CalendarDays, text, tone }
}

function nextStepLabel(view: GoalView): string {
  if (view.next?.kind === 'milestone') return view.next.milestone.title
  if (view.next?.kind === 'task') return view.next.task.title
  return ru.pathLayout.noNextStep
}

/**
 * Плитка цели в разделе «Цели»: лицо — срок, кольцо прогресса и название, оборот — следующий шаг и опора.
 * Собрана на FlipTile, а не на EntityTile: кольцо стоит рядом с названием, и обе строки названия
 * помещаются даже при крупном шрифте.
 */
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
  const goal = view.goal
  const palette = TONE[tone]
  const isMuted = goal.status !== 'active'
  const term = termOf(view)
  const nextStep = nextStepLabel(view)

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

  const { done, total, hasPlan, ratio } = view.progress
  // Достигнутую цель без этапов уже незачем просить о плане.
  const meta = hasPlan ? ru.plan.goal.progress(done, total) : goal.status === 'done' ? null : ru.plan.goal.noPlan

  const linkLabel = habit
    ? habit.title
    : skill
      ? skill.skill.title
      : goal.why || ru.pathLayout.noLinks

  // Вся плитка — одна кнопка: содержимое видимой стороны скринридер получает из подписи.
  const progressLabel = hasPlan ? ru.path.goalRingLabel(Math.round(ratio * 100), done, total) : meta
  const faceLabel = expanded
    ? `${ru.pathLayout.nextStep}: ${nextStep}`
    : progressLabel
      ? `${progressLabel}. ${term.text}`
      : term.text

  return (
    <FlipTile
      wide={wide}
      muted={isMuted}
      flipped={expanded}
      color={palette.cssColor}
      label={`${goal.title}. ${faceLabel}`}
      onPress={onExpand}
      front={
        <>
          {/* Справа место под меню «…» */}
          <span className={['flex min-w-0 items-center gap-0.5 pr-5 text-caption font-semibold', term.tone].join(' ')}>
            <Icon icon={term.icon} size={14} className="shrink-0" />
            <span className="truncate tabular-nums">{term.text}</span>
          </span>
          <div className="mt-auto flex items-center gap-1.5">
            <GoalRing progress={view.progress} color={palette.cssColor} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="line-clamp-2 break-words text-body font-semibold">{goal.title}</span>
              {meta && <span className="truncate text-caption tabular-nums text-label-secondary">{meta}</span>}
            </div>
          </div>
        </>
      }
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
          <span className="mt-auto line-clamp-1 text-body font-semibold">{nextStep}</span>
          <div className="flex items-center justify-between gap-1">
            <span className="min-w-0 flex-1 truncate text-caption text-label-secondary">{linkLabel}</span>
            <Button
              size="small"
              variant="secondary"
              // Пока видно лицо, кнопка оборота не ловит ни касания, ни фокус.
              tabIndex={expanded ? 0 : -1}
              className={expanded ? '' : 'pointer-events-none'}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onOpenNext()
              }}
            >
              {view.next ? ru.path.openGoalStep : ru.path.actionEdit}
              <Icon icon={ChevronRight} size={14} />
            </Button>
          </div>
        </>
      }
      corner={<ActionMenu label={ru.today.tileMore(goal.title)} quickItems={quickItems} items={items} />}
    />
  )
}
