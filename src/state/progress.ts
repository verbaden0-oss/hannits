import { useMemo } from 'react'
import type { Checkin } from '../db/types'
import { addDays, startOfWeek, today, weekday } from '../engine/dates'
import { ACHIEVEMENT_IDS, type AchievementId } from '../engine/rewards'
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
}

export interface WeekSummary {
  checkins: number
  checkinsDiff: number
  minutes: number
  minutesDiff: number
  /** Среднее настроение 1–5 или null. */
  mood: number | null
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

function isDone(c: Checkin): boolean {
  return c.status === 'done' || c.status === 'mini'
}

/** Данные экрана «Прогресс»: карта года, итоги недели, голоса, достижения. */
export function useProgress(): ProgressView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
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
      const wd = weekday(d)
      const planned = habits.filter((h) => h.createdAt <= d && h.days.includes(wd) && (!h.archived || doneByDate.get(d)?.has(h.id)))
      const done = doneByDate.get(d)?.size ?? 0
      heat.push({ date: d, value: planned.length === 0 ? (done > 0 ? 1 : null) : Math.min(1, done / planned.length) })
    }

    const achievements: AchievementRow[] = ACHIEVEMENT_IDS.map((id) => ({ id, ...ru.achievements[id], earnedAt: earned[id] ?? null }))

    const thisWeek = startOfWeek(date)
    const lastWeek = addDays(thisWeek, -7)
    const inRange = (d: string, from: string) => d >= from && d < addDays(from, 7)
    const countCheckins = (from: string) => checkins.filter((c) => isDone(c) && inRange(c.date, from)).length
    const countMinutes = (from: string) =>
      sessions.filter((s) => inRange(s.date, from)).reduce((sum, s) => sum + s.minutes, 0)
    const moods = reflections.filter((r) => inRange(r.date, thisWeek)).map((r) => r.mood)

    const week: WeekSummary = {
      checkins: countCheckins(thisWeek),
      checkinsDiff: countCheckins(thisWeek) - countCheckins(lastWeek),
      minutes: countMinutes(thisWeek),
      minutesDiff: countMinutes(thisWeek) - countMinutes(lastWeek),
      mood: moods.length > 0 ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    }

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
  }, [habits, checkins, streaks, sessions, reflections, earned, profileIdentity])
}
