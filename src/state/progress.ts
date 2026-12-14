import { useMemo } from 'react'
import type { Checkin, Habit, Reflection, Session, Skill } from '../db/types'
import { addDays, eachDay, startOfWeek, today, weekday } from '../engine/dates'
import { ACHIEVEMENT_IDS, type AchievementId } from '../engine/rewards'
import { computeStreak, type StreakResult } from '../engine/streak'
import { identityVotes, moodInsight, type DayMood, type IdentityVotes, type MoodInsight } from '../engine/insights'
import { ru } from '../content/ru'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'

/** День тепловой карты (совпадает по форме с HeatMap: дизайн-система не зависит от хранилищ). */
export interface HeatDay {
  date: string
  /** 0..1 — доля выполненного; null — ничего не было запланировано. */
  value: number | null
  /** День ещё не наступил. */
  future?: boolean
}

export interface AchievementRow {
  id: AchievementId
  title: string
  hint: string
  earnedAt: string | null
  /** Сколько дней серии уже есть из нужных; null — награда за один раз, доли у неё нет. */
  progress: { value: number; target: number } | null
}

/** Доля для кольца. hasPlan: false — сравнивать не с чем, кольцо пустое и серое. */
export interface WeekShare {
  ratio: number
  hasPlan: boolean
}

export interface WeekSummary {
  checkins: number
  checkinsDiff: number
  minutes: number
  minutesDiff: number
  /** Среднее настроение 1–5 или null. */
  mood: number | null
  /** Привычки по плану с понедельника по сегодня и сколько из них сделано. */
  plannedHabits: number
  doneHabits: number
  /** Отметки не по плану: лишний день или сверх недельной цели. */
  extraCheckins: number
  /** Минуты практики по плану с понедельника по сегодня; 0 — плана нет. */
  plannedMinutes: number
  rings: { habits: WeekShare; practice: WeekShare; mood: WeekShare }
}

export interface ProgressView {
  heat: HeatDay[]
  achievements: AchievementRow[]
  /** Полученные достижения — компактным списком на экране. */
  earnedAchievements: AchievementRow[]
  /** Ещё не полученные — по раскрытию. */
  lockedAchievements: AchievementRow[]
  /** Сколько достижений получено. */
  earnedCount: number
  /** Рекорды: лучшая серия среди привычек, дней с отметкой и минут практики за всё время. */
  records: { bestStreak: number; doneDays: number; minutes: number }
  week: WeekSummary
  /** Голоса за идентичности (отметки «сделано»/«мини» за всё время). */
  votes: IdentityVotes[]
  /** Настроение и выполнение привычек за 4 недели; null — данных мало или связи нет. */
  moodInsight: MoodInsight | null
}

/** Сколько дней смотреть для вывода о настроении. */
const INSIGHT_DAYS = 28

const HEAT_WEEKS = 53

/** Награды за серию: нужно дней подряд (правила выдачи — engine/rewards.ts). */
export const STREAK_TARGETS: Partial<Record<AchievementId, number>> = { 'streak-7': 7, 'streak-30': 30, 'streak-100': 100 }

/** Верх шкалы настроения. */
const MOOD_MAX = 5

type DoneByDate = ReadonlyMap<string, ReadonlySet<string>>

function isDone(c: Checkin): boolean {
  return c.status === 'done' || c.status === 'mini'
}

function isWeekly(habit: Habit): boolean {
  return Boolean(habit.weeklyTarget && habit.weeklyTarget >= 1)
}

function share(done: number, planned: number): WeekShare {
  return planned > 0 ? { ratio: Math.min(1, done / planned), hasPlan: true } : { ratio: 0, hasPlan: false }
}

/** Привычки по плану на день. Архивная считается, только если в этот день её сделали. */
function habitsPlannedOn(habits: readonly Habit[], date: string, done: ReadonlySet<string> | undefined): Habit[] {
  const wd = weekday(date)
  return habits.filter((h) => h.createdAt <= date && h.days.includes(wd) && (!h.archived || done?.has(h.id)))
}

