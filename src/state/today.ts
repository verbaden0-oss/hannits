import { useMemo } from 'react'
import { addDays, weekday } from '../engine/dates'
import { dayRings, type DayRings } from '../engine/rings'
import { groupByHabit, habitHistory, isYesterdayOpen, pickDaily, recentCheckins, weekStrip, type DayMark, type WeekDay } from '../engine/history'
import { doneInWeek } from '../engine/streak'
import { ru } from '../content/ru'
import type { CheckinStatus, Habit, PlanStage, Reflection, Skill } from '../db/types'
import { useHabitStore } from './habits'
import { isCurrentStageSession, useSkillStore } from './skills'
import { useProfileStore } from './profile'
import { useDayStore } from './day'

export interface TodayHabit {
  habit: Habit
  /** Отметка сегодня: done / mini / miss / freeze или null. */
  status: CheckinStatus | null
  /** Запланирована ли привычка на сегодня. */
  scheduled: boolean
  streak: number
  /** Серия на паузе (один пропуск) — показать «не пропусти завтра». */
  paused: boolean
  /** Можно ли сегодня заморозить день (заморозка недели не использована). */
  canFreeze: boolean
  /** Вчера был день по плану, а отметки «сделано» нет — можно отметить задним числом. */
  yesterdayOpen: boolean
  /** Вчерашний день закрыт автозаморозкой — отметка за вчера вернёт её. */
  yesterdayFrozen: boolean
  /** Последние 7 дней привычки (для точек на плитке). */
  history: DayMark[]
  /** Подпись истории для диктора: «За 7 дней: 5 из 6». */
  historyLabel: string
  /** Цель счётчика за день (≥2) или null — обычная привычка. */
  target: number | null
  /** Накоплено за сегодня (для счётчика). */
  count: number
  /** Единица счётчика («стакан», «мин») или null. */
  unit: string | null
  /** Цель «N раз в неделю» (≥1) или null — обычное расписание. */
  weeklyTarget: number | null
  /** Выполнено за эту неделю (для недельной привычки). */
  weekDone: number
}

export interface Tip {
  title: string
  body: string
  why: string
}

export interface TodayPractice {
  skill: Skill
  stage: PlanStage
  /** Сессия по навыку сегодня уже была. */
  done: boolean
}

export interface TodayProposal {
  habit: Habit
  action: 'up' | 'down'
  /** Уровень, на который предлагается перейти. */
  next: string
}

export interface TodayView {
  date: string
  rings: DayRings
  /** Все активные привычки по времени. */
  habits: TodayHabit[]
  /** Запланированные на сегодня одним списком по времени (плитки). */
  scheduled: TodayHabit[]
  /** Активные, но не по плану сегодня. */
  others: TodayHabit[]
  plannedHabits: number
  doneHabits: number
  practice: TodayPractice[]
  plannedMinutes: number
  doneMinutes: number
  /** Минуты практики сегодня по навыкам (для оборота плитки). */
  minutesBySkill: Record<string, number>
  /** Неделя с понедельника: как прошёл каждый день. */
  week: WeekDay[]
  /** Есть ли в неделе хоть один день с планом — иначе полосу не показываем. */
  hasWeekHistory: boolean
  /** Совет дня (по кругу, один в день). */
  tip: Tip | null
  reflection: Reflection | null
  /** Карточек всех навыков, которые пора повторить. */
  dueCards: number
  proposals: TodayProposal[]
  allHabitsDone: boolean
  /** Закрыты все три кольца. */
  allRingsDone: boolean
  /** Имя из профиля для приветствия. */
  name: string
  toggle(habitId: string): Promise<void>
  /** +1 для привычки-счётчика. */
  bump(habitId: string): Promise<void>
}

/**
 * Готовые данные экрана «Сегодня»: кольца, привычки по времени суток, практика, рефлексия,
 * предложения уровня. Экран ничего не считает сам (PLAN §1).
 */
