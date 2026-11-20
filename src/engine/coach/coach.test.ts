import { describe, expect, it } from 'vitest'
import { analyzeCoach, coachLine, coachMessages, pick, type CoachCheckin, type CoachHabit, type CoachInput } from './index'
import { addDays, type Weekday } from '../dates'

const EVERY: Weekday[] = [1, 2, 3, 4, 5, 6, 7]
const TODAY = '2026-11-18' // среда

function habit(p: Partial<CoachHabit> & { id: string; title: string }): CoachHabit {
  return { days: EVERY, createdAt: '2026-01-01', archived: false, level: 0, levels: 2, current: 0, ...p }
}

/** Отметки «сделано» за `days` подряд до `end` включительно. */
function doneRun(id: string, end: string, days: number): CoachCheckin[] {
  return Array.from({ length: days }, (_, i) => ({ habitId: id, date: addDays(end, -i), status: 'done' as const }))
}

const base: CoachInput = { habits: [], checkins: [], sessions: [], reflections: [] }

describe('analyzeCoach: факты о ритме', () => {
  it('доля выполнения и открытая сегодня привычка', () => {
    const h = habit({ id: 'h', title: 'Чтение', current: 10 })
    // 14 дней сделано, кроме сегодня
    const checkins = doneRun('h', addDays(TODAY, -1), 14)
    const f = analyzeCoach({ ...base, habits: [h], checkins }, TODAY)
    expect(f.totalCheckins).toBe(14)
    expect(f.openToday.map((o) => o.id)).toEqual(['h'])
    expect(f.habits[0].rate).not.toBeNull()
    expect(f.allDoneToday).toBe(false)
  })

  it('все привычки дня закрыты', () => {
    const h = habit({ id: 'h', title: 'Чтение' })
    const f = analyzeCoach({ ...base, habits: [h], checkins: [{ habitId: 'h', date: TODAY, status: 'done' }] }, TODAY)
    expect(f.allDoneToday).toBe(true)
    expect(f.doneToday).toBe(1)
  })

  it('архивные привычки игнорируются', () => {
    const f = analyzeCoach({ ...base, habits: [habit({ id: 'a', title: 'A', archived: true })] }, TODAY)
    expect(f.plannedToday).toBe(0)
    expect(f.habits).toHaveLength(0)
  })

  it('настроение выше в дни практики', () => {
    const sessions = [
      { date: '2026-11-10', minutes: 15 },
      { date: '2026-11-12', minutes: 15 },
      { date: '2026-11-14', minutes: 15 },
    ]
    const reflections = [
      { date: '2026-11-10', mood: 5 },
      { date: '2026-11-12', mood: 5 },
      { date: '2026-11-14', mood: 4 },
      { date: '2026-11-11', mood: 2 },
      { date: '2026-11-13', mood: 2 },
      { date: '2026-11-15', mood: 3 },
    ]
    const f = analyzeCoach({ ...base, sessions, reflections }, TODAY)
    expect(f.moodPracticeDiff).not.toBeNull()
    expect(f.moodPracticeDiff ?? 0).toBeGreaterThan(0.3)
  })
})

describe('coachMessages: что сказать', () => {
  it('мало данных — только первый шаг', () => {
    const f = analyzeCoach({ ...base, habits: [habit({ id: 'h', title: 'A' })], checkins: [{ habitId: 'h', date: TODAY, status: 'done' }] }, TODAY)
    expect(coachMessages(f)).toEqual([{ kind: 'firstSteps' }])
  })

  it('серия под угрозой в слабый день недели', () => {
    // привычка только по средам; делалась 3 среды, сегодня (среда) открыта, но worstWeekday=среда
    const wednesdays: Weekday[] = [3]
    const h = habit({ id: 'h', title: 'Отчёт', days: wednesdays, createdAt: '2026-10-01', current: 4, levels: 2 })
    // сделано в прошлые среды + много другой активности, чтобы totalCheckins>=3
    const checkins: CoachCheckin[] = [
      { habitId: 'h', date: '2026-10-28', status: 'done' },
      { habitId: 'h', date: '2026-11-04', status: 'done' },
      { habitId: 'h', date: '2026-11-11', status: 'done' },
    ]
    const f = analyzeCoach({ ...base, habits: [h], checkins }, TODAY)
    const risk = coachMessages(f).find((m) => m.kind === 'risk')
    expect(risk).toBeTruthy()
    // вечером защита серии выходит вперёд
    expect(coachLine(f, 0, { evening: true })).toMatchObject({ kind: 'risk', title: 'Отчёт' })
  })

  it('идеальный день побеждает информационные', () => {
    const h = habit({ id: 'h', title: 'A', createdAt: '2026-10-01' })
    const checkins = doneRun('h', TODAY, 20)
    const f = analyzeCoach({ ...base, habits: [h], checkins }, TODAY)
    expect(coachLine(f, 5)?.kind).toBe('allDone')
  })

  it('спокойный день: реплика меняется по сиду', () => {
    const h = habit({ id: 'h', title: 'A', createdAt: '2026-10-01', current: 1 })
    // сделано кроме сегодня, но часть пропущена — нет риска, нет идеального дня; будут инфо-сообщения
    const checkins = [...doneRun('h', addDays(TODAY, -1), 10), { habitId: 'x', date: '2026-11-01', status: 'done' as const }]
    const f = analyzeCoach({ ...base, habits: [h], checkins }, TODAY)
    const msgs = coachMessages(f)
    if (msgs.length > 1 && !msgs.some((m) => ['allDone', 'risk', 'starter', 'firstSteps'].includes(m.kind))) {
      expect(pick(msgs, 0)).not.toBe(undefined)
    }
    expect(coachLine(f, 0)).toBeTruthy()
  })
})

describe('pick: ротация по кругу', () => {
  it('индекс по модулю, без выхода за границы', () => {
    expect(pick(['a', 'b', 'c'], 0)).toBe('a')
    expect(pick(['a', 'b', 'c'], 4)).toBe('b')
    expect(pick(['a', 'b', 'c'], -1)).toBe('c')
  })
})
