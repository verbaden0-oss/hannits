import { useMemo } from 'react'
import type { Habit } from '../db/types'
import { groupByHabit, habitHistory, recentCheckins, type DayMark } from '../engine/history'
import { useDayStore } from './day'
import { useHabitStore } from './habits'

export interface PathHabit {
  habit: Habit
  current: number
  best: number
  /** Серия на паузе (пропущен день, «не пропускать дважды»). */
  paused: boolean
  /** Заморозка этой недели ещё не потрачена. */
  freezeAvailable: boolean
  /** Текущий уровень с единицы и всего уровней — для оборота плитки. */
  level: number
  levels: number
  /** Текст текущего уровня. */
  levelText: string
  /** Последние 7 дней привычки для оборота плитки. */
  history: DayMark[]
}

export interface PathView {
  habits: PathHabit[]
  archived: Habit[]
}

/** Данные вкладки «Путь»: активные привычки с сериями, историей и уровнями, архив. */
export function usePath(): PathView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
  const date = useDayStore((s) => s.date)
  return useMemo(() => {
    const recentByHabit = groupByHabit(recentCheckins(checkins, date))
    const active = habits
      .filter((h) => !h.archived)
      .map((habit) => ({
        habit,
        current: streaks[habit.id]?.current ?? 0,
        best: streaks[habit.id]?.best ?? 0,
        paused: streaks[habit.id]?.paused ?? false,
        freezeAvailable: streaks[habit.id]?.freezeAvailable ?? false,
        level: habit.level + 1,
        levels: habit.progression.length,
        levelText: habit.progression[habit.level] ?? habit.mini,
        history: habitHistory(habit, recentByHabit.get(habit.id) ?? [], date),
      }))
    return { habits: active, archived: habits.filter((h) => h.archived) }
  }, [habits, checkins, streaks, date])
}
