import { describe, expect, it } from 'vitest'
import type { Checkin, CheckinStatus, Habit, PlanStage, Reflection, Session, Skill, Weekday } from '../db/types'
import { evaluateAchievements } from '../engine/rewards'
import { STREAK_TARGETS, bestDayStreak, summarizeWeek, weekHabitPlan, weekPlannedMinutes } from './progress'

// Неделя 7–13 декабря 2026: понедельник — 7-е, «сегодня» в тестах — среда, 9-е.
const MON = '2026-12-07'
const TUE = '2026-12-08'
const WED = '2026-12-09'
const EVERY_DAY: Weekday[] = [1, 2, 3, 4, 5, 6, 7]

function habit(id: string, patch: Partial<Habit> = {}): Habit {
  return {
    id,
    catalogId: null,
    title: id,
    mini: '',
    full: '',
    anchor: null,
    days: EVERY_DAY,
    time: null,
    color: 'blue',
    icon: 'star',
    level: 0,
    progression: [],
    identity: null,
    place: null,
    fallback: null,
    allowance: null,
    contractSigned: null,
    createdAt: '2026-11-01',
    levelChangedAt: null,
    archived: false,
    ...patch,
  }
}

function stage(minutes: number): PlanStage {
  return { key: 'basics', weeks: 2, minutes, targetSessions: 6 }
}

function skill(id: string, patch: Partial<Skill> = {}): Skill {
  return {
    id,
    kind: 'skill',
    title: id,
    goal: '',
    startLevel: 1,
    minutesPerSession: 20,
    days: EVERY_DAY,
    stageWeeks: 2,
    stages: [stage(10), stage(20)],
    currentStage: 0,
    stageStartedAt: null,
    xp: 0,
    createdAt: '2026-11-01',
    ...patch,
  }
}

function checkin(habitId: string, date: string, status: CheckinStatus = 'done'): Checkin {
  return { id: `${habitId}:${date}`, habitId, date, status }
}

function doneMap(checkins: Checkin[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const c of checkins) {
    if (c.status === 'done' || c.status === 'mini') map.set(c.date, (map.get(c.date) ?? new Set<string>()).add(c.habitId))
  }
  return map
}

function week(patch: { habits?: Habit[]; checkins?: Checkin[]; skills?: Skill[]; sessions?: Session[]; reflections?: Reflection[] }) {
  const checkins = patch.checkins ?? []
  return summarizeWeek({ date: WED, habits: [], skills: [], sessions: [], reflections: [], ...patch, checkins, doneByDate: doneMap(checkins) })
}

describe('week habit plan', () => {
  it('counts the plan from Monday through today and only planned marks as done', () => {
    const habits = [habit('daily'), habit('monday', { days: [1] }), habit('friday', { days: [5] })]
    const done = doneMap([checkin('daily', MON), checkin('daily', TUE, 'mini'), checkin('monday', WED), checkin('daily', '2026-12-06')])
    expect(weekHabitPlan(habits, done, WED)).toEqual({ planned: 4, done: 2 })
  })

  it('skips days before the habit was created and unmarked days of an archived habit', () => {
    const habits = [habit('new', { createdAt: TUE }), habit('archived', { archived: true })]
    expect(weekHabitPlan(habits, doneMap([checkin('archived', MON)]), WED)).toEqual({ planned: 3, done: 1 })
  })

  it('caps a «times per week» habit by its goal and by the days passed', () => {
    const twice = [habit('gym', { weeklyTarget: 2 })]
    const marks = [checkin('gym', MON), checkin('gym', TUE), checkin('gym', WED)]
    expect(weekHabitPlan(twice, doneMap(marks), WED)).toEqual({ planned: 2, done: 2 })
    expect(weekHabitPlan(twice, new Map(), MON)).toEqual({ planned: 1, done: 0 })
  })
})