export function useToday(): TodayView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
  const proposalMap = useHabitStore((s) => s.proposals)
  const toggle = useHabitStore((s) => s.toggleCheckin)
  const bump = useHabitStore((s) => s.bumpCount)
  const skills = useSkillStore((s) => s.skills)
  const sessions = useSkillStore((s) => s.sessions)
  const cards = useSkillStore((s) => s.cards)
  const reflections = useProfileStore((s) => s.reflections)
  const name = useProfileStore((s) => s.profile.name)
  const date = useDayStore((s) => s.date)

  return useMemo(() => {
    const wd = weekday(date)

    const yesterday = addDays(date, -1)
    const statusByHabit = new Map<string, CheckinStatus>()
    const countByHabit = new Map<string, number>()
    /** Статус за вчера: done/mini/miss закрывают день, freeze оставляет возможность вернуть заморозку. */
    const yesterdayStatusByHabit = new Map<string, CheckinStatus>()
    // Экрану нужны только последние 7 дней: за годы отметок набираются тысячи.
    const recent = recentCheckins(checkins, date)
    const recentByHabit = groupByHabit(recent)
    for (const c of recent) {
      if (c.date === date) {
        statusByHabit.set(c.habitId, c.status)
        if (c.count !== undefined) countByHabit.set(c.habitId, c.count)
      }
      if (c.date === yesterday) yesterdayStatusByHabit.set(c.habitId, c.status)
    }

    const rows: TodayHabit[] = habits
      .filter((h) => !h.archived)
      .map((habit) => {
        const streak = streaks[habit.id]
        const entries = recentByHabit.get(habit.id) ?? []
        const history = habitHistory(habit, entries, date)
        const historyDone = history.filter((m) => m === 'done').length
        const historyPlanned = history.filter((m) => m !== 'off' && m !== 'none').length
        const todayStatus = statusByHabit.get(habit.id) ?? null
        const target = habit.targetCount && habit.targetCount >= 2 ? habit.targetCount : null
        const count = target
          ? (countByHabit.get(habit.id) ?? (todayStatus === 'done' ? target : todayStatus === 'mini' ? 1 : 0))
          : 0
        // «N раз в неделю»: цель — N выполнений за неделю в любые дни; при достижении — «сделано» на всю неделю.
        const weeklyTarget = habit.weeklyTarget && habit.weeklyTarget >= 1 ? habit.weeklyTarget : null
        const weekDone = weeklyTarget ? doneInWeek(entries, date) : 0
        const weekReached = weeklyTarget !== null && weekDone >= weeklyTarget
        const status = weeklyTarget && weekReached ? 'done' : todayStatus
        // «Сделал вчера» — день без done/mini/miss, начиная с max(createdAt, restoredAt); поверх freeze вернёт заморозку.
        const yesterdayStatus = yesterdayStatusByHabit.get(habit.id) ?? null
        const yesterdayOpen = !weeklyTarget && isYesterdayOpen(habit, date, yesterdayStatus)
        const yesterdayFrozen = yesterdayOpen && yesterdayStatus === 'freeze'
        return {
          habit,
          scheduled: weeklyTarget ? true : habit.days.includes(wd),
          status,
          streak: streak?.current ?? 0,
          paused: streak?.paused ?? false,
          canFreeze: streak?.freezeAvailable ?? true,
          yesterdayOpen,
          yesterdayFrozen,
          history,
          historyLabel: ru.today.weekDone(historyDone, historyPlanned),
          target,
          count,
          unit: habit.unit ?? null,
          weeklyTarget,
          weekDone,
        }
      })
      .sort((a, b) => (a.habit.time ?? '99:99').localeCompare(b.habit.time ?? '99:99'))

    const scheduled = rows.filter((r) => r.scheduled)
    const others = rows.filter((r) => !r.scheduled)
    const isDone = (r: TodayHabit) => r.status === 'done' || r.status === 'mini'
    const doneHabits = scheduled.filter(isDone).length

    const todaySessions = sessions.filter((s) => s.date === date)
    const practice: TodayPractice[] = []
    let plannedMinutes = 0
    for (const skill of skills) {
      if (!skill.days.includes(wd)) continue
      const skillToday = todaySessions.filter((s) => s.skillId === skill.id)
      const stage = skill.stages[skill.currentStage]
      const switchedAfterTodaySession =
        skill.stageStartedAt === date &&
        skill.currentStage > 0 &&
        skillToday.length > 0 &&
        !skillToday.some((s) => isCurrentStageSession(skill, s))
      if (stage) {
        practice.push({ skill, stage, done: skillToday.length > 0 })
      }
      const ringStage = switchedAfterTodaySession ? skill.stages[skill.currentStage - 1] ?? stage : stage
      if (ringStage) plannedMinutes += ringStage.minutes
    }
    const doneMinutes = todaySessions.reduce((sum, s) => sum + s.minutes, 0)
    const minutesBySkill: Record<string, number> = {}
    for (const s of todaySessions) minutesBySkill[s.skillId] = (minutesBySkill[s.skillId] ?? 0) + s.minutes
    const reflection = reflections.find((r) => r.date === date) ?? null

    const rings = dayRings({ plannedHabits: scheduled.length, doneHabits, plannedMinutes, doneMinutes, reflectionDone: reflection !== null })

    const proposals: TodayProposal[] = []
    for (const r of rows) {
      const action = proposalMap[r.habit.id]
      if (!action) continue
      const next = r.habit.progression[action === 'up' ? r.habit.level + 1 : r.habit.level - 1]
      if (next) proposals.push({ habit: r.habit, action, next })
    }

    const allHabitsDone = scheduled.length > 0 && doneHabits === scheduled.length
    const week = weekStrip(
      habits.filter((h) => !h.archived),
      recent,
      date,
    )
    return {
      date,
      rings,
      habits: rows,
      scheduled,
      others,
      plannedHabits: scheduled.length,
      doneHabits,
      practice,
      plannedMinutes,
      doneMinutes,
      minutesBySkill,
      week,
      hasWeekHistory: week.some((d) => d.ratio !== null),
      tip: pickDaily(ru.tips, date),
      reflection,
      dueCards: cards.filter((c) => c.dueDate <= date).length,
      proposals,
      allHabitsDone,
      allRingsDone: allHabitsDone && rings.green.complete && reflection !== null,
      name,
      toggle,
      bump,
    }
  }, [date, habits, checkins, streaks, proposalMap, skills, sessions, cards, reflections, name, toggle, bump])
}
