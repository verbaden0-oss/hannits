import { Check } from 'lucide-react'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Icon, Sheet } from '../../design/components'
import type { RecoveryView } from '../../state/planView'
import type { RecoveryHistoryTab } from './RecoveryTiles'

export interface RecoveryDetailSheetsProps {
  view: RecoveryView
  milestonesOpen: boolean
  whyStepOpen: boolean
  supportPlanOpen: boolean
  historyTab: RecoveryHistoryTab | null
  onCloseMilestones: () => void
  onCloseWhyStep: () => void
  onRecommendationAction: () => void
  onCloseSupportPlan: () => void
  onEditPlan: () => void
  onHistoryTabChange: (tab: RecoveryHistoryTab | null) => void
  onPrepareSafety: () => void
}

function Chips({ items }: { items: readonly string[] }) {
  return (
    <div className="mt-0.5 flex flex-wrap gap-0.5">
      {items.map((item, i) => (
        <span key={`${item}-${i}`} className="rounded-full bg-fill px-1.5 py-0.5 text-caption font-medium text-label">
          {item}
        </span>
      ))}
    </div>
  )
}

export function RecoveryDetailSheets({
  view,
  milestonesOpen,
  whyStepOpen,
  supportPlanOpen,
  historyTab,
  onCloseMilestones,
  onCloseWhyStep,
  onRecommendationAction,
  onCloseSupportPlan,
  onEditPlan,
  onHistoryTabChange,
  onPrepareSafety,
}: RecoveryDetailSheetsProps) {
  const nextMilestone = view.progress.milestones.find(({ complete }) => !complete)
  const latestReviews = [...view.reviews].reverse().slice(0, 6)
  const latestThoughts = [...view.thoughts].reverse().slice(0, 6)

  return (
    <>
      <Sheet open={milestonesOpen} onClose={onCloseMilestones} label={ru.plan.recovery.activity.title}>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-title font-bold">{ru.plan.recovery.activity.title}</h2>
          <p className="text-caption text-label-secondary">
            {ru.plan.recovery.activity.summary(view.progress.completedMilestones, view.progress.totalMilestones)}
          </p>
          <div className="rounded-card bg-background px-1.5 py-1">
            <p className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.activity.nextLabel}</p>
            <p className="text-body">
              {nextMilestone ? ru.plan.recovery.activity.milestones[nextMilestone.key] : ru.plan.recovery.activity.allComplete}
            </p>
          </div>
          <Card padding={1} className="bg-background">
            <ul className="flex flex-col">
              {view.progress.milestones.map(({ key, complete }, index) => (
                <li
                  key={key}
                  className={[
                    'flex min-h-[var(--stride-touch)] items-center gap-1 px-1 py-0.5',
                    index > 0 ? 'row-separator-icon' : '',
                  ].join(' ')}
                >
                  <span
                    className={
                      complete
                        ? 'flex size-6 shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label'
                        : 'flex size-6 shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary'
                    }
                  >
                    {complete ? <Icon icon={Check} size={15} /> : <span aria-hidden="true" className="size-1.5 rounded-full bg-label-secondary" />}
                  </span>
                  <span className="min-w-0 flex-1 text-body">{ru.plan.recovery.activity.milestones[key]}</span>
                  <span className="shrink-0 text-caption text-label-secondary">
                    {complete ? ru.plan.recovery.activity.done : ru.plan.recovery.activity.notYet}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Sheet>

      <Sheet open={whyStepOpen} onClose={onCloseWhyStep} label={ru.plan.recovery.recommendation.eyebrow}>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold uppercase tracking-wide text-accent">{ru.plan.recovery.recommendation.eyebrow}</span>
          <h2 className="text-title font-bold">{ru.plan.recovery.recommendation.title[view.recommendation.key]}</h2>
          <p className="text-body text-label-secondary">
            {ru.plan.recovery.recommendation.basis[view.recommendation.key](
              view.recommendation.observations,
              view.recommendation.nextStep,
            )}
          </p>
          <Button
            className="w-full"
            onClick={() => {
              onCloseWhyStep()
              onRecommendationAction()
            }}
          >
            {ru.plan.recovery.recommendation.action[view.recommendation.key]}
          </Button>
        </div>
      </Sheet>

      <Sheet open={supportPlanOpen} onClose={onCloseSupportPlan} label={ru.plan.recovery.supportPlanTitle}>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-title font-bold">{ru.plan.recovery.supportPlanTitle}</h2>
          <div>
            <h3 className="text-body font-semibold">{ru.plan.recovery.valuesTitle}</h3>
            {view.plan.values.length > 0 ? <Chips items={view.plan.values} /> : <p className="text-caption text-label-secondary">{ru.plan.recovery.valuesHint}</p>}
          </div>
          {view.plan.warningSigns.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.warningTitle}</h3>
              <Chips items={view.plan.warningSigns} />
            </div>
          )}
          {view.plan.triggers.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.triggersTitle}</h3>
              <Chips items={view.plan.triggers} />
            </div>
          )}
          {view.plan.barriers.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.barriersTitle}</h3>
              <Chips items={view.plan.barriers} />
            </div>
          )}
          <Button variant="secondary" className="w-full" onClick={onEditPlan}>
            {ru.plan.recovery.editPlan}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={historyTab !== null}
        onClose={() => onHistoryTabChange(null)}
        label={
          historyTab === 'urges'
            ? ru.plan.recovery.urgeTitle
            : historyTab === 'thoughts'
              ? ru.plan.recovery.thoughtsTitle
              : historyTab === 'riskWindows'
                ? ru.plan.recovery.tile.historyRiskTitle
                : ru.plan.recovery.reviewsTitle
        }
      >
        {historyTab === 'urges' && (
          <div className="flex flex-col gap-1">
            <h2 className="text-title font-bold">{ru.plan.recovery.urgeTitle}</h2>
            {view.urges.length === 0 ? (
              <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeEmpty}</p>
            ) : (
              <>
                <p className="text-caption text-label-secondary">
                  {ru.plan.recovery.urgeCount(view.patterns.total)} · {ru.plan.recovery.urgeAverage(String(view.patterns.average).replace('.', ','))}
                </p>
                <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeHigh(view.highUrges)}</p>
                <Card padding={1} className="bg-background">
                  <ul className="flex flex-col">
                    {view.urges.slice(0, 8).map((entry, index) => (
                      <li key={`${entry.date}-${entry.urge}-${index}`} className={['flex flex-wrap items-center gap-x-1 gap-y-0.5 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                        <span className="min-w-0 flex-1 break-words text-body">{entry.urge}</span>
                        <span className="shrink-0 text-caption tabular-nums text-label-secondary">{entry.intensity}/10</span>
                        <span className="shrink-0 text-caption text-label-secondary">{formatDate(entry.date)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </>
            )}
          </div>
        )}

        {historyTab === 'thoughts' && (
          <div className="flex flex-col gap-1">
            <h2 className="text-title font-bold">{ru.plan.recovery.thoughtsTitle}</h2>
            {latestThoughts.length === 0 ? (
              <p className="text-caption text-label-secondary">{ru.plan.recovery.thoughtsEmpty}</p>
            ) : (
              <Card padding={1} className="bg-background">
                <ul className="flex flex-col">
                  {latestThoughts.map((thought, index) => (
                    <li key={thought.id} className={['flex flex-col gap-0.5 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                      <span className="text-caption text-label-secondary">{formatDate(thought.date)}</span>
                      <span className="break-words text-body font-semibold">
                        {thought.automaticThought || thought.situation || ru.plan.recovery.tile.thoughtFallbackTitle}
                      </span>
                      {thought.balancedThought && (
                        <span className="break-words text-caption text-label-secondary">{thought.balancedThought}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        {historyTab === 'reviews' && (
          <div className="flex flex-col gap-1">
            <h2 className="text-title font-bold">{ru.plan.recovery.reviewsTitle}</h2>
            {latestReviews.length === 0 ? (
              <p className="text-caption text-label-secondary">{ru.plan.recovery.reviewsEmpty}</p>
            ) : (
              <Card padding={1} className="bg-background">
                <ul className="flex flex-col">
                  {latestReviews.map((review, index) => (
                    <li key={review.id} className={['flex flex-col gap-0.5 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                      <span className="text-caption text-label-secondary">{formatDate(review.date)}</span>
                      <span className="break-words text-body">{review.whatHappened}</span>
                      {review.nextTime && (
                        <span className="break-words text-caption text-label-secondary">{review.nextTime}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        {historyTab === 'riskWindows' && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-title font-bold">{ru.plan.recovery.tile.historyRiskTitle}</h2>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.tile.riskSheetHint}</p>
            {view.riskWindows.length === 0 ? (
              <p className="text-body text-label-secondary">{ru.plan.recovery.tile.riskSheetEmpty}</p>
            ) : (
              <Card padding={1} className="bg-background">
                <ul className="flex flex-col">
                  {view.riskWindows.map((win, index) => (
                    <li key={`${win.weekday}-${win.startHour}`} className={['flex flex-col gap-0.5 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                      <span className="text-body font-semibold tabular-nums">
                        {ru.plan.recovery.tile.riskSheetRow(ru.weekdaysLong[win.weekday - 1], win.startHour, win.endHour)}
                      </span>
                      <span className="text-caption tabular-nums text-label-secondary">
                        {ru.plan.recovery.tile.riskSheetCount(
                          win.count,
                          win.avgIntensity !== null ? String(win.avgIntensity).replace('.', ',') : null,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                onHistoryTabChange(null)
                onPrepareSafety()
              }}
            >
              {ru.plan.recovery.tile.riskSheetPrepare}
            </Button>
          </div>
        )}
      </Sheet>
    </>
  )
}