describe('week practice plan', () => {
  it('adds the current stage minutes for every scheduled day so far', () => {
    expect(weekPlannedMinutes([skill('guitar', { days: [1, 3, 5] }), skill('new', { createdAt: WED })], WED)).toBe(30)
  })

  it('uses the previous stage before the switch and nothing after the last stage', () => {
    expect(weekPlannedMinutes([skill('moved', { currentStage: 1, stageStartedAt: WED })], WED)).toBe(40)
    expect(weekPlannedMinutes([skill('finished', { currentStage: 2, stageStartedAt: TUE })], WED)).toBe(20)
    expect(weekPlannedMinutes([skill('finished-long-ago', { currentStage: 2, stageStartedAt: '2026-11-20' })], WED)).toBe(0)
  })
})

describe('week summary', () => {
  it('has no plan and no division by zero without data', () => {
    const empty = { ratio: 0, hasPlan: false }
    expect(week({})).toMatchObject({
      checkins: 0,
      minutes: 0,
      mood: null,
      plannedHabits: 0,
      plannedMinutes: 0,
      rings: { habits: empty, practice: empty, mood: empty },
    })
  })

  it('keeps totals and the difference from last week, and separates marks beyond the plan', () => {
    const session = (date: string, minutes: number): Session => ({ id: date, skillId: 'guitar', date, minutes, focus: null, rating: 7 })
    const result = week({
      habits: [habit('daily'), habit('friday', { days: [5] })],
      checkins: [checkin('daily', MON), checkin('daily', TUE, 'miss'), checkin('friday', WED), checkin('daily', '2026-12-01')],
      skills: [skill('guitar')],
      sessions: [session(MON, 15), session('2026-12-02', 20)],
      reflections: [
        { date: MON, mood: 3, note: null },
        { date: TUE, mood: 5, note: null },
        { date: '2026-12-01', mood: 1, note: null },
      ],
    })
    expect(result).toMatchObject({ checkins: 2, checkinsDiff: 1, minutes: 15, minutesDiff: -5, mood: 4 })
    expect(result).toMatchObject({ plannedHabits: 3, doneHabits: 1, extraCheckins: 1, plannedMinutes: 30 })
    expect(result.rings.habits).toEqual({ ratio: 1 / 3, hasPlan: true })
    expect(result.rings.practice).toEqual({ ratio: 0.5, hasPlan: true })
    expect(result.rings.mood).toEqual({ ratio: 0.8, hasPlan: true })
  })

  it('shows minutes without a ratio when no practice was planned, and never overfills a ring', () => {
    const sessions: Session[] = [{ id: 's', skillId: 'guitar', date: MON, minutes: 90, focus: null, rating: 8 }]
    expect(week({ sessions })).toMatchObject({ minutes: 90, rings: { practice: { hasPlan: false } } })
    expect(week({ sessions, skills: [skill('guitar')] }).rings.practice).toEqual({ ratio: 1, hasPlan: true })
  })
})

describe('award progress', () => {
  it('matches the rules that grant streak awards', () => {
    const context = { totalCheckins: 0, stagesCompleted: 0, levelsUpped: 0, reflections: 0 }
    for (const [id, target] of Object.entries(STREAK_TARGETS)) {
      expect(evaluateAchievements({ ...context, bestStreak: target }, [])).toContain(id)
      expect(evaluateAchievements({ ...context, bestStreak: target - 1 }, [])).not.toContain(id)
    }
  })

  it('counts days, not weeks, for a «times per week» habit', () => {
    const gym = habit('gym', { weeklyTarget: 1, createdAt: MON })
    const weeks = { current: 40, best: 40, paused: false, freezeDates: [], doneToday: false, freezeAvailable: true }
    expect(bestDayStreak([gym], [checkin('gym', MON), checkin('gym', TUE)], { gym: weeks }, WED)).toBe(2)
    expect(bestDayStreak([habit('daily')], [], { daily: { ...weeks, best: 12 } }, WED)).toBe(12)
  })
})
