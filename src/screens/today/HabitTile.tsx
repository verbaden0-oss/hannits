import { Check, Ellipsis, Flame, Plus, Snowflake } from 'lucide-react'
import { ru } from '../../content/ru'
import { FlipTile, HabitIcon, Icon, habitColor } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import type { TodayHabit } from '../../state/today'
import type { DayMark } from '../../engine/history'

/** Вид точки истории: сделано — цвет привычки, заморозка — голубая, пропуск — серая, сегодня — контур, не по плану — едва видна. */
const DOT_CLASS: Record<DayMark, string> = {
  done: 'bg-current',
  freeze: 'bg-ring-blue',
  miss: 'bg-fill',
  pending: 'border border-current',
  off: 'bg-fill opacity-40',
  none: 'opacity-0',
}

/** Последние 7 дней привычки точками — ритм виден с первого взгляда. */
function HistoryDots({ marks, color }: { marks: DayMark[]; color: string }) {
  return (
    <span className="mt-1 flex items-center gap-0.5" style={{ color }} aria-hidden="true">
      {marks.map((mark, i) => (
        <span key={i} className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', DOT_CLASS[mark]].join(' ')} />
      ))}
    </span>
  )
}

export interface HabitTileProps {
  row: TodayHabit
  /** Не по плану сегодня: плитка приглушена, касание открывает действия. */
  muted?: boolean
  onToggle: () => void
  /** +1 для привычки-счётчика. */
  onCount: () => void
  onOpen: () => void
}

/**
 * Плитка привычки: касание — отметка (плитка переворачивается), «…» — действия и план.
 * Для счётчика касание добавляет +1, пока не наберётся цель дня.
 */
export function HabitTile({ row, muted = false, onToggle, onCount, onOpen }: HabitTileProps) {
  const { habit, status, streak, paused, target, count } = row
  const isCounter = target !== null
  const weekly = row.weeklyTarget !== null
  const weekTarget = row.weeklyTarget ?? 0
  const done = isCounter ? count >= (target ?? 0) : status === 'done' || status === 'mini'
  const color = habitColor(habit.color)

  const meta = status === 'miss'
    ? ru.today.tileMissed
    : isCounter
      ? ru.today.counter(count, target ?? 0, row.unit)
      : weekly
        ? ru.today.weekly(row.weekDone, weekTarget)
        : (habit.time ?? habit.progression[habit.level] ?? habit.mini)

  const front = (
    <>
      <div className="flex items-start">
        <HabitIcon name={habit.icon} color={habit.color} />
        {status === 'freeze' && <Icon icon={Snowflake} size={16} className="ml-1 mt-0.5 text-ring-blue-label" />}
        {isCounter && <Icon icon={Plus} size={18} className="ml-auto mt-0.5 text-label-secondary" />}
      </div>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{habit.title}</span>
      <span className="flex items-center gap-1 text-caption text-label-secondary">
        <span className="truncate tabular-nums">{meta}</span>
        {streak > 0 && (
          <span className={['inline-flex shrink-0 items-center gap-0.5', paused ? 'text-label-secondary' : 'text-warning'].join(' ')}>
            <Icon icon={Flame} size={13} />
            {streak}
          </span>
        )}
      </span>
      {isCounter || weekly ? (
        <span className="mt-1 h-1 w-full overflow-hidden rounded-full bg-fill" aria-hidden="true">
          <span
            className="block h-full rounded-full"
            style={{ width: `${Math.min(100, ((isCounter ? count / (target ?? 1) : row.weekDone / (weekTarget || 1))) * 100)}%`, backgroundColor: color }}
          />
        </span>
      ) : (
        <HistoryDots marks={row.history} color={color} />
      )}
    </>
  )

  const back = (
    <>
      <span className="flex size-[var(--stride-tile-check)] items-center justify-center rounded-full text-on-accent" style={{ backgroundColor: color }}>
        <Icon icon={Check} size={26} strokeWidth={3} />
      </span>
      <span className="mt-auto line-clamp-2 text-body font-semibold">{habit.title}</span>
      <span className="flex items-center gap-1 text-caption text-label-secondary">
        <span className="truncate">
          {isCounter ? ru.today.counterDone(target ?? 0, row.unit) : weekly ? ru.today.weeklyDone(weekTarget) : status === 'mini' ? ru.today.tileMini : ru.today.tileDone}
        </span>
        {streak > 0 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-warning">
            <Icon icon={Flame} size={13} />
            {weekly ? ru.today.streakWeeks(streak) : ru.today.streak(streak)}
          </span>
        )}
      </span>
    </>
  )

  return (
    <FlipTile
      flipped={done}
      toggle={!muted}
      muted={muted}
      color={color}
      label={
        isCounter
          ? `${habit.title}. ${ru.today.counter(count, target ?? 0, row.unit)}`
          : weekly
            ? `${habit.title}. ${ru.today.weekly(row.weekDone, weekTarget)}`
            : `${habit.title}. ${row.historyLabel}`
      }
      front={front}
      back={back}
      onPress={() => {
        if (muted) return onOpen()
        if (isCounter) {
          if (done) return
          haptic(count + 1 >= (target ?? 0) ? HAPTIC_SUCCESS : 10)
          return onCount()
        }
        haptic(done ? 10 : HAPTIC_SUCCESS)
        onToggle()
      }}
      corner={
        <button
          type="button"
          onClick={onOpen}
          aria-haspopup="dialog"
          aria-label={ru.today.tileMore(habit.title)}
          className="touch flex items-center justify-center text-label-secondary"
        >
          <Icon icon={Ellipsis} size={22} />
        </button>
      }
    />
  )
}
