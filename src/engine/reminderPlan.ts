/**
 * Автономное расписание напоминаний для приложения на iPhone.
 * Чистая функция: решает, что и когда поставить в очередь системы, но сама ничего не планирует.
 */

import type { Checkin, Habit, Task, Weekday } from '../db/types'
import { localDateTime, weekday, type DateString } from './dates'

export type ReminderTrigger =
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'weekly'; weekday: Weekday; hour: number; minute: number }
  | { type: 'once'; at: Date }

export type PlannedReminder =
  | { kind: 'daily'; trigger: ReminderTrigger }
  | { kind: 'habit'; habit: Habit; trigger: ReminderTrigger }
  | { kind: 'task'; task: Task; trigger: ReminderTrigger }

export interface ReminderPlanInput {
  habits: readonly Habit[]
  checkins: readonly Checkin[]
  tasks: readonly Task[]
  reminderTime: string | null
  date: DateString
  nowMs: number
  limit: number
}

/** Ближайшие задачи получают место раньше привычек: разовое напоминание нельзя потерять. */
const RESERVED_TASKS = 24

function parseClock(hhmm: string | null | undefined): { hour: number; minute: number } | null {
  const match = hhmm ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim()) : null
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null
}

function localTime(date: string | null, time: string | null, plusDays = 0): Date | null {
  const clock = parseClock(time)
  return date && clock ? localDateTime(date, clock.hour, clock.minute, plusDays) : null
}

/**
 * Привычка на каждый день занимает одно место, а не семь.
 * Если она уже отмечена сегодня, сегодняшнее напоминание переносится на неделю вперёд,
 * а при следующем открытии приложения расписание снова становится повторяющимся.
 */
function habitTriggers(habit: Habit, done: boolean, date: DateString, nowMs: number): ReminderTrigger[] {
  const clock = parseClock(habit.time)
  if (!clock) return []
  const todayAt = localTime(date, habit.time)
  const skipToday = done && todayAt !== null && todayAt.getTime() > nowMs
  if (!skipToday && new Set(habit.days).size === 7) return [{ type: 'daily', ...clock }]
  const wd = weekday(date)
  return habit.days.map((day): ReminderTrigger => {
    const nextWeek = skipToday && day === wd ? localTime(date, habit.time, 7) : null
    return nextWeek ? { type: 'once', at: nextWeek } : { type: 'weekly', weekday: day, ...clock }
  })
}

export function planReminders({ habits, checkins, tasks, reminderTime, date, nowMs, limit }: ReminderPlanInput): PlannedReminder[] {
  const daily = parseClock(reminderTime)
  const dailyItems: PlannedReminder[] = daily ? [{ kind: 'daily', trigger: { type: 'daily', ...daily } }] : []

  const taskItems = tasks
    .filter((task) => task.status === 'open' && (task.remindConfigured === true ? task.remind : Boolean(task.time)))
    .map((task) => ({ task, at: localTime(task.date, task.time) }))
    .filter((item): item is { task: Task; at: Date } => item.at !== null && item.at.getTime() > nowMs)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map(({ task, at }): PlannedReminder => ({ kind: 'task', task, trigger: { type: 'once', at } }))

  const done = new Set(checkins.filter((c) => c.date === date && c.status !== 'progress').map((c) => c.habitId))
  const habitItems = habits
    .filter((habit) => !habit.archived)
    .flatMap((habit) =>
      habitTriggers(habit, done.has(habit.id), date, nowMs).map((trigger): PlannedReminder => ({ kind: 'habit', habit, trigger })),
    )

  return [...dailyItems, ...taskItems.slice(0, RESERVED_TASKS), ...habitItems, ...taskItems.slice(RESERVED_TASKS)].slice(0, limit)
}
