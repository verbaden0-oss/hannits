import {
  Clock,
  Compass,
  HeartHandshake,
  HelpCircle,
  LifeBuoy,
  ListChecks,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CopingCard, PracticeKey } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import {
  ActionMenu,
  EntityTile,
  FlipTile,
  HabitIcon,
  Icon,
  habitColor,
  type ActionMenuItem,
} from '../../design/components'
import { haptic } from '../../design/haptics'
import { cleanStart, type PracticeTileSummary } from '../../engine/recovery'
import { requestTileAdvice } from '../../state/coachTileAdvice'
import type { RecoveryView } from '../../state/planView'

export type RecoveryHistoryTab = 'urges' | 'thoughts' | 'reviews' | 'riskWindows'

const PRACTICE_VISUAL: Record<PracticeKey, { icon: LucideIcon; color: string; badgeClass: string }> = {
  safety: { icon: ShieldCheck, color: 'var(--color-ring-blue)', badgeClass: 'bg-ring-blue/15 text-ring-blue-label' },
  halt: { icon: HeartHandshake, color: 'var(--color-ring-green)', badgeClass: 'bg-ring-green/15 text-ring-green-label' },
  urge: { icon: Waves, color: 'var(--color-ring-blue)', badgeClass: 'bg-ring-blue/15 text-ring-blue-label' },
  thought: { icon: NotebookPen, color: 'var(--color-accent)', badgeClass: 'bg-accent/15 text-accent' },
  lapse: { icon: ListChecks, color: 'var(--color-warning)', badgeClass: 'bg-warning/15 text-warning' },
}

export interface SosTileProps {
  supportPhone?: string | null
  supportName?: string | null
  size?: 'default' | 'compact' | 'mini'
  onOpenSos: () => void
  onRecordUrge?: () => void
  onOpenSettings?: () => void
}

/** Широкая плитка SOS — всегда первая, 1 тап открывает «Серфинг тяги». */
export function SosTile({
  supportPhone,
  supportName,
  size = 'mini',
  onOpenSos,
  onRecordUrge,
  onOpenSettings,
}: SosTileProps) {
  const items: ActionMenuItem[] = []
  if (onRecordUrge) {
    items.push({ id: 'urge', icon: Waves, label: ru.plan.recovery.tile.sosRecordUrge, onSelect: onRecordUrge })
  }
  if (supportPhone && supportName) {
    items.push({
      id: 'call',
      icon: Phone,
      label: ru.plan.recovery.tile.sosCallContact(supportName),
      onSelect: () => {
        window.location.href = `tel:${supportPhone}`
      },
    })
  }
  if (onOpenSettings) {
    items.push({ id: 'settings', icon: Settings, label: ru.plan.recovery.editPlan, onSelect: onOpenSettings })
  }

  return (
    <EntityTile
      flipped={false}
      wide
      size={size}
      color="var(--color-ring-blue)"
      label={`${ru.plan.recovery.sosTitle}. ${ru.plan.recovery.sosHint}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
          <Icon icon={Waves} size={20} />
        </span>
      }
      title={ru.plan.recovery.sosTitle}
      meta={<span className="truncate text-ring-blue-label">{ru.plan.recovery.tile.sosMeta}</span>}
      onPress={() => {
        haptic()
        onOpenSos()
      }}
      menu={items.length > 0 ? { label: ru.today.tileMore(ru.plan.recovery.sosTitle), items } : undefined}
    />
  )
}

export interface EnableRecoveryTileProps {
  onEnable: () => void
}

/** Широкая плитка включения личного плана поддержки (когда трекер ещё не активирован). */
export function EnableRecoveryTile({ onEnable }: EnableRecoveryTileProps) {
  return (
    <EntityTile
      flipped={false}
      wide
      color="var(--color-accent)"
      label={`${ru.plan.recovery.enableTitle}. ${ru.plan.recovery.enable}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={LifeBuoy} size={20} />
        </span>
      }
      title={ru.plan.recovery.enable}
      meta={<span className="truncate">{ru.plan.recovery.tile.enableTileMeta}</span>}
      onPress={() => {
        haptic()
        onEnable()
      }}
    />
  )
}

export interface RhythmTileProps {
  view: RecoveryView
  flipped: boolean
  size?: 'default' | 'compact' | 'mini'
  onToggleFlip: () => void
  onOpenMilestones: () => void
  onOpenSettings: () => void
}

