import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, ChevronUp, HeartHandshake, LifeBuoy, ListChecks, NotebookPen, Plus, Settings, ShieldCheck, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { PracticeKey } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, Icon, Screen, SectionTitle } from '../../design/components'
import { cleanStart } from '../../engine/recovery'
import { today } from '../../engine/dates'
import { useRecoveryView } from '../../state/planView'
import { useRecoveryStore } from '../../state/recovery'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { LapseReviewSheet } from './LapseReviewSheet'
import { QuickUrgeSheet } from './QuickUrgeSheet'
import { RecoverySettingsSheet } from './RecoverySettingsSheet'
import { SafetyPlanSheet } from './SafetyPlanSheet'
import { ThoughtRecordSheet } from './ThoughtRecordSheet'

const PRACTICES: { key: PracticeKey; icon: LucideIcon }[] = [
  { key: 'safety', icon: ShieldCheck },
  { key: 'halt', icon: HeartHandshake },
  { key: 'urge', icon: Waves },
  { key: 'thought', icon: NotebookPen },
  { key: 'lapse', icon: ListChecks },
]

function Chips({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item, i) => (
        <span key={`${item}-${i}`} className="text-caption text-label-secondary">
          {i > 0 ? `· ${item}` : item}
        </span>
      ))}
    </div>
  )
}

/** Быстрый, спокойный hero-блок SOS — всегда первым на экране, даже если трекер ещё выключен. */
function SosHeroCard({ onOpen }: { onOpen: () => void }) {
  return (
    <Card padding={2} className="relative isolate overflow-hidden border border-ring-blue/30">
      <div aria-hidden="true" className="pointer-events-none absolute -right-5 -top-8 size-36 rounded-full border border-ring-blue/20" />
      <div className="relative flex flex-col gap-1.5">
        <div className="flex items-start gap-1.5">
          <span className="flex size-[var(--stride-badge)] shrink-0 items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
            <Icon icon={Waves} size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-caption font-semibold uppercase tracking-wide text-ring-blue-label">{ru.plan.recovery.sosEyebrow}</span>
            <h2 className="text-title font-bold">{ru.plan.recovery.sosTitle}</h2>
            <p className="text-caption text-label-secondary">{ru.plan.recovery.sosHint}</p>
          </div>
        </div>
        <Button onClick={onOpen} className="w-full">
          <Icon icon={Waves} size={20} />
          {ru.plan.recovery.sosAction}
        </Button>
      </div>
    </Card>
  )
}

/**
 * «Восстановление» — спокойное пространство с быстрым SOS сверху и добровольным трекером чистого пути.
 * Данные остаются на устройстве, приложение не ставит диагноз и не заменяет терапию.
 */