/**
 * Привычки с понедельника по `date`: сколько было по плану и сколько из них сделано.
 * «N раз в неделю» — не больше N и не больше прошедших дней, как в сводке недели (engine/coach/weekly.ts):
 * её `days` — все семь дней, и три выполнения из трёх выглядели бы как три из семи.
 */
export function weekHabitPlan(habits: readonly Habit[], doneByDate: DoneByDate, date: string): { planned: number; done: number } {
  const days = eachDay(startOfWeek(date), date)
  const daily = habits.filter((h) => !isWeekly(h))
  let planned = 0
  let done = 0
  for (const d of days) {
    const marks = doneByDate.get(d)
    const plan = habitsPlannedOn(daily, d, marks)
    planned += plan.length
    done += plan.filter((h) => marks?.has(h.id)).length
  }
  for (const h of habits) {
    if (!isWeekly(h)) continue
    const open = days.filter((d) => d >= h.createdAt)
    const made = open.filter((d) => doneByDate.get(d)?.has(h.id)).length
    const goal = Math.min(h.archived ? made : open.length, h.weeklyTarget ?? 0)
    planned += goal
    done += Math.min(made, goal)
  }
  return { planned, done }
}

/**
 * Минуты практики по плану с понедельника по `date` — правило «Сегодня»: в свой день навык занимает
 * минуты текущего этапа. До перехода на этот этап действовал предыдущий.
 */
export function weekPlannedMinutes(skills: readonly Skill[], date: string): number {
  let minutes = 0
  for (const d of eachDay(startOfWeek(date), date)) {
    const wd = weekday(d)
    for (const skill of skills) {
      if (d < skill.createdAt || !skill.days.includes(wd)) continue
      const before = skill.currentStage > 0 && d < (skill.stageStartedAt ?? skill.createdAt)
      minutes += skill.stages[before ? skill.currentStage - 1 : skill.currentStage]?.minutes ?? 0
    }
  }
  return minutes
}

export interface WeekInput {
  date: string
  habits: readonly Habit[]
  checkins: readonly Checkin[]
  doneByDate: DoneByDate
  skills: readonly Skill[]
  sessions: readonly Session[]
  reflections: readonly Reflection[]
}

/** Итоги недели: отметки, минуты и настроение, сравнение с прошлой неделей и доли для колец. */
export function summarizeWeek({ date, habits, checkins, doneByDate, skills, sessions, reflections }: WeekInput): WeekSummary {
  const thisWeek = startOfWeek(date)
  const lastWeek = addDays(thisWeek, -7)
  const inRange = (d: string, from: string) => d >= from && d < addDays(from, 7)
  const countCheckins = (from: string) => checkins.filter((c) => isDone(c) && inRange(c.date, from)).length
  const countMinutes = (from: string) => sessions.filter((s) => inRange(s.date, from)).reduce((sum, s) => sum + s.minutes, 0)
  const moods = reflections.filter((r) => inRange(r.date, thisWeek)).map((r) => r.mood)

  const count = countCheckins(thisWeek)
  const minutes = countMinutes(thisWeek)
  const mood = moods.length > 0 ? moods.reduce((a, b) => a + b, 0) / moods.length : null
  const plan = weekHabitPlan(habits, doneByDate, date)
  const plannedMinutes = weekPlannedMinutes(skills, date)

  return {
    checkins: count,
    checkinsDiff: count - countCheckins(lastWeek),
    minutes,
    minutesDiff: minutes - countMinutes(lastWeek),
    mood,
    plannedHabits: plan.planned,
    doneHabits: plan.done,
    extraCheckins: Math.max(0, count - plan.done),
    plannedMinutes,
    rings: {
      habits: share(plan.done, plan.planned),
      practice: share(minutes, plannedMinutes),
      mood: share(mood ?? 0, mood === null ? 0 : MOOD_MAX),
    },
  }
}

