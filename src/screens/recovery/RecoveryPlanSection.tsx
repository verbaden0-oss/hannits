import { ru } from '../../content/ru'
import { SectionTitle } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import {
  NextStepTile,
  RhythmTile,
  SupportPlanTile,
  TileGrid,
} from './RecoveryTiles'

export interface RecoveryPlanSectionProps {
  view: RecoveryView
  rhythmFlipped: boolean
  pillarsFlipped: boolean
  onToggleRhythm: () => void
  onOpenMilestones: () => void
  onOpenSettings: () => void
  onRecommendationAction: () => void
  onExplainRecommendation: () => void
  onAddRecommendationTask?: () => void
  onTogglePillars: () => void
  onOpenSupportPlan: () => void
}

/** Progress, next step, and support-plan tiles; state stays in RecoveryScreen. */
export function RecoveryPlanSection({
  view,
  rhythmFlipped,
  pillarsFlipped,
  onToggleRhythm,
  onOpenMilestones,
  onOpenSettings,
  onRecommendationAction,
  onExplainRecommendation,
  onAddRecommendationTask,
  onTogglePillars,
  onOpenSupportPlan,
}: RecoveryPlanSectionProps) {
  return (
    <section className="flex flex-col gap-1" aria-labelledby="recovery-rhythm-heading">
      <SectionTitle>
        <span id="recovery-rhythm-heading">{ru.plan.recovery.tile.rhythmPlanTitle}</span>
      </SectionTitle>
      <TileGrid>
        <RhythmTile
          view={view}
          flipped={rhythmFlipped}
          onToggleFlip={onToggleRhythm}
          onOpenMilestones={onOpenMilestones}
          onOpenSettings={onOpenSettings}
        />
        <NextStepTile
          view={view}
          onAction={onRecommendationAction}
          onExplain={onExplainRecommendation}
          onAddStepTask={onAddRecommendationTask}
        />
      </TileGrid>
      {/* На обороте — ценности словами, в половину ширины они не поместятся */}
      <SupportPlanTile
        view={view}
        flipped={pillarsFlipped}
        onToggleFlip={onTogglePillars}
        onOpenFull={onOpenSupportPlan}
        onOpenSettings={onOpenSettings}
      />
    </section>
  )
}