export function RecoveryScreen() {
  const navigate = useNavigate()
  const view = useRecoveryView()
  const setEnabled = useRecoveryStore((s) => s.setEnabled)
  const addTask = useTaskStore((s) => s.add)
  const toast = useUiStore((s) => s.toast)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [urgeOpen, setUrgeOpen] = useState(false)
  const [lapseOpen, setLapseOpen] = useState(false)
  const [thoughtOpen, setThoughtOpen] = useState(false)
  const [showSupportPlan, setShowSupportPlan] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showActivityDetails, setShowActivityDetails] = useState(false)
  const [showJourneyMetrics, setShowJourneyMetrics] = useState(false)
  const [safetyPracticeKey, setSafetyPracticeKey] = useState<'halt' | 'safety'>('safety')
  const [settingsFocus, setSettingsFocus] = useState<'barriers' | null>(null)
  const practicesRef = useRef<HTMLElement>(null)

  const plan = view.plan
  const start = cleanStart(plan)
  const money = view.saved === null ? null : `${view.saved.toLocaleString('ru-RU')} ${plan.currency}`
  const nextMilestone = view.progress.milestones.find(({ complete }) => !complete)

  const addPractice = (key: PracticeKey) => {
    const title = ru.plan.recovery.practice[key].title
    void addTask({ title, date: today(), practiceKey: key })
      .then(() => toast(ru.plan.recovery.practiceAdded))
      .catch(() => toast(ru.common.saveError))
  }

  const openPractice = (key: PracticeKey) => {
    if (key === 'halt' || key === 'safety') {
      setSafetyPracticeKey(key)
      setSafetyOpen(true)
    }
    else if (key === 'urge') setUrgeOpen(true)
    else if (key === 'lapse') setLapseOpen(true)
    else setThoughtOpen(true)
  }

  const recommendationAction = () => {
    const { key, nextStep } = view.recommendation
    if (key === 'safety-plan') {
      setSafetyPracticeKey('safety')
      setSafetyOpen(true)
    } else if (key === 'add-barrier') {
      setSettingsFocus('barriers')
      setSettingsOpen(true)
    } else if (key === 'previous-step' && nextStep) {
      void addTask({ title: nextStep, date: today() })
        .then(() => toast(ru.plan.recovery.recommendation.taskAdded))
        .catch(() => toast(ru.common.saveError))
    } else if (key === 'start-small') {
      setUrgeOpen(true)
    } else {
      practicesRef.current?.scrollIntoView({ block: 'start' })
    }
  }

  if (!plan.enabled) {
    return (
      <Screen title={ru.plan.recovery.title} subtitle={ru.plan.recovery.subtitle} back="/today">
        <SosHeroCard onOpen={() => navigate('/sos')} />

        <Card padding={2} className="flex flex-col gap-1.5">
          <div className="flex items-start gap-1.5">
            <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon icon={LifeBuoy} size={22} />
            </span>
            <div className="flex flex-col">
              <p className="text-title font-bold">{ru.plan.recovery.enableTitle}</p>
              <p className="text-body text-label-secondary">{ru.plan.recovery.intro}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="w-full bg-background"
            onClick={() => {
              void setEnabled(true)
                .then(() => toast(ru.plan.recovery.enabledToast))
                .catch(() => toast(ru.common.saveError))
            }}
          >
            {ru.plan.recovery.enable}
          </Button>
          <p className="text-caption text-label-secondary">{ru.plan.recovery.enableHint}</p>
          <p className="border-t border-separator pt-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>
        </Card>
      </Screen>
    )
  }

  return (
    <Screen
      title={ru.plan.recovery.title}
      subtitle={ru.plan.recovery.subtitle}
      back="/today"
      trailing={
        <button type="button" onClick={() => { setSettingsFocus(null); setSettingsOpen(true) }} aria-label={ru.plan.recovery.settingsTitle} className="touch flex items-center justify-center text-accent">
          <Icon icon={Settings} size={22} />
        </button>
      }
    >
      <SosHeroCard onOpen={() => navigate('/sos')} />

      <section className="flex flex-col gap-1" aria-labelledby="recovery-activity-heading">
        <SectionTitle>
          <span id="recovery-activity-heading">{ru.plan.recovery.activity.title}</span>
        </SectionTitle>
        <Card padding={2} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5">
            <span className="text-body font-semibold">{ru.plan.recovery.activity.weekTitle}</span>
            <span className="max-w-full text-caption tabular-nums text-label-secondary">
              {ru.plan.recovery.activity.days(view.progress.activeDaysLast7Days)} · {ru.plan.recovery.activity.entries(view.progress.activitiesLast7Days)}
            </span>
          </div>
          <p className="border-t border-separator pt-1 text-caption text-label-secondary">
            {ru.plan.recovery.activity.summary(view.progress.completedMilestones, view.progress.totalMilestones)}
          </p>
          <div className="rounded-card bg-background px-1.5 py-1">
            <p className="text-caption font-semibold text-label-secondary">{ru.plan.recovery.activity.nextLabel}</p>
            <p className="text-body">
              {nextMilestone ? ru.plan.recovery.activity.milestones[nextMilestone.key] : ru.plan.recovery.activity.allComplete}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowActivityDetails((value) => !value)}
            aria-expanded={showActivityDetails}
            aria-controls="recovery-activity-details"
            className="touch flex items-center justify-between gap-1 text-left text-caption font-semibold text-accent"
          >
            {showActivityDetails ? ru.plan.recovery.activity.hideDetails : ru.plan.recovery.activity.showDetails}
            <Icon icon={showActivityDetails ? ChevronUp : ChevronDown} size={16} />
          </button>
          <ul id="recovery-activity-details" className={showActivityDetails ? 'grid grid-cols-1 gap-x-2 sm:grid-cols-2' : 'hidden'}>
            {view.progress.milestones.map(({ key, complete }) => (
              <li key={key} className="flex min-h-[var(--stride-touch)] items-center gap-1 border-t border-separator py-0.5">
                <span className={complete
                  ? 'flex size-6 shrink-0 items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label'
                  : 'flex size-6 shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary'}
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
      </section>

      <section className="surface rounded-card px-1.5" aria-labelledby="recovery-journey-heading">
        <button
          type="button"
          onClick={() => setShowJourneyMetrics((value) => !value)}
          aria-expanded={showJourneyMetrics}
          aria-controls="recovery-journey-details"
          className="touch flex w-full items-center justify-between gap-1 text-left"
        >
          <span id="recovery-journey-heading" className="text-body font-semibold">{ru.plan.recovery.journeyDetails}</span>
          <Icon icon={showJourneyMetrics ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-accent" />
        </button>
        <div id="recovery-journey-details" className={showJourneyMetrics ? 'flex flex-col gap-0.5 pb-1' : 'hidden'}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="text-caption font-semibold uppercase tracking-wide text-label-secondary">{ru.plan.recovery.cleanTitle}</span>
            <span className="rounded-full bg-ring-green/10 px-1 py-0.5 text-caption font-semibold text-ring-green-label">{ru.plan.recovery.progressLabel}</span>
          </div>
          <span className="text-large-title font-bold tabular-nums">{ru.plan.recovery.cleanDays(view.days)}</span>
          {(view.best > 0 || start) && (
            <p className="break-words text-caption text-label-secondary">
              {view.best > 0 ? ru.plan.recovery.cleanBest(view.best) : ''}
              {view.best > 0 && start ? ' · ' : ''}
              {start ? ru.plan.recovery.cleanSince(formatDate(start)) : ''}
            </p>
          )}
          {money && <p className="text-body font-semibold tabular-nums text-ring-green-label">{money}</p>}
          {money && <p className="text-caption text-label-secondary">{ru.plan.recovery.savedHint}</p>}
        </div>
      </section>

      <Card padding={2} className="flex flex-col gap-1 border border-accent/20">
        <div className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold uppercase tracking-wide text-accent">{ru.plan.recovery.recommendation.eyebrow}</span>
          <h2 className="text-title font-bold">{ru.plan.recovery.recommendation.title[view.recommendation.key]}</h2>
          <p className="text-body text-label-secondary">
            {ru.plan.recovery.recommendation.basis[view.recommendation.key](view.recommendation.observations, view.recommendation.nextStep)}
          </p>
        </div>
        <Button variant="secondary" className="w-full bg-background" onClick={recommendationAction}>
          {ru.plan.recovery.recommendation.action[view.recommendation.key]}
        </Button>
      </Card>

      <section className="surface rounded-card p-2" aria-labelledby="recovery-support-plan-heading">
        <div className="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowSupportPlan((value) => !value)}
            aria-expanded={showSupportPlan}
            aria-controls="recovery-support-plan-details"
            aria-label={showSupportPlan ? ru.plan.recovery.supportPlanHide : ru.plan.recovery.supportPlanShow}
            className="touch flex min-h-[var(--stride-touch)] min-w-0 flex-1 items-center justify-between gap-1 text-left"
          >
            <span className="flex min-w-0 flex-col">
              <span id="recovery-support-plan-heading" className="text-title font-bold">{ru.plan.recovery.supportPlanTitle}</span>
              <span className="break-words text-caption text-label-secondary">
                {plan.values.length > 0 ? plan.values.slice(0, 2).join(' · ') : ru.plan.recovery.supportPlanHint}
              </span>
            </span>
            <Icon icon={showSupportPlan ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-accent" />
          </button>
            <button type="button" onClick={() => { setSettingsFocus(null); setSettingsOpen(true) }} className="touch shrink-0 rounded-button px-1 text-caption font-semibold text-accent">
            {ru.plan.recovery.editPlan}
          </button>
        </div>
        <div id="recovery-support-plan-details" className={showSupportPlan ? 'mt-1 flex flex-col gap-1.5 border-t border-separator pt-1.5' : 'hidden'}>
          <div>
            <h3 className="text-body font-semibold">{ru.plan.recovery.valuesTitle}</h3>
            {plan.values.length > 0 ? <Chips items={plan.values} /> : <p className="text-caption text-label-secondary">{ru.plan.recovery.valuesHint}</p>}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {plan.warningSigns.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.warningTitle}</h3>
              <Chips items={plan.warningSigns} />
            </div>
          )}
          {plan.triggers.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.triggersTitle}</h3>
              <Chips items={plan.triggers} />
            </div>
          )}
          {plan.barriers.length > 0 && (
            <div>
              <h3 className="text-body font-semibold">{ru.plan.recovery.barriersTitle}</h3>
              <Chips items={plan.barriers} />
            </div>
          )}
          </div>
        </div>
      </section>

      <section ref={practicesRef} className="flex flex-col gap-0.5 scroll-mt-2" aria-labelledby="recovery-practices-heading">
        <SectionTitle><span id="recovery-practices-heading">{ru.plan.recovery.practicesTitle}</span></SectionTitle>
        <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.practicesHint}</p>
        <Card padding={1}>
          <ul className="flex flex-col">
            {PRACTICES.map(({ key, icon }, i) => (
              <li key={key} className={i > 0 ? 'row-separator-icon' : ''}>
                <div className="flex items-center gap-0.5 py-0.5">
                  <button type="button" onClick={() => openPractice(key)} className="touch flex min-w-0 flex-1 items-center gap-1 px-0.5 text-left">
                    <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                      <Icon icon={icon} size={18} />
                    </span>
                    <span className="flex min-w-0 flex-col py-0.5">
                      <span className="break-words text-body font-semibold">{ru.plan.recovery.practice[key].title}</span>
                      <span className="text-caption text-label-secondary">{ru.plan.recovery.practice[key].hint}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addPractice(key)}
                    aria-label={ru.plan.recovery.addPracticeLabel(ru.plan.recovery.practice[key].title)}
                    className="touch flex shrink-0 items-center justify-center rounded-full text-accent"
                  >
                    <Icon icon={Plus} size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="flex flex-col gap-1.5" aria-labelledby="recovery-history-heading">
        <SectionTitle
          trailing={
            <button
              type="button"
              onClick={() => setShowHistory((value) => !value)}
              aria-expanded={showHistory}
              aria-controls="recovery-history-details"
              aria-label={showHistory ? ru.plan.recovery.historyHide : ru.plan.recovery.historyShow}
              className="touch flex min-h-[var(--stride-touch)] items-center gap-1 px-1 text-caption font-semibold text-accent"
            >
              {showHistory ? ru.plan.recovery.historyHide : ru.plan.recovery.historyShow}
              <Icon icon={showHistory ? ChevronUp : ChevronDown} size={16} />
            </button>
          }
        >
          <span id="recovery-history-heading">{ru.plan.recovery.historyTitle}</span>
        </SectionTitle>
        <p className="px-1 text-caption text-label-secondary">
          {ru.plan.recovery.historyHint(view.urges.length, view.reviews.length, view.thoughts.length)}
        </p>
        <div id="recovery-history-details" className={showHistory ? 'flex flex-col gap-2' : 'hidden'}>
          <Card padding={2} className="flex flex-col gap-1">
            <h3 className="text-body font-semibold">{ru.plan.recovery.urgeTitle}</h3>
            {view.urges.length === 0 ? (
              <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeEmpty}</p>
            ) : (
              <>
                <p className="text-caption text-label-secondary">
                  {ru.plan.recovery.urgeCount(view.patterns.total)} · {ru.plan.recovery.urgeAverage(String(view.patterns.average).replace('.', ','))}
                </p>
                <p className="text-caption text-label-secondary">{ru.plan.recovery.urgeHigh(view.highUrges)}</p>
                <ul className="flex flex-col">
                  {view.urges.slice(0, 5).map((entry, index) => (
                    <li key={`${entry.date}-${entry.urge}-${index}`} className={['flex flex-wrap items-center gap-x-1 gap-y-0.5 py-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                      <span className="min-w-0 flex-1 break-words text-body">{entry.urge}</span>
                      <span className="shrink-0 text-caption tabular-nums text-label-secondary">{entry.intensity}/10</span>
                      <span className="shrink-0 text-caption text-label-secondary">{formatDate(entry.date)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card padding={2}>
            <h3 className="text-body font-semibold">{ru.plan.recovery.reviewsTitle}</h3>
            {view.reviews.length === 0 ? (
              <p className="mt-0.5 text-caption text-label-secondary">{ru.plan.recovery.reviewsEmpty}</p>
            ) : (
              <ul className="flex flex-col">
                {view.reviews.slice(-3).reverse().map((review, index) => (
                  <li key={review.id} className={['flex flex-col gap-0.5 py-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}>
                    <span className="text-caption text-label-secondary">{formatDate(review.date)}</span>
                    <span className="break-words text-body">{review.whatHappened}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card padding={2}>
            <h3 className="text-body font-semibold">{ru.plan.recovery.thoughtsTitle}</h3>
            <p className="mt-0.5 text-caption text-label-secondary">{ru.plan.recovery.thoughtCount(view.thoughts.length)}</p>
          </Card>
        </div>
      </section>

      <p className="px-1 text-caption text-label-secondary">{ru.plan.recovery.disclaimer}</p>

      <SafetyPlanSheet open={safetyOpen} onClose={() => setSafetyOpen(false)} onUrge={() => setUrgeOpen(true)} practiceKey={safetyPracticeKey} />
      <QuickUrgeSheet open={urgeOpen} onClose={() => setUrgeOpen(false)} />
      <LapseReviewSheet open={lapseOpen} onClose={() => setLapseOpen(false)} />
      <ThoughtRecordSheet open={thoughtOpen} onClose={() => setThoughtOpen(false)} />
      <RecoverySettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} focus={settingsFocus} />
    </Screen>
  )
}
