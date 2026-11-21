import { useState } from 'react'
import {
  AlertTriangle,
  Award,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Flame,
  Lightbulb,
  Lock,
  Mail,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, formatDecimal, ru } from '../../content/ru'
import { today } from '../../engine/dates'
import { Card, HeatMap, Icon, Screen, SectionTitle } from '../../design/components'
import { ProfileButton } from '../shell/ProfileButton'
import { useProgress } from '../../state/progress'
import { useCoach } from '../../state/coach'
import type { CoachTone } from '../../engine/coach'

/** Последние 12 недель по умолчанию; весь год — по раскрытию. */
const HEAT_RECENT_DAYS = 12 * 7

function Stat({ label, value, note, className }: { label: string; value: string; note?: string; className?: string }) {
  return (
    <div className={['flex min-w-0 flex-col', className ?? ''].join(' ')}>
      <span className="break-words text-caption text-label-secondary">{label}</span>
      <span className="text-title font-bold">{value}</span>
      {note && <span className="text-caption text-label-secondary">{note}</span>}
    </div>
  )
}

/** Компактный рекорд: значок, число и подпись в одной строке. */
function Record({ icon, tone, value, label }: { icon: LucideIcon; tone: string; value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-0.5 p-1">
      <span className={['flex size-8 items-center justify-center rounded-full', tone].join(' ')}>
        <Icon icon={icon} size={16} />
      </span>
      <span className="text-title font-bold tabular-nums">{value}</span>
      <span className="text-caption text-label-secondary">{label}</span>
    </div>
  )
}

/** Цвет точки вывода Наставника по тону. */
const TONE_DOT: Record<CoachTone, string> = {
  calm: 'bg-accent',
  warn: 'bg-warning',
  win: 'bg-ring-green',
  grow: 'bg-ring-blue',
  care: 'bg-ring-red',
}

