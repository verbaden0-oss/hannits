import './_group.css'
import { useState } from 'react'
import { Award, CalendarCheck, ChevronDown, ChevronUp, Flame, Lightbulb, Lock, Timer } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDate, formatDecimal, ru } from './_current/ru'
import { localToday, progressFixture } from './_current/fixtures'
import { Card, HeatMap, Icon, Screen, SectionTitle, TabBar } from './_current/primitives'

type CoachTone = 'calm' | 'warn' | 'win' | 'grow'

function SummaryStat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-caption text-label-secondary">{label}</span>
      <span className="break-words text-title font-bold tabular-nums">{value}</span>
      {note && <span className="break-words text-caption text-label-secondary">{note}</span>}
    </div>
  )
}

function RecordStat({ icon, tone, value, label }: { icon: LucideIcon; tone: string; value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1 p-1">
      <span className={['flex size-8 items-center justify-center rounded-full', tone].join(' ')}>
        <Icon icon={icon} size={16} />
      </span>
      <span className="break-words text-title font-bold tabular-nums">{value}</span>
      <span className="break-words text-caption text-label-secondary">{label}</span>
    </div>
  )
}

const TONE_DOT: Record<CoachTone, string> = {
  calm: 'bg-accent',
  warn: 'bg-warning',
  win: 'bg-ring-green',
  grow: 'bg-ring-blue',
}

