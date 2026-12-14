import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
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
import { formatDate, formatDecimal, ru } from '../../content/ru'
import { today } from '../../engine/dates'
import { Card, EntityTile, HeatMap, Icon, Screen, SectionTitle, Sources } from '../../design/components'
import { haptic } from '../../design/haptics'
import { useMotion } from '../../design/motion'
import { useProgress } from '../../state/progress'
import { useCoach } from '../../state/coach'
import type { CoachTone } from '../../engine/coach'
import { ChatButton } from '../shell/ChatButton'

/** Последние 12 недель по умолчанию; весь год — по раскрытию. */
const HEAT_RECENT_DAYS = 12 * 7

/** Цвет точки вывода Наставника по тону. */
const TONE_DOT: Record<CoachTone, string> = {
  calm: 'bg-accent',
  warn: 'bg-warning',
  win: 'bg-ring-green',
  grow: 'bg-ring-blue',
  care: 'bg-ring-red',
}

export function ProgressScreen() {
  const m = useMotion()
  const { heat, earnedAchievements, lockedAchievements, earnedCount, records, week, votes, moodInsight } = useProgress()
  const coach = useCoach()
  const [showLocked, setShowLocked] = useState(false)
  const [fullHeat, setFullHeat] = useState(false)
  const [showInsights, setShowInsights] = useState(false)
  const [showRecords, setShowRecords] = useState(false)
  const [flippedAwardId, setFlippedAwardId] = useState<string | null>(null)
  const moodIndex = week.mood === null ? null : Math.round(week.mood) - 1
  const year = Number(today().slice(0, 4))
  const heatDays = fullHeat ? heat : heat.slice(-HEAT_RECENT_DAYS)
  const hasAiInsights = Boolean(coach.aiInsights && coach.aiInsights.cards.length === 3)
  const hasAiMonthly = Boolean(coach.aiMonthly?.letter)
  const hasAdaptive = coach.streakRisks.length > 0 || coach.frictionItems.length > 0 || coach.habitPairs.length > 0
  const hasInsights = hasAiInsights || hasAiMonthly || hasAdaptive || coach.cards.length > 0 || moodInsight !== null || votes.length > 0

  return (
    <Screen title={ru.screens.progress} back="/profile" trailing={<ChatButton />}>
      <SectionTitle>{ru.progress.weekTitle}</SectionTitle>
      <div className="grid grid-cols-2 gap-1">
        <EntityTile
          wide
          size="mini"
          flipped={false}
          color="var(--color-ring-red)"
          label={`${ru.progress.weekHabits}: ${week.checkins}`}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
              <Icon icon={CalendarCheck} size={20} />
            </span>
          }
          title={String(week.checkins)}
          meta={
            <span className="truncate tabular-nums">
              {week.checkinsDiff !== 0
                ? `${ru.progress.weekHabits} · ${ru.progress.weekCompare(week.checkinsDiff)}`
                : ru.progress.weekHabits}
            </span>
          }
        />
        <EntityTile
          wide
          size="mini"
          flipped={false}
          color="var(--color-ring-green)"
          label={`${ru.progress.weekPractice}: ${week.minutes} ${ru.common.min}`}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
              <Icon icon={Timer} size={20} />
            </span>
          }
          title={`${week.minutes} ${ru.common.min}`}
          meta={
            <span className="truncate tabular-nums">
              {week.minutesDiff !== 0
                ? `${ru.progress.weekPractice} · ${ru.progress.weekCompare(week.minutesDiff)}`
                : ru.progress.weekPractice}
            </span>
          }
        />
        <EntityTile
          wide
          size="mini"
          flipped={false}
          color="var(--color-ring-blue)"
          label={`${ru.progress.weekMood}: ${moodIndex === null ? ru.progress.weekNoMood : ru.today.moodLabels[moodIndex]}`}
          leading={
            <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-blue/15 text-ring-blue-label">
              {moodIndex === null ? (
                <Icon icon={Lightbulb} size={20} />
              ) : (
                <span className="text-[length:var(--stride-text-emoji)] leading-none">{ru.today.moods[moodIndex]}</span>
              )}
            </span>
          }
          title={moodIndex === null ? ru.progress.weekNoMood : ru.today.moodLabels[moodIndex]}
          meta={<span className="truncate">{ru.progress.weekMood}</span>}
        />
      </div>

      <SectionTitle>{ru.progress.heatTitle}</SectionTitle>
      <Card padding={2} className="flex flex-col gap-1">
        <HeatMap days={heatDays} label={ru.progress.heatTitle} />
        <button
          type="button"
          onClick={() => {
            haptic()
            setFullHeat((v) => !v)
          }}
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
        <Card padding={2} className="flex items-center gap-1.5">
          <span className="flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Icon icon={Award} size={20} />
          </span>
          <p className="text-body text-label-secondary">{ru.progress.earnedNone}</p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-1">
          {earnedAchievements.map((a) => (
            <EntityTile
              key={a.id}
              wide={earnedAchievements.length === 1}
              flipped={flippedAwardId === a.id}
              color="var(--color-warning)"
              label={`${a.title}. ${a.hint}`}
              onPress={() => setFlippedAwardId((prev) => (prev === a.id ? null : a.id))}
              leading={
                <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning text-on-accent">
                  <Icon icon={Award} size={20} />
                </span>
              }
              title={a.title}
              meta={<span className="truncate">{a.earnedAt ? formatDate(a.earnedAt, year) : ru.progress.achievementsTitle}</span>}
              back={
                <>
                  <span className="text-body font-semibold">{a.title}</span>
                  <span className="mt-auto line-clamp-3 text-caption text-label-secondary">{a.hint}</span>
                </>
              }
            />
          ))}
        </div>
      )}
      {lockedAchievements.length > 0 && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              haptic()
              setShowLocked((v) => !v)
            }}
            aria-expanded={showLocked}
            className="touch flex w-full items-center justify-between gap-1 rounded-card bg-fill px-2 py-1 text-left text-body font-semibold"
          >
            <span>{showLocked ? ru.progress.lockedHide : ru.progress.lockedShow(lockedAchievements.length)}</span>
            <Icon icon={showLocked ? ChevronUp : ChevronDown} size={18} className="shrink-0 text-label-secondary" />
          </button>
          <AnimatePresence initial={false}>
            {showLocked && (
              <motion.div
                variants={m.fade}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={m.spring}
                className="grid grid-cols-2 gap-1"
              >
                {lockedAchievements.map((a) => (
                  <EntityTile
                    key={a.id}
                    muted
                    wide={lockedAchievements.length === 1}
                    flipped={flippedAwardId === a.id}
                    color="var(--color-accent)"
                    label={`${a.title}. ${a.hint}`}
                    onPress={() => setFlippedAwardId((prev) => (prev === a.id ? null : a.id))}
                    leading={
                      <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-fill text-label-secondary">
                        <Icon icon={Lock} size={18} />
                      </span>
                    }
                    title={a.title}
                    meta={<span className="truncate">{a.hint}</span>}
                    back={
                      <>
                        <span className="text-body font-semibold">{a.title}</span>
                        <span className="mt-auto line-clamp-3 text-caption text-label-secondary">{a.hint}</span>
                      </>
                    }
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {hasInsights && (
        <section className="flex flex-col gap-1.5" aria-labelledby="progress-insights-heading">
          <SectionTitle
            trailing={
              <button
                type="button"
                onClick={() => {
                  haptic()
                  setShowInsights((value) => !value)
                }}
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
                {coach.aiInsights.cards.map((card) => {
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
                        <span className="rounded-full bg-fill px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wider text-label-secondary">
                          {ru.coachAi.insights.badge}
                        </span>
                      </div>
                      <p className="text-body text-label">{card.text}</p>
                    </Card>
                  )
                })}
                <Sources sources={coach.aiInsights.sources} />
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
                  <span className="rounded-full bg-fill px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wider text-label-secondary">
                    {ru.coachAi.monthly.badge}
                  </span>
                </div>
                <p className="text-body text-label">{coach.aiMonthly.letter}</p>
                <Sources sources={coach.aiMonthly.sources} />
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
              onClick={() => {
                haptic()
                setShowRecords((value) => !value)
              }}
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
        <div id="progress-records-details" className={showRecords ? 'grid grid-cols-2 gap-1' : 'hidden'}>
          <EntityTile
            flipped={false}
            color="var(--color-warning)"
            label={`${ru.progress.recordStreak}: ${records.bestStreak}`}
            leading={
              <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-warning/15 text-warning">
                <Icon icon={Flame} size={20} />
              </span>
            }
            title={String(records.bestStreak)}
            meta={<span className="truncate">{ru.progress.recordStreak}</span>}
          />
          <EntityTile
            flipped={false}
            color="var(--color-ring-red)"
            label={`${ru.progress.recordDays}: ${records.doneDays}`}
            leading={
              <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-red/15 text-ring-red-label">
                <Icon icon={CalendarCheck} size={20} />
              </span>
            }
            title={String(records.doneDays)}
            meta={<span className="truncate">{ru.progress.recordDays}</span>}
          />
          <EntityTile
            wide
            flipped={false}
            color="var(--color-ring-green)"
            label={`${ru.progress.recordMinutes}: ${records.minutes}`}
            leading={
              <span className="flex size-[var(--stride-list-icon)] items-center justify-center rounded-full bg-ring-green/15 text-ring-green-label">
                <Icon icon={Timer} size={20} />
              </span>
            }
            title={String(records.minutes)}
            meta={<span className="truncate">{ru.progress.recordMinutes}</span>}
          />
        </div>
      </section>
    </Screen>
  )
}