export function ProgressScreen() {
  const { heat, earnedAchievements, lockedAchievements, earnedCount, records, week, votes, moodInsight } = useProgress()
  const coach = useCoach()
  const [showLocked, setShowLocked] = useState(false)
  const [fullHeat, setFullHeat] = useState(false)
  const [showInsights, setShowInsights] = useState(false)
  const [showRecords, setShowRecords] = useState(false)
  const moodIndex = week.mood === null ? null : Math.round(week.mood) - 1
  const year = Number(today().slice(0, 4))
  const heatDays = fullHeat ? heat : heat.slice(-HEAT_RECENT_DAYS)
  const hasAiInsights = Boolean(coach.aiInsights && coach.aiInsights.length === 3)
  const hasAiMonthly = Boolean(coach.aiMonthly?.letter)
  const hasAdaptive = coach.streakRisks.length > 0 || coach.frictionItems.length > 0 || coach.habitPairs.length > 0
  const hasInsights = hasAiInsights || hasAiMonthly || hasAdaptive || coach.cards.length > 0 || moodInsight !== null || votes.length > 0

  return (
    <Screen title={ru.screens.progress} leading={<ProfileButton />} tabbed>
      <SectionTitle>{ru.progress.weekTitle}</SectionTitle>
      <Card padding={2} className="grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-3">
        <Stat
          label={ru.progress.weekHabits}
          value={String(week.checkins)}
          note={week.checkinsDiff !== 0 ? ru.progress.weekCompare(week.checkinsDiff) : undefined}
        />
        <Stat
          label={ru.progress.weekPractice}
          value={`${week.minutes} ${ru.common.min}`}
          note={week.minutesDiff !== 0 ? ru.progress.weekCompare(week.minutesDiff) : undefined}
        />
        <Stat
          label={ru.progress.weekMood}
          value={moodIndex === null ? ru.progress.weekNoMood : ru.today.moods[moodIndex]}
          note={moodIndex === null ? undefined : ru.today.moodLabels[moodIndex]}
          className="col-span-2 sm:col-span-1"
        />
      </Card>

      <SectionTitle>{ru.progress.heatTitle}</SectionTitle>
      <Card padding={2} className="flex flex-col gap-1">
        <HeatMap days={heatDays} label={ru.progress.heatTitle} />
        <button
          type="button"
          onClick={() => setFullHeat((v) => !v)}
          aria-pressed={fullHeat}
          className="touch min-h-[var(--stride-touch)] self-start text-caption font-medium text-accent"
        >
          {fullHeat ? ru.progress.heat12 : ru.progress.heatYear}
        </button>
      </Card>

      <SectionTitle trailing={<span className="text-body font-semibold tabular-nums text-label-secondary">{ru.progress.earnedOf(earnedCount, earnedAchievements.length + lockedAchievements.length)}</span>}>
        {ru.progress.achievementsTitle}
      </SectionTitle>
      {earnedAchievements.length === 0 ? (
        <Card padding={2}>
          <p className="text-body text-label-secondary">{ru.progress.earnedNone}</p>
        </Card>
      ) : (
        <Card padding={1}>
          <ul className="flex flex-col">
            {earnedAchievements.map((a, i) => (
              <li key={a.id} className={['flex items-center gap-1 p-1', i > 0 ? 'row-separator-icon' : ''].join(' ')}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning text-on-accent">
                  <Icon icon={Award} size={16} />
                </span>
                <span className="min-w-0 flex-1 truncate text-body font-semibold">{a.title}</span>
                {a.earnedAt && <span className="shrink-0 text-caption text-label-secondary">{formatDate(a.earnedAt, year)}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {lockedAchievements.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowLocked((v) => !v)}
            aria-expanded={showLocked}
            className="touch flex items-center gap-1 self-start px-1 text-caption font-semibold text-accent"
          >
            <Icon icon={showLocked ? ChevronUp : ChevronDown} size={16} />
            {showLocked ? ru.progress.lockedHide : ru.progress.lockedShow(lockedAchievements.length)}
          </button>
          {showLocked && (
            <Card padding={1}>
              <ul className="flex flex-col">
                {lockedAchievements.map((a, i) => (
                  <li key={a.id} className={['flex items-start gap-1 p-1', i > 0 ? 'row-separator-icon' : ''].join(' ')}>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary">
                      <Icon icon={Lock} size={15} />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-body font-semibold">{a.title}</span>
                      <span className="text-caption text-label-secondary">{a.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {hasInsights && (
        <section className="flex flex-col gap-1.5" aria-labelledby="progress-insights-heading">
          <SectionTitle
            trailing={
              <button
                type="button"
                onClick={() => setShowInsights((value) => !value)}
                aria-expanded={showInsights}
                aria-controls="progress-insights-details"
                aria-label={showInsights ? ru.progress.insightsHide : ru.progress.insightsShow}
                className="touch flex min-h-[var(--stride-touch)] items-center gap-1 px-1 text-caption font-semibold text-accent"
              >
                {showInsights ? ru.progress.insightsHide : ru.progress.insightsShow}
                <Icon icon={showInsights ? ChevronUp : ChevronDown} size={16} />
              </button>
            }
          >
            <span id="progress-insights-heading">{ru.progress.insightsTitle}</span>
          </SectionTitle>
          <p className="px-1 text-caption text-label-secondary">{ru.progress.insightsHint}</p>
          <div id="progress-insights-details" className={showInsights ? 'flex flex-col gap-2' : 'hidden'}>
            {hasAiInsights && coach.aiInsights ? (
              <div className="flex flex-col gap-1.5">
                {coach.aiInsights.map((card) => {
                  const IconComp = card.kind === 'trap' ? AlertTriangle : card.kind === 'lever' ? Zap : Trophy
                  const toneColor = card.kind === 'trap' ? 'text-warning' : card.kind === 'lever' ? 'text-accent' : 'text-ring-green'
                  const title = ru.coachAi.insights[card.kind]
                  return (
                    <Card key={card.kind} padding={2} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Icon icon={IconComp} size={16} className={toneColor} />
                          <h4 className="text-body font-semibold">{title}</h4>
                        </div>
                        <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wider text-label-secondary">
                          {ru.coachAi.insights.badge}
                        </span>
                      </div>
                      <p className="text-body text-label-primary">{card.text}</p>
                    </Card>
                  )
                })}
              </div>
            ) : coach.cards.length > 0 ? (
              <Card padding={1} className="flex flex-col">
                {coach.cards.map((card, index) => (
                  <div key={card.text} className={['flex items-start gap-1.5 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                    <span className={['mt-0.5 size-1.5 shrink-0 rounded-full', TONE_DOT[card.tone]].join(' ')} aria-hidden="true" />
                    <p className="text-body">{card.text}</p>
                  </div>
                ))}
              </Card>
            ) : null}
            {coach.aiMonthly && (
              <Card padding={2} className="flex flex-col gap-1 border border-accent/25">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <Icon icon={Mail} size={16} className="text-accent" />
                    <h4 className="text-body font-semibold">{ru.coachAi.monthly.title}</h4>
                  </div>
                  <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wider text-label-secondary">
                    {ru.coachAi.monthly.badge}
                  </span>
                </div>
                <p className="text-body text-label">{coach.aiMonthly.letter}</p>
              </Card>
            )}
            {moodInsight && (
              <Card padding={2} className="flex items-start gap-1.5">
                <Icon icon={Lightbulb} size={20} className="text-warning" />
                <p className="text-body">{ru.progress.moodInsight(formatDecimal(Math.abs(moodInsight.diff)), moodInsight.diff > 0)}</p>
              </Card>
            )}
            {hasAdaptive && (
              <Card padding={1} className="flex flex-col">
                <h3 className="px-1 pt-1 text-body font-semibold">{ru.progress.adaptiveTitle}</h3>
                {coach.streakRisks.map((item) => (
                  <div key={`risk-${item.habitId}`} className="row-separator flex items-start gap-1.5 p-1">
                    <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-warning" aria-hidden="true" />
                    <p className="text-body">{ru.progress.streakRiskItem(item.title, item.streak)}</p>
                  </div>
                ))}
                {coach.frictionItems.map((item) => (
                  <div key={`fric-${item.kind}-${item.id}`} className="row-separator flex items-start gap-1.5 p-1">
                    <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    <p className="text-body">
                      {item.kind === 'habitMini'
                        ? ru.progress.frictionHabitItem(item.title, item.metric)
                        : ru.progress.frictionTaskItem(item.title, item.metric)}
                    </p>
                  </div>
                ))}
                {coach.habitPairs.map((pair) => (
                  <div key={`pair-${pair.anchorHabitId}-${pair.targetHabitId}`} className="row-separator flex items-start gap-1.5 p-1">
                    <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-ring-green" aria-hidden="true" />
                    <p className="text-body">{ru.progress.habitPairItem(pair.anchorTitle, pair.targetTitle, pair.ratePct)}</p>
                  </div>
                ))}
              </Card>
            )}
            {votes.length > 0 && (
              <Card padding={1}>
                <h3 className="px-1 pt-1 text-body font-semibold">{ru.progress.votesTitle}</h3>
                <p className="px-1 pt-1 text-caption text-label-secondary">{ru.progress.votesHint}</p>
                <ul className="flex flex-col">
                  {votes.map((vote, index) => (
                    <li key={vote.identity} className={['flex items-start justify-between gap-2 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                      <span className="min-w-0 text-body">{vote.identity}</span>
                      <span className="shrink-0 text-body font-bold tabular-nums text-accent">{ru.progress.votes(vote.votes)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-1.5" aria-labelledby="progress-records-heading">
        <SectionTitle
          trailing={
            <button
              type="button"
              onClick={() => setShowRecords((value) => !value)}
              aria-expanded={showRecords}
              aria-controls="progress-records-details"
              aria-label={showRecords ? ru.progress.recordsHide : ru.progress.recordsShow}
              className="touch flex min-h-[var(--stride-touch)] items-center gap-1 px-1 text-caption font-semibold text-accent"
            >
              {showRecords ? ru.progress.recordsHide : ru.progress.recordsShow}
              <Icon icon={showRecords ? ChevronUp : ChevronDown} size={16} />
            </button>
          }
        >
          <span id="progress-records-heading">{ru.progress.recordsTitle}</span>
        </SectionTitle>
        <div id="progress-records-details" className={showRecords ? 'block' : 'hidden'}>
          <Card padding={1} className="grid grid-cols-3">
            <Record icon={Flame} tone="bg-warning/15 text-warning" value={records.bestStreak} label={ru.progress.recordStreak} />
            <Record icon={CalendarCheck} tone="bg-ring-red/15 text-ring-red-label" value={records.doneDays} label={ru.progress.recordDays} />
            <Record icon={Timer} tone="bg-ring-green/15 text-ring-green-label" value={records.minutes} label={ru.progress.recordMinutes} />
          </Card>
        </div>
      </section>
    </Screen>
  )
}