export function ProgressRedesign() {
  const [showLocked, setShowLocked] = useState(false)
  const [fullHeat, setFullHeat] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [showRecords, setShowRecords] = useState(false)
  const { heat, earnedAchievements, lockedAchievements, earnedCount, records, week, votes, moodInsight, coachCards } = progressFixture
  const moodIndex = week.mood === null ? null : Math.round(week.mood) - 1
  const year = Number(localToday().slice(0, 4))
  const heatDays = fullHeat ? heat : heat.slice(-12 * 7)

  return (
    <div className="stride-current ambient relative h-full min-h-[100dvh] overflow-hidden">
      <main className="h-full min-w-0">
        <Screen title={ru.screens.progress} tabbed>
          <section aria-labelledby="week-overview-title" className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5 px-1">
              <span className="text-caption font-semibold uppercase tracking-[0.12em] text-accent">Твой ритм</span>
              <SectionTitle>{ru.progress.weekTitle}</SectionTitle>
            </div>
            <Card padding={2} className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3">
              <h2 id="week-overview-title" className="sr-only">{ru.progress.weekTitle}</h2>
              <SummaryStat
                label={ru.progress.weekHabits}
                value={String(week.checkins)}
                note={week.checkinsDiff !== 0 ? ru.progress.weekCompare(week.checkinsDiff) : undefined}
              />
              <SummaryStat
                label={ru.progress.weekPractice}
                value={`${week.minutes} ${ru.common.min}`}
                note={week.minutesDiff !== 0 ? ru.progress.weekCompare(week.minutesDiff) : undefined}
              />
              <SummaryStat
                label={ru.progress.weekMood}
                value={moodIndex === null ? ru.progress.weekNoMood : ru.today.moodLabels[moodIndex]}
                note={moodIndex === null ? undefined : 'Среднее за неделю'}
              />
            </Card>
          </section>

          <section aria-label={ru.progress.heatTitle} className="flex flex-col gap-2">
            <SectionTitle>{ru.progress.heatTitle}</SectionTitle>
            <Card padding={2} className="flex min-w-0 flex-col gap-2">
              <HeatMap days={heatDays} label={ru.progress.heatTitle} />
              <button
                type="button"
                onClick={() => setFullHeat((value) => !value)}
                aria-pressed={fullHeat}
                className="touch min-h-[44px] self-start rounded-button px-2 text-caption font-semibold text-accent"
              >
                {fullHeat ? ru.progress.heat12 : ru.progress.heatYear}
              </button>
            </Card>
          </section>

          <section aria-label={ru.progress.achievementsTitle} className="flex flex-col gap-2">
            <SectionTitle
              trailing={
                <span className="shrink-0 text-body font-semibold tabular-nums text-label-secondary">
                  {ru.progress.earnedOf(earnedCount, earnedAchievements.length + lockedAchievements.length)}
                </span>
              }
            >
              {ru.progress.achievementsTitle}
            </SectionTitle>
            {earnedAchievements.length === 0 ? (
              <Card padding={2}>
                <p className="text-body text-label-secondary">{ru.progress.earnedNone}</p>
              </Card>
            ) : (
              <Card padding={1}>
                <ul className="flex min-w-0 flex-col">
                  {earnedAchievements.map((achievement, index) => (
                    <li
                      key={achievement.id}
                      className={['flex min-w-0 items-start gap-2 p-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-warning text-on-accent">
                        <Icon icon={Award} size={16} />
                      </span>
                      <span className="min-w-0 flex-1 break-words pt-1 text-body font-semibold">{achievement.title}</span>
                      {achievement.earnedAt && (
                        <span className="max-w-[38%] shrink-0 pt-1 text-right text-caption text-label-secondary">
                          {formatDate(achievement.earnedAt, year)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {lockedAchievements.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowLocked((value) => !value)}
                  aria-expanded={showLocked}
                  className="touch flex min-h-[44px] items-center gap-1 self-start rounded-button px-1 text-caption font-semibold text-accent"
                >
                  <Icon icon={showLocked ? ChevronUp : ChevronDown} size={16} />
                  {showLocked ? ru.progress.lockedHide : ru.progress.lockedShow(lockedAchievements.length)}
                </button>
                {showLocked && (
                  <Card padding={1}>
                    <ul className="flex min-w-0 flex-col">
                      {lockedAchievements.map((achievement, index) => (
                        <li
                          key={achievement.id}
                          className={['flex min-w-0 items-start gap-2 p-1', index > 0 ? 'row-separator-icon' : ''].join(' ')}
                        >
                          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-fill text-label-secondary">
                            <Icon icon={Lock} size={15} />
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="break-words text-body font-semibold">{achievement.title}</span>
                            <span className="break-words text-caption text-label-secondary">{achievement.hint}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </>
            )}
          </section>

          <section aria-labelledby="supporting-details-title" className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowDetails((value) => !value)}
                aria-expanded={showDetails}
                className="touch flex min-h-[48px] items-center justify-between gap-2 rounded-card px-1 text-left"
              >
                <span className="flex min-w-0 flex-col">
                  <span id="supporting-details-title" className="text-title font-bold">Наблюдения и голоса</span>
                  <span className="text-caption text-label-secondary">Что помогает замечать свой рост</span>
                </span>
                <Icon icon={showDetails ? ChevronUp : ChevronDown} size={20} className="text-accent" />
              </button>
              {showDetails && (
                <div className="flex min-w-0 flex-col gap-2">
                  {coachCards.length > 0 && (
                    <Card padding={1} className="flex min-w-0 flex-col">
                      {coachCards.map((card, index) => (
                        <div key={card.text} className={['flex min-w-0 items-start gap-2 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                          <span className={['mt-1.5 size-1.5 shrink-0 rounded-full', TONE_DOT[card.tone]].join(' ')} aria-hidden="true" />
                          <p className="min-w-0 break-words text-body">{card.text}</p>
                        </div>
                      ))}
                    </Card>
                  )}
                  {moodInsight && (
                    <Card padding={2} className="flex min-w-0 items-start gap-2">
                      <Icon icon={Lightbulb} size={20} className="mt-0.5 text-warning" />
                      <p className="min-w-0 break-words text-body">
                        {ru.progress.moodInsight(formatDecimal(Math.abs(moodInsight.diff)), moodInsight.diff > 0)}
                      </p>
                    </Card>
                  )}
                  {votes.length > 0 && (
                    <Card padding={1}>
                      <p className="break-words px-1 pt-1 text-caption text-label-secondary">{ru.progress.votesHint}</p>
                      <ul className="flex min-w-0 flex-col">
                        {votes.map((vote, index) => (
                          <li key={vote.identity} className={['flex min-w-0 items-start justify-between gap-2 p-1', index > 0 ? 'row-separator' : ''].join(' ')}>
                            <span className="min-w-0 break-words text-body">{vote.identity}</span>
                            <span className="shrink-0 text-body font-bold tabular-nums text-accent">{ru.progress.votes(vote.votes)}</span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  )}
                </div>
              )}
          </section>

          <section aria-labelledby="records-title" className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowRecords((value) => !value)}
              aria-expanded={showRecords}
              className="touch flex min-h-[48px] items-center justify-between gap-2 rounded-card px-1 text-left"
            >
              <span id="records-title" className="text-title font-bold">{ru.progress.recordsTitle}</span>
              <span className="flex items-center gap-1 text-caption font-semibold text-accent">
                {showRecords ? 'Скрыть' : 'Показать'}
                <Icon icon={showRecords ? ChevronUp : ChevronDown} size={16} />
              </span>
            </button>
            {showRecords && (
              <Card padding={1} className="grid min-w-0 grid-cols-3">
                <RecordStat icon={Flame} tone="bg-warning/15 text-warning" value={records.bestStreak} label={ru.progress.recordStreak} />
                <RecordStat icon={CalendarCheck} tone="bg-ring-red/15 text-ring-red-label" value={records.doneDays} label={ru.progress.recordDays} />
                <RecordStat icon={Timer} tone="bg-ring-green/15 text-ring-green-label" value={records.minutes} label={ru.progress.recordMinutes} />
              </Card>
            )}
          </section>
        </Screen>
      </main>
      <TabBar active="progress" />
    </div>
  )
}