/** Плитка ритма: лицо — активность за 7 дней и вехи опор; оборот — чистые дни и сэкономленная сумма. */
export function RhythmTile({
  view,
  flipped,
  size = 'compact',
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
      <span className="mt-auto truncate text-body font-semibold">{ru.plan.recovery.activity.weekTitle}</span>
      <span className="truncate text-caption tabular-nums text-label-secondary">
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
      <span className="truncate text-caption tabular-nums text-label-secondary">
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
      size={size}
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

export interface NextStepTileProps {
  view: RecoveryView
  size?: 'default' | 'compact' | 'mini'
  onAction: () => void
  onExplain: () => void
  onAddStepTask?: () => void
}

/** Плитка динамической рекомендации движка восстановления. */
export function NextStepTile({ view, size = 'compact', onAction, onExplain, onAddStepTask }: NextStepTileProps) {
  const { key } = view.recommendation
  const title = ru.plan.recovery.recommendation.title[key]
  const actionText = ru.plan.recovery.recommendation.action[key]

  const items: ActionMenuItem[] = [
    { id: 'why', icon: HelpCircle, label: ru.plan.recovery.tile.nextStepWhy, onSelect: onExplain },
  ]
  if (onAddStepTask) {
    items.push({ id: 'add-task', icon: Plus, label: ru.plan.recovery.tile.nextStepAddTask, onSelect: onAddStepTask })
  }

  return (
    <EntityTile
      flipped={false}
      size={size}
      color="var(--color-accent)"
      label={`${title}. ${actionText}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Compass} size={20} />
        </span>
      }
      title={title}
      meta={<span className="truncate text-accent">{actionText}</span>}
      onPress={() => {
        haptic()
        onAction()
      }}
      menu={{ label: ru.today.tileMore(ru.plan.recovery.tile.nextStepMore), items }}
    />
  )
}

export interface PracticeTileProps {
  summary: PracticeTileSummary
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onOpen: () => void
  onAddTask: () => void
}

/** Плитка практики: переворачивается на «Сделано», если выполнена сегодня. */
export function PracticeTile({ summary, wide = false, size = 'compact', onOpen, onAddTask }: PracticeTileProps) {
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
      wide={wide}
      size={size}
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

export interface SupportPlanTileProps {
  view: RecoveryView
  flipped: boolean
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onToggleFlip: () => void
  onOpenFull: () => void
  onOpenSettings: () => void
}

/** Плитка личного плана опоры с переворотом на ценности. */
export function SupportPlanTile({
  view,
  flipped,
  wide = false,
  size = 'compact',
  onToggleFlip,
  onOpenFull,
  onOpenSettings,
}: SupportPlanTileProps) {
  const { pillars, plan } = view
  const metaText =
    pillars.total > 0
      ? ru.plan.recovery.tile.pillarsMeta(pillars.values, pillars.barriers)
      : ru.plan.recovery.tile.pillarsEmpty

  const front = (
    <>
      <div className="flex items-start pr-5">
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Sparkles} size={20} />
        </span>
      </div>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{ru.plan.recovery.supportPlanTitle}</span>
      <span className="truncate text-caption text-label-secondary">{metaText}</span>
    </>
  )

  const back = (
    <>
      <span className="text-caption font-semibold uppercase tracking-wide text-accent">{ru.plan.recovery.valuesTitle}</span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">
        {plan.values.length > 0 ? plan.values.slice(0, 2).join(' · ') : ru.plan.recovery.supportPlanHint}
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
      wide={wide}
      size={size}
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

export interface HistoryTileGridProps {
  view: RecoveryView
  onOpenTab: (tab: RecoveryHistoryTab) => void
}

/** Плиточная сводка истории и наблюдений (симметричная сетка 2×2). */
export function HistoryTileGrid({ view, onOpenTab }: HistoryTileGridProps) {
  const avgStr = String(view.patterns.average).replace('.', ',')
  const urgesMeta = ru.plan.recovery.tile.historyUrgesMeta(view.urges.length, avgStr)
  const thoughtsMeta = ru.plan.recovery.tile.historyThoughtsMeta(view.thoughts.length)
  const reviewsMeta = ru.plan.recovery.tile.historyReviewsMeta(view.reviews.length)
  const topRisk = view.riskWindows[0]
  const riskMeta = topRisk
    ? ru.plan.recovery.tile.historyRiskSlot(ru.weekdaysShort[topRisk.weekday - 1], topRisk.startHour, topRisk.endHour)
    : ru.plan.recovery.tile.historyRiskEmpty

  return (
    <div className="grid grid-cols-2 gap-1">
      <EntityTile
        size="compact"
        flipped={false}
        color="var(--color-ring-blue)"
        label={`${ru.plan.recovery.tile.historyUrgesTitle}. ${urgesMeta}`}
        leading={
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
            <Icon icon={Waves} size={20} />
          </span>
        }
        title={ru.plan.recovery.tile.historyUrgesTitle}
        meta={<span className="truncate tabular-nums">{urgesMeta}</span>}
        onPress={() => {
          haptic()
          onOpenTab('urges')
        }}
      />
      <EntityTile
        size="compact"
        flipped={false}
        color="var(--color-accent)"
        label={`${ru.plan.recovery.tile.historyThoughtsTitle}. ${thoughtsMeta}`}
        leading={
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
            <Icon icon={NotebookPen} size={20} />
          </span>
        }
        title={ru.plan.recovery.tile.historyThoughtsTitle}
        meta={<span className="truncate tabular-nums">{thoughtsMeta}</span>}
        onPress={() => {
          haptic()
          onOpenTab('thoughts')
        }}
      />
      <EntityTile
        size="compact"
        flipped={false}
        color="var(--color-warning)"
        label={`${ru.plan.recovery.tile.historyReviewsTitle}. ${reviewsMeta}`}
        leading={
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning/15 text-warning">
            <Icon icon={ListChecks} size={20} />
          </span>
        }
        title={ru.plan.recovery.tile.historyReviewsTitle}
        meta={<span className="truncate tabular-nums">{reviewsMeta}</span>}
        onPress={() => {
          haptic()
          onOpenTab('reviews')
        }}
      />
      <EntityTile
        size="compact"
        flipped={false}
        color="var(--color-ring-red)"
        label={`${ru.plan.recovery.tile.historyRiskTitle}. ${riskMeta}`}
        leading={
          <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
            <Icon icon={Clock} size={20} />
          </span>
        }
        title={ru.plan.recovery.tile.historyRiskTitle}
        meta={<span className="truncate tabular-nums">{riskMeta}</span>}
        onPress={() => {
          haptic()
          onOpenTab('riskWindows')
        }}
      />
    </div>
  )
}

export interface CopingHubTileProps {
  count: number
  onOpenHub: () => void
  onCreateNew: () => void
}

/** Компактная плитка-хаб «Coping-карты» на главном экране Опоры. */
export function CopingHubTile({ count, onOpenHub, onCreateNew }: CopingHubTileProps) {
  const metaText = ru.plan.recovery.coping.hubMeta(count)
  const items: ActionMenuItem[] = [
    { id: 'open', icon: ShieldCheck, label: ru.plan.recovery.coping.hubOpenAll, onSelect: onOpenHub },
    { id: 'create', icon: Plus, label: ru.plan.recovery.coping.addTileTitle, onSelect: onCreateNew },
  ]

  return (
    <EntityTile
      size="compact"
      flipped={false}
      color="var(--color-ring-green)"
      label={`${ru.plan.recovery.coping.hubTitle}. ${metaText}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
          <Icon icon={ShieldCheck} size={20} />
        </span>
      }
      title={ru.plan.recovery.coping.hubTitle}
      meta={<span className="truncate text-ring-green-label">{metaText}</span>}
      onPress={() => {
        haptic()
        onOpenHub()
      }}
      menu={{ label: ru.today.tileMore(ru.plan.recovery.coping.hubTitle), items }}
    />
  )
}

export interface CopingCardTileProps {
  card: CopingCard
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Плитка Coping-карты в стиле привычек: тап открывает карту, «…» — правка или удаление. */
export function CopingCardTile({ card, wide = false, size = 'compact', onOpen, onEdit, onDelete }: CopingCardTileProps) {
  const items: ActionMenuItem[] = [
    { id: 'open', icon: ShieldCheck, label: ru.plan.recovery.coping.openAction, onSelect: onOpen },
    { id: 'edit', icon: Pencil, label: ru.plan.recovery.coping.editAction, onSelect: onEdit },
    { id: 'delete', icon: Trash2, label: ru.plan.recovery.coping.deleteAction, danger: true, dividerBefore: true, onSelect: onDelete },
  ]
  const preview = card.thought || card.trigger
  const advice = {
    fullText: `${card.title}: ${card.thought || card.trigger}`,
    advice: card.action,
    discussPrompt: ru.plan.recovery.coping.coachAdviceDiscussSeed(card.title),
  }
  const adviceTarget = {
    id: card.id,
    kind: 'coping' as const,
    title: card.title,
    details: { action: card.action },
  }

  return (
    <EntityTile
      wide={wide}
      size={size}
      flipped={false}
      color={habitColor(card.color)}
      advice={advice}
      requestAdvice={() => requestTileAdvice(adviceTarget)}
      requestAdviceKey={JSON.stringify(adviceTarget)}
      label={`${card.title}. ${preview}`}
      leading={<HabitIcon name={card.icon} color={card.color} />}
      title={card.title}
      meta={
        <span className="flex min-w-0 items-center gap-0.5 truncate">
          {card.source === 'coach' && <Icon icon={Sparkles} size={12} className="shrink-0 text-accent" />}
          <span className="truncate">{preview}</span>
        </span>
      }
      onPress={() => {
        haptic()
        onOpen()
      }}
      menu={{ label: ru.today.tileMore(card.title), items }}
    />
  )
}

export interface AddCopingTileProps {
  wide?: boolean
  size?: 'default' | 'compact' | 'mini'
  onPress: () => void
}

/** Плитка добавления новой Coping-карты. */
export function AddCopingTile({ wide = false, size = 'mini', onPress }: AddCopingTileProps) {
  return (
    <EntityTile
      wide={wide}
      size={size}
      muted
      flipped={false}
      color="var(--color-accent)"
      label={`${ru.plan.recovery.coping.addTileTitle}. ${ru.plan.recovery.coping.addTileMeta}`}
      leading={
        <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-accent/15 text-accent">
          <Icon icon={Plus} size={20} />
        </span>
      }
      title={ru.plan.recovery.coping.addTileTitle}
      meta={<span className="truncate text-accent">{ru.plan.recovery.coping.addTileMeta}</span>}
      onPress={() => {
        haptic()
        onPress()
      }}
    />
  )
}
