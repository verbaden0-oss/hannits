import { ShieldCheck } from 'lucide-react'
import { ru } from '../../content/ru'
import { Card, Icon, SectionTitle } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import {
  NextStepTile,
  RhythmTile,
  SupportPlanTile,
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
      <div className="grid grid-cols-2 gap-1">
        <RhythmTile
          size="compact"
          view={view}
          flipped={rhythmFlipped}
          onToggleFlip={onToggleRhythm}
          onOpenMilestones={onOpenMilestones}
          onOpenSettings={onOpenSettings}
        />
        <NextStepTile
          size="compact"
          view={view}
          onAction={onRecommendationAction}
          onExplain={onExplainRecommendation}
          onAddStepTask={onAddRecommendationTask}
        />
        <SupportPlanTile
          wide
          size="compact"
          view={view}
          flipped={pillarsFlipped}
          onToggleFlip={onTogglePillars}
          onOpenFull={onOpenSupportPlan}
          onOpenSettings={onOpenSettings}
        />
      </div>
      {view.plan.enabled && view.resilience.totalDays > 0 && (
        <Card padding={1} className="mt-0.5 flex items-center gap-1 text-caption text-on-surface-muted">
          <Icon icon={ShieldCheck} size={14} className="shrink-0 text-success" />
          <span>
            {ru.coachAi.chat.therapy.resilienceLabel(
              view.resilience.cleanDays,
              view.resilience.totalDays,
              view.resilience.ratioPct,
            )}
          </span>
        </Card>
      )}
    </section>
  )
}
