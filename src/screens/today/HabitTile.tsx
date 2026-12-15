import { Flame, Snowflake } from 'lucide-react'
import { ru } from '../../content/ru'
import { EntityTile, HabitIcon, Icon, habitColor, type ActionMenuProps } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import type { TodayHabit } from '../../state/today'
import type { DayMark } from '../../engine/history'
import { generateHabitTileAdvice } from '../../engine/coach/tileAdvice'
import { requestTileAdvice } from '../../state/coachTileAdvice'

/** Вид точки истории: сделано — цвет привычки, заморозка — голубая, пропуск — серая, сегодня — контур, не по плану — едва видна. */
const DOT_CLASS: Record<DayMark, string> = {
  done: 'bg-current',
  freeze: 'bg-ring-blue',
  miss: 'bg-fill',
  pending: 'border border-current',
  off: 'bg-fill opacity-40',
  none: 'opacity-0',
}

/** Последние 7 дней привычки точками — используются на обороте «Пути» и в шторке плана. */
export function HistoryDots({ marks, color }: { marks: DayMark[]; color: string }) {
  return (
    <span className="mt-0.5 flex items-center gap-0.5" style={{ color }} aria-hidden="true">
      {marks.map((mark, i) => (
        <span key={i} className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', DOT_CLASS[mark]].join(' ')} />
      ))}
    </span>
  )
}

export interface HabitTileProps {
  row: TodayHabit
  /** Не по плану сегодня: плитка приглушена, касание открывает детали плана. */
  muted?: boolean
  wide?: boolean
  onToggle: () => void
  /** +1 для привычки-счётчика. */
  onCount: () => void
  onOpenDetails: () => void
  menu: ActionMenuProps
}

/**
 * Плитка привычки на базе единого EntityTile:
 * чистое лицо (иконка, название, одна строка мета + серия, полоса прогресса только у счётчика/недельной),
 * 1 тап — отметка, «…» — выпадающее ActionMenu.
 */
export function HabitTile({ row, muted = false, wide = false, onToggle, onCount, onOpenDetails, menu }: HabitTileProps) {
  const { habit, status, streak, paused, target, count } = row
  const isCounter = target !== null
  const weekly = row.weeklyTarget !== null
  const weekTarget = row.weeklyTarget ?? 0
  const done = status === 'done' || status === 'mini' || (isCounter && count >= (target ?? 0))
  const color = habitColor(habit.color)

  const metaText =
    status === 'miss'
      ? ru.today.tileMissed
      : isCounter
        ? ru.today.counter(count, target ?? 0, row.unit)
        : weekly
          ? ru.today.weekly(row.weekDone, weekTarget)
          : (habit.time ?? habit.progression[habit.level] ?? habit.mini)

  const progress = isCounter ? count / (target ?? 1) : weekly ? row.weekDone / (weekTarget || 1) : null

  const leading = (
    <>
      <HabitIcon name={habit.icon} color={habit.color} />
      {status === 'freeze' && <Icon icon={Snowflake} size={16} className="ml-1 mt-0.5 text-ring-blue-label" />}
    </>
  )

  const meta = (
    <>
      <span className="truncate tabular-nums">{metaText}</span>
      {streak > 0 && (
        <span className={['inline-flex shrink-0 items-center gap-0.5', paused ? 'text-label-secondary' : 'text-warning'].join(' ')}>
          <Icon icon={Flame} size={13} />
          {streak}
        </span>
      )}
    </>
  )

  const doneMeta = (
    <>
      <span className="truncate">
        {isCounter
          ? status === 'mini' && count < (target ?? 0)
            ? `${ru.today.tileMini} · ${ru.today.counter(count, target ?? 0, row.unit)}`
            : ru.today.counterDone(target ?? 0, row.unit)
          : weekly
            ? ru.today.weeklyDone(weekTarget)
            : status === 'mini'
              ? ru.today.tileMini
              : ru.today.tileDone}
      </span>
      {streak > 0 && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-warning">
          <Icon icon={Flame} size={13} />
          {weekly ? ru.today.streakWeeks(streak) : ru.today.streak(streak)}
        </span>
      )}
    </>
  )

  const advice = generateHabitTileAdvice({
    habit,
    streak,
    done,
    lexicon: ru.coachAi.habitAdvice,
  })
  const adviceTarget = {
    id: habit.id,
    kind: 'habit' as const,
    title: habit.title,
    details: {
      mini: habit.mini,
      time: habit.time,
      anchor: habit.anchor,
      fallback: habit.fallback,
      streak,
    },
  }

  return (
    <EntityTile
      flipped={done}
      toggle={!muted}
      muted={muted}
      wide={wide}
      color={color}
      advice={advice}
      requestAdvice={() => requestTileAdvice(adviceTarget)}
      requestAdviceKey={JSON.stringify(adviceTarget)}
      label={
        isCounter
          ? `${habit.title}. ${ru.today.counter(count, target ?? 0, row.unit)}`
          : weekly
            ? `${habit.title}. ${ru.today.weekly(row.weekDone, weekTarget)}`
            : `${habit.title}. ${row.historyLabel}`
      }
      leading={leading}
      title={habit.title}
      meta={meta}
      progress={progress}
      doneMeta={doneMeta}
      menu={menu}
      onPress={() => {
        if (muted) return onOpenDetails()
        if (isCounter) {
          if (done) return
          haptic(count + 1 >= (target ?? 0) ? HAPTIC_SUCCESS : 10)
          return onCount()
        }
        haptic(done ? 10 : HAPTIC_SUCCESS)
        onToggle()
      }}
    />
  )
}