/**
 * Лучшая серия в днях — по ней выдаются награды (state/profile.ts).
 * У привычек «N раз в неделю» в `streaks` лежат недели, поэтому дни для них считаются отдельно.
 */
export function bestDayStreak(
  habits: readonly Habit[],
  checkins: readonly Checkin[],
  streaks: Readonly<Record<string, StreakResult>>,
  date: string,
): number {
  return habits.reduce((top, h) => {
    const known = isWeekly(h) ? undefined : streaks[h.id]
    const streak = known ?? computeStreak(h.days, checkins.filter((c) => c.habitId === h.id), date, h.createdAt)
    return Math.max(top, streak.best)
  }, 0)
}

/** Данные экрана «Прогресс»: карта года, итоги недели, голоса, достижения. */
export function useProgress(): ProgressView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
  const skills = useSkillStore((s) => s.skills)
  const sessions = useSkillStore((s) => s.sessions)
  const reflections = useProfileStore((s) => s.reflections)
  const earned = useProfileStore((s) => s.profile.achievements)
  const profileIdentity = useProfileStore((s) => s.profile.identity)

  return useMemo(() => {
    const date = today()
    const doneByDate = new Map<string, Set<string>>()
    for (const c of checkins) {
      if (!isDone(c)) continue
      const set = doneByDate.get(c.date) ?? new Set<string>()
      set.add(c.habitId)
      doneByDate.set(c.date, set)
    }

    const start = addDays(startOfWeek(date), -7 * (HEAT_WEEKS - 1))
    const heat: HeatDay[] = []
    for (let i = 0; i < HEAT_WEEKS * 7; i++) {
      const d = addDays(start, i)
      if (d > date) {
        heat.push({ date: d, value: null, future: true })
        continue
      }
      const marks = doneByDate.get(d)
      const planned = habitsPlannedOn(habits, d, marks)
      const done = marks?.size ?? 0
      heat.push({ date: d, value: planned.length === 0 ? (done > 0 ? 1 : null) : Math.min(1, done / planned.length) })
    }

    const bestDays = bestDayStreak(habits, checkins, streaks, date)
    const achievements: AchievementRow[] = ACHIEVEMENT_IDS.map((id) => {
      const target = STREAK_TARGETS[id]
      return {
        id,
        ...ru.achievements[id],
        earnedAt: earned[id] ?? null,
        progress: target === undefined ? null : { value: Math.min(bestDays, target), target },
      }
    })

    const week = summarizeWeek({ date, habits, checkins, doneByDate, skills, sessions, reflections })

    // Голос — у идентичности привычки, а если её нет — у идентичности из профиля.
    const identityOf = new Map(habits.map((h) => [h.id, h.identity ?? profileIdentity]))
    const votes = identityVotes(checkins.filter(isDone).map((c) => ({ identity: identityOf.get(c.habitId) ?? null })))

    const ratioByDate = new Map(heat.map((h) => [h.date, h.value]))
    const from = addDays(date, -INSIGHT_DAYS)
    const moodDays: DayMood[] = []
    for (const r of reflections) {
      const ratio = ratioByDate.get(r.date)
      if (r.date >= from && typeof ratio === 'number') moodDays.push({ mood: r.mood, ratio })
    }

    const records = {
      bestStreak: Object.values(streaks).reduce((best, s) => Math.max(best, s.best), 0),
      doneDays: doneByDate.size,
      minutes: sessions.reduce((sum, s) => sum + s.minutes, 0),
    }

    return {
      heat,
      achievements,
      earnedAchievements: achievements.filter((a) => a.earnedAt),
      lockedAchievements: achievements.filter((a) => !a.earnedAt),
      earnedCount: achievements.filter((a) => a.earnedAt).length,
      records,
      week,
      votes,
      moodInsight: moodInsight(moodDays),
    }
  }, [habits, checkins, streaks, skills, sessions, reflections, earned, profileIdentity])
}
