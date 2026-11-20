import { useEffect, useMemo, useState } from 'react'
import { addDays, today, weekday } from '../engine/dates'
import { dayRings, type DayRings } from '../engine/rings'
import { habitHistory, isYesterdayOpen, pickDaily, weekStrip, type DayMark, type WeekDay } from '../engine/history'
import { doneInWeek } from '../engine/streak'
import { ru } from '../content/ru'
import type { CheckinStatus, Habit, PlanStage, Reflection, Skill } from '../db/types'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'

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


/** Следит за сменой дня (полночь, возвращение в приложение) и перечитывает хранилища под новую дату. */
function useCurrentDate(): string {
  const [currentDate, setCurrentDate] = useState(today)
  useEffect(() => {
    let shown = today()
    const check = () => {
      const now = today()
      if (now === shown) return
      // Сначала пересчёт хранилищ под новый день, потом смена даты — без мгновения со вчерашними отметками.
      shown = now
      void Promise.all([useHabitStore.getState().load(), useSkillStore.getState().load()]).then(() => setCurrentDate(now))
    }
    const timer = setInterval(check, 10_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])
  return currentDate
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
  const date = useCurrentDate()

  return useMemo(() => {
    const wd = weekday(date)

    const yesterday = addDays(date, -1)
    const statusByHabit = new Map<string, CheckinStatus>()
    const countByHabit = new Map<string, number>()
    /** Любая отметка за вчера — день закрыт, «Сделал вчера» не предлагаем (включая явный пропуск и заморозку). */
    const yesterdayMarked = new Set<string>()
    for (const c of checkins) {
      if (c.date === date) {
        statusByHabit.set(c.habitId, c.status)
        if (c.count !== undefined) countByHabit.set(c.habitId, c.count)
      }
      if (c.date === yesterday) yesterdayMarked.add(c.habitId)
    }

    const rows: TodayHabit[] = habits
      .filter((h) => !h.archived)
      .map((habit) => {
        const streak = streaks[habit.id]
        const history = habitHistory(habit, checkins, date)
        const historyDone = history.filter((m) => m === 'done').length
        const historyPlanned = history.filter((m) => m !== 'off' && m !== 'none').length
        const todayStatus = statusByHabit.get(habit.id) ?? null
        const target = habit.targetCount && habit.targetCount >= 2 ? habit.targetCount : null
        const count = target ? (countByHabit.get(habit.id) ?? (todayStatus === 'done' ? target : 0)) : 0
        // «N раз в неделю»: цель — N выполнений за неделю в любые дни; при достижении — «сделано» на всю неделю.
        const weeklyTarget = habit.weeklyTarget && habit.weeklyTarget >= 1 ? habit.weeklyTarget : null
        const weekDone = weeklyTarget ? doneInWeek(checkins.filter((c) => c.habitId === habit.id), date) : 0
        const weekReached = weeklyTarget !== null && weekDone >= weeklyTarget
        const status = weeklyTarget && weekReached ? 'done' : todayStatus
        // «Сделал вчера» — только день без ЛЮБОЙ отметки, начиная с max(createdAt, restoredAt) (Z6).
        const yesterdayOpen = !weeklyTarget && isYesterdayOpen(habit, date, yesterdayMarked.has(habit.id))
        return {
          habit,
          scheduled: weeklyTarget ? true : habit.days.includes(wd),
          status,
          streak: streak?.current ?? 0,
          paused: streak?.paused ?? false,
          canFreeze: streak?.freezeAvailable ?? true,
          yesterdayOpen,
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
    for (const skill of skills) {
      const stage = skill.stages[skill.currentStage]
      if (!stage || !skill.days.includes(wd)) continue
      practice.push({ skill, stage, done: todaySessions.some((s) => s.skillId === skill.id) })
    }
    const plannedMinutes = practice.reduce((sum, p) => sum + p.stage.minutes, 0)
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
      checkins,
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
