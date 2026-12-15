/** Следующий шаг дня для карточки «Сейчас»; пересчитывается и при смене часа. */

import { useMemo } from 'react'
import { selectNowStep, type NowStep } from '../engine/nowStep'
import { useHour } from './clock'
import type { PlanDayView } from './planView'
import type { TodayView } from './today'

export function useNowStep(view: TodayView, plan: PlanDayView): NowStep | null {
  const hour = useHour()
  return useMemo(
    () =>
      selectNowStep({
        hour,
        habits: view.scheduled.map((row) => {
          const resolved =
            row.target !== null
              ? row.count >= row.target ||
                row.status === 'done' ||
                row.status === 'mini' ||
                row.status === 'miss' ||
                row.status === 'freeze'
              : row.status !== null && row.status !== 'progress'
          return {
            id: row.habit.id,
            title: row.habit.title,
            time: row.habit.time ?? null,
            done: resolved,
            counter: row.target !== null ? { count: row.count, target: row.target, unit: row.unit } : null,
          }
        }),
        tasks: [...plan.timed, ...plan.anytime].map((task) => ({ id: task.id, title: task.title, time: task.time })),
        practice: view.practice.map((row) => ({ id: row.skill.id, title: row.skill.title, done: row.done })),
        reflectionDone: view.reflection !== null,
      }),
    [view, plan, hour],
  )
}