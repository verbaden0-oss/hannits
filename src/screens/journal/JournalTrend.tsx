import { ru } from '../../content/ru'
import { Card } from '../../design/components'
import type { JournalMetric, JournalTrendDay } from '../../engine/journal'

const MAX_MOOD = 5

function barTone(average: number): string {
  if (average >= 4) return 'bg-ring-green'
  return average >= 3 ? 'bg-accent' : 'bg-warning'
}

/** Настроение за две недели столбиками и средние значения одной строкой. */
export function JournalTrend({ days, averages, dayLabel }: {
  days: JournalTrendDay[]
  averages: Record<JournalMetric, number | null>
  dayLabel: (date: string) => string
}) {
  const summary = [
    averages.mood !== null ? ru.journal.trendMood(averages.mood) : null,
    averages.energy !== null ? ru.journal.trendEnergy(averages.energy) : null,
    averages.stress !== null ? ru.journal.trendStress(averages.stress) : null,
  ].flatMap((part) => part ?? []).join(' · ')

  return (
    <Card className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-1">
        <span className="shrink-0 text-caption font-semibold uppercase text-label-secondary">{ru.journal.trendTitle}</span>
        <span className="text-caption tabular-nums text-label-secondary">{summary}</span>
      </div>
      <div className="flex h-8 items-stretch gap-0.5">
        {days.map((day) => (
          <div
            key={day.date}
            role="img"
            aria-label={ru.journal.trendAria(dayLabel(day.date), day.average)}
            className="flex flex-1 flex-col items-center justify-end"
          >
            {day.average === null ? (
              <div className="size-1 rounded-full bg-fill" />
            ) : (
              <div
                className={['w-full rounded-full', barTone(day.average)].join(' ')}
                style={{ height: `${Math.round((day.average / MAX_MOOD) * 100)}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-1 text-tab-label tabular-nums text-label-secondary">
        <span>{dayLabel(days[0].date)}</span>
        <span>{ru.journal.today}</span>
      </div>
    </Card>
  )
}
