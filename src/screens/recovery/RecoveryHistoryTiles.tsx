import { Clock, ListChecks, NotebookPen, Waves } from 'lucide-react'
import type { RecoveryView } from '../../state/planView'
import { ru } from '../../content/ru'
import { EntityTile, Icon } from '../../design/components'
import { haptic } from '../../design/haptics'

export type RecoveryHistoryTab = 'urges' | 'thoughts' | 'reviews' | 'riskWindows'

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
