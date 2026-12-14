import { Smile, Timer } from 'lucide-react'
import { formatDecimal, ru } from '../../content/ru'
import { Card, Icon, MoodFace, OrbitDial } from '../../design/components'
import type { WeekSummary } from '../../state/progress'
import { StatCell } from './StatCell'

/** Сравнение с прошлой неделей: рост выделен, спад — спокойным цветом. Две пустые недели не сравниваем. */
function Trend({ value, diff }: { value: number; diff: number }) {
  if (value === 0 && diff === 0) return null
  return (
    <span className={['text-caption tabular-nums', diff > 0 ? 'font-medium text-ring-green-label' : 'text-label-secondary'].join(' ')}>
      {ru.progress.weekCompare(diff)}
    </span>
  )
}

/** Итоги недели: кольцо привычек по плану (внутри — практика и настроение), рядом отметки, ниже два числа. */
export function WeekHero({ week }: { week: WeekSummary }) {
  const { habits, practice, mood } = week.rings
  const minutes = practice.hasPlan ? ru.today.ringMinutes(week.minutes, week.plannedMinutes) : `${week.minutes} ${ru.common.min}`
  const moodText = week.mood === null ? ru.progress.weekNoMood : ru.today.moodLabels[Math.round(week.mood) - 1]
  const moodNote = week.mood === null ? ru.progress.weekNoMoodHint : ru.progress.weekMoodOf(formatDecimal(week.mood))

  return (
    <Card padding={2} className="flex flex-col gap-2">
      {/* Крупный шрифт не наезжает на кольцо: текст уходит под него, кольцо встаёт по центру */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <OrbitDial
          size="var(--stride-dial-size-large)"
          main={{ ...habits, color: 'var(--color-accent)' }}
          inner={[
            { ...practice, color: 'var(--color-ring-green)' },
            { ...mood, color: 'var(--color-ring-blue)' },
          ]}
          label={ru.progress.weekDial(week.doneHabits, week.plannedHabits, minutes, moodText)}
          center={
            habits.hasPlan ? (
              <>
                <span className="text-large-title leading-none font-bold tabular-nums">{week.doneHabits}</span>
                <span className="text-caption text-label-secondary tabular-nums">{ru.progress.weekOf(week.plannedHabits)}</span>
              </>
            ) : (
              <span className="px-2 text-caption text-label-secondary">{ru.today.ringNothing}</span>
            )
          }
        />
        <div className="flex min-w-min flex-1 flex-col items-start gap-0.5">
          <span className="text-caption font-semibold uppercase text-accent">{ru.progress.weekHabits}</span>
          <span className="whitespace-nowrap text-body font-bold tabular-nums">{ru.progress.weekMarks(week.checkins)}</span>
          <Trend value={week.checkins} diff={week.checkinsDiff} />
          {habits.hasPlan && week.extraCheckins > 0 && (
            <span className="text-caption text-label-secondary tabular-nums">{ru.progress.weekExtra(week.extraCheckins)}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <StatCell
          label={ru.progress.weekPractice}
          dot="bg-ring-green"
          icon={<Icon icon={Timer} size={20} className="text-ring-green-label" />}
          value={minutes}
          note={<Trend value={week.minutes} diff={week.minutesDiff} />}
        />
        <StatCell
          label={ru.progress.weekMood}
          dot="bg-ring-blue"
          icon={week.mood === null ? <Icon icon={Smile} size={20} className="text-label-secondary" /> : <MoodFace score={week.mood} />}
          value={moodText}
          note={<span className="text-caption text-label-secondary tabular-nums">{moodNote}</span>}
        />
      </div>
    </Card>
  )
}
