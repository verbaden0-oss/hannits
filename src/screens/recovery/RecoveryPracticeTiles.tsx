import {
  HeartHandshake,
  Brain,
  ListChecks,
  NotebookPen,
  Plus,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Waves,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { PracticeKey } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import {
  ActionMenu,
  EntityTile,
  FlipTile,
  Icon,
  type ActionMenuItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { cleanStart, type PracticeTileSummary } from '../../engine/recovery'
import type { RecoveryView } from '../../state/planView'

const PRACTICE_VISUAL: Record<PracticeKey, { icon: LucideIcon; color: string; badgeClass: string }> = {
  safety: { icon: ShieldCheck, color: 'var(--color-ring-blue)', badgeClass: 'bg-ring-blue/15 text-ring-blue-label' },
  halt: { icon: HeartHandshake, color: 'var(--color-ring-green)', badgeClass: 'bg-ring-green/15 text-ring-green-label' },
  urge: { icon: Waves, color: 'var(--color-ring-blue)', badgeClass: 'bg-ring-blue/15 text-ring-blue-label' },
  thought: { icon: NotebookPen, color: 'var(--color-accent)', badgeClass: 'bg-accent/15 text-accent' },
  lapse: { icon: ListChecks, color: 'var(--color-warning)', badgeClass: 'bg-warning/15 text-warning' },
  cognitiveDistortions: { icon: Brain, color: 'var(--color-accent)', badgeClass: 'bg-accent/15 text-accent' },
  casinoDeconstructor: { icon: Sparkles, color: 'var(--color-ring-red)', badgeClass: 'bg-ring-red/15 text-ring-red-label' },
  logicTrainer: { icon: Scale, color: 'var(--color-ring-green)', badgeClass: 'bg-ring-green/15 text-ring-green-label' },
}

export interface RhythmTileProps {
  view: RecoveryView
  flipped: boolean
  onToggleFlip: () => void
  onOpenMilestones: () => void
  onOpenSettings: () => void
}

/** Плитка ритма: лицо — активность за 7 дней и вехи опор; оборот — чистые дни и сэкономленная сумма. */
export function RhythmTile({
  view,
  flipped,
  onToggleFlip,
  onOpenMilestones,
  onOpenSettings,
}: RhythmTileProps) {
  const start = cleanStart(view.plan)
  const money = view.saved === null ? null : `${view.saved.toLocaleString('ru-RU')} ${view.plan.currency}`
  const progress =
    view.progress.totalMilestones > 0
      ? view.progress.completedMilestones / view.progress.totalMilestones
      : 0

  const front = (
    <>
      <div className="flex items-start pr-5">
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
          <Icon icon={ShieldCheck} size={20} />
        </span>
      </div>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{ru.plan.recovery.activity.weekTitle}</span>
      <span className="line-clamp-2 text-caption tabular-nums text-label-secondary">
        {ru.plan.recovery.tile.rhythmMeta(
          view.progress.activeDaysLast7Days,
          view.progress.completedMilestones,
          view.progress.totalMilestones,
        )}
      </span>
      <span className="mt-0.5 h-[var(--stride-progress-height)] w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
        <span
          className="block h-full rounded-full bg-ring-green"
          style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        />
      </span>
    </>
  )

  const back = (
    <>
      <span className="text-caption font-semibold uppercase tracking-wide text-ring-green-label">
        {ru.plan.recovery.cleanTitle}
      </span>
      <span className="mt-auto text-title font-bold tabular-nums">{ru.plan.recovery.cleanDays(view.days)}</span>
      <span className="line-clamp-2 text-caption tabular-nums text-label-secondary">
        {money ? money : start ? ru.plan.recovery.cleanSince(formatDate(start)) : ru.plan.recovery.cleanBest(view.best)}
      </span>
    </>
  )
  const items: ActionMenuItem[] = [
    { id: 'milestones', icon: ListChecks, label: ru.plan.recovery.tile.rhythmOpenMilestones, onSelect: onOpenMilestones },
    { id: 'settings', icon: Settings, label: ru.plan.recovery.editPlan, onSelect: onOpenSettings },
  ]

  return (
    <FlipTile
      flipped={flipped}
      color="var(--color-ring-green)"
      label={`${ru.plan.recovery.activity.weekTitle}. ${ru.plan.recovery.cleanDays(view.days)}`}
      onPress={() => {
        haptic()
        onToggleFlip()
      }}
      front={front}
      back={back}
      corner={<ActionMenu label={ru.today.tileMore(ru.plan.recovery.tile.rhythmMore)} items={items} />}
    />
  )
}

export interface PracticeTileProps {
  summary: PracticeTileSummary
  onOpen: () => void
  onAddTask: () => void
}

/** Плитка практики: переворачивается на «Сделано», если выполнена сегодня. */
export function PracticeTile({ summary, onOpen, onAddTask }: PracticeTileProps) {
  const visual = PRACTICE_VISUAL[summary.key]
  const title = ru.plan.recovery.practice[summary.key].title
  const metaText = summary.doneToday
    ? ru.plan.recovery.tile.doneToday
    : summary.daysAgo !== null
      ? ru.plan.recovery.tile.daysAgo(summary.daysAgo)
      : ru.plan.recovery.tile.neverDone
  const items: ActionMenuItem[] = [
    { id: 'open', icon: visual.icon, label: ru.plan.recovery.tile.openPractice, onSelect: onOpen },
    { id: 'task', icon: Plus, label: ru.plan.recovery.tile.addAsTask, onSelect: onAddTask },
  ]

  return (
    <EntityTile
      flipped={summary.doneToday}
      color={visual.color}
      label={`${title}. ${metaText}`}
      leading={
        <span className={['flex size-[var(--stride-list-icon)] items-center justify-center rounded-full', visual.badgeClass].join(' ')}>
          <Icon icon={visual.icon} size={20} />
        </span>
      }
      title={title}
      meta={<span className="truncate">{metaText}</span>}
      doneMeta={<span className="truncate">{ru.plan.recovery.tile.doneTodayMeta(summary.count)}</span>}
      onPress={() => {
        haptic()
        onOpen()
      }}
      menu={{ label: ru.today.tileMore(title), items }}
    />
  )
}

/** Число и слово в ряд: сколько причин и барьеров записано. */
function PillarStat({ value, word }: { value: number; word: string }) {
  return (
    <span className="flex items-baseline gap-0.5 rounded-button bg-inset px-1 py-0.5">
      <span className="text-body font-bold tabular-nums">{value}</span>
      <span className="text-caption text-label-secondary">{word}</span>
    </span>
  )
}

export interface SupportPlanTileProps {
  view: RecoveryView
  flipped: boolean
  onToggleFlip: () => void
  onOpenFull: () => void
  onOpenSettings: () => void
}

/** Широкая плитка личного плана опоры с переворотом на ценности. */
export function SupportPlanTile({
  view,
  flipped,
  onToggleFlip,
  onOpenFull,
  onOpenSettings,
}: SupportPlanTileProps) {
  const { pillars, plan } = view
  const metaText = pillars.total > 0
    ? ru.plan.recovery.tile.pillarsMeta(pillars.values, pillars.barriers)
    : ru.plan.recovery.tile.pillarsEmpty
  const front = (
    <>
      <div className="flex items-center gap-1 pr-5">
        <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Sparkles} size={20} />
        </span>
        <span className="line-clamp-2 text-body font-semibold">{ru.plan.recovery.supportPlanTitle}</span>
      </div>
      {pillars.total > 0 ? (
        <div className="mt-auto grid grid-cols-2 gap-1">
          <PillarStat value={pillars.values} word={ru.plan.recovery.tile.pillarsValues(pillars.values)} />
          <PillarStat value={pillars.barriers} word={ru.plan.recovery.tile.pillarsBarriers(pillars.barriers)} />
        </div>
      ) : (
        <span className="mt-auto line-clamp-2 text-caption text-label-secondary">{ru.plan.recovery.supportPlanHint}</span>
      )}
    </>
  )
  const back = (
    <>
      <span className="text-caption font-semibold uppercase tracking-wide text-accent">{ru.plan.recovery.valuesTitle}</span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">
        {plan.values.length > 0 ? plan.values.slice(0, 2).join(' · ') : ru.plan.recovery.valuesHint}
      </span>
      <span className="truncate text-caption text-label-secondary">{metaText}</span>
    </>
  )
  const items: ActionMenuItem[] = [
    { id: 'open', icon: Sparkles, label: ru.plan.recovery.tile.pillarsViewAll, onSelect: onOpenFull },
    { id: 'edit', icon: Settings, label: ru.plan.recovery.editPlan, onSelect: onOpenSettings },
  ]

  return (
    <FlipTile
      size="compact"
      flipped={flipped}
      color="var(--color-accent)"
      label={`${ru.plan.recovery.supportPlanTitle}. ${metaText}`}
      onPress={() => {
        haptic()
        onToggleFlip()
      }}
      front={front}
      back={back}
      corner={<ActionMenu label={ru.today.tileMore(ru.plan.recovery.tile.pillarsMore)} items={items} />}
    />
  )
}
