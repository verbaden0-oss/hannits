import { ru } from '../../content/ru'
import { SectionTitle } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import { HistoryTileGrid, type RecoveryHistoryTab } from './RecoveryTiles'

export interface RecoveryHistorySectionProps {
  view: RecoveryView
  onOpenTab: (tab: RecoveryHistoryTab) => void
}

/** Compact history entry points for urges, thoughts, reviews, and risk windows. */
export function RecoveryHistorySection({ view, onOpenTab }: RecoveryHistorySectionProps) {
  return (
    <section className="flex flex-col gap-1" aria-labelledby="recovery-history-heading">
      <SectionTitle>
        <span id="recovery-history-heading">{ru.plan.recovery.historyTitle}</span>
      </SectionTitle>
      <HistoryTileGrid view={view} onOpenTab={onOpenTab} />
    </section>
  )
}
