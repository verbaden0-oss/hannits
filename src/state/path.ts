import { useMemo } from 'react'
import type { Habit } from '../db/types'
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
}

export interface PathView {
  habits: PathHabit[]
  archived: Habit[]
}

/** Данные вкладки «Путь»: активные привычки с сериями и уровнями, архив. */
export function usePath(): PathView {
  const habits = useHabitStore((s) => s.habits)
  const streaks = useHabitStore((s) => s.streaks)
  return useMemo(() => {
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
      }))
    return { habits: active, archived: habits.filter((h) => h.archived) }
  }, [habits, streaks])
}
