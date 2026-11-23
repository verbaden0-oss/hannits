import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS, localClock, selectReminders, validateSettings } from './schedule.js'

const now = Date.parse('2026-11-20T06:30:00Z')
const settings = { ...DEFAULT_SETTINGS, timezone: 'Africa/Khartoum', dailyTime: '08:00' }
const row = (tbl, data, deleted = false) => ({ tbl, data, deleted })
const records = [
  row('habits', { id: 'h', title: 'Ходить', days: [5], time: '08:00', progression: ['10 минут'], level: 0 }),
  row('tasks', { id: 't', title: 'Задача', date: '2026-11-20', time: '08:30', status: 'open' }),
]
describe('Telegram reminder schedule', () => {
  it('validates preferences and IANA timezone', () => {
    expect(validateSettings(settings)).toEqual(settings)
    const legacySettings = {
      habits: settings.habits, tasks: settings.tasks, daily: settings.daily,
      dailyTime: settings.dailyTime, timezone: settings.timezone,
    }
    expect(validateSettings(legacySettings)?.commands).toBe(false)
    expect(validateSettings({ ...settings, timezone: '../../etc/passwd' })).toBeNull()
    expect(validateSettings({ ...settings, dailyTime: '24:01' })).toBeNull()
    expect(validateSettings({ ...settings, tasks: 'yes' })).toBeNull()
  })
  it('falls back to UTC on invalid or missing timezone in localClock', () => {
    expect(localClock(now, 'invalid/time_zone')).toEqual(localClock(now, 'UTC'))
    expect(localClock(now, null)).toEqual(localClock(now, 'UTC'))
    expect(localClock(now, undefined)).toEqual(localClock(now, 'UTC'))
  })
  it('selects habits, timed tasks and summary in the user timezone', () => {
    expect(localClock(now, settings.timezone)).toEqual({ date: '2026-11-20', time: '08:30', weekday: 5 })
    const reminders = selectReminders(records, settings, now)
    expect(reminders.map((r) => r.key)).toEqual([
      'habit:h:2026-11-20:08:00', 'task:t:2026-11-20:08:30', 'daily:2026-11-20',
    ])
    expect(reminders[1].tag).toBe('task-t-2026-11-20')
  })
  it('ignores completed, cancelled, deleted, untimed and future tasks', () => {
    const list = ['done', 'cancelled'].map((status) => row('tasks', { ...records[1].data, status }))
    list.push(row('tasks', { ...records[1].data, time: null }), row('tasks', { ...records[1].data, date: '2026-11-21' }),
      row('tasks', records[1].data, true))
    expect(selectReminders(list, { ...settings, daily: false }, now)).toEqual([])
  })
  it('does not remind archived/marked/off-schedule habits or replay an old morning reminder at night', () => {
    expect(selectReminders([records[0], row('checkins', { habitId: 'h', date: '2026-11-20' })], settings, now)).toEqual([])
    expect(selectReminders([row('habits', { ...records[0].data, archived: true })], settings, now)).toEqual([])
    expect(selectReminders([row('habits', { ...records[0].data, days: [1] })], settings, now)).toEqual([])
    expect(selectReminders(records, settings, Date.parse('2026-11-20T20:00:00Z'))).toEqual([])
  })
  it('honours opt-outs and local midnight', () => {
    expect(selectReminders(records, { ...settings, habits: false, tasks: false, daily: false }, now)).toEqual([])
    expect(localClock(Date.parse('2026-11-19T22:30:00Z'), settings.timezone).date).toBe('2026-11-20')
  })
  it('defaults legacy timed tasks to reminders and respects an explicit opt-out', () => {
    const prefs = { ...settings, habits: false, tasks: true, daily: false }
    const legacy = row('tasks', { ...records[1].data, remind: false })
    const optedOut = row('tasks', { ...records[1].data, remind: false, remindConfigured: true })

    expect(selectReminders([legacy], prefs, now).map((reminder) => reminder.kind)).toEqual(['task'])
    expect(selectReminders([optedOut], prefs, now)).toEqual([])
  })
  it('handles DST without fixed UTC offsets and dedupes repeated local time using the same key', () => {
    const prefs = { ...settings, timezone: 'America/New_York', habits: false, daily: false }
    const task = row('tasks', { id: 'dst', title: 'DST', status: 'open', date: '2026-11-01', time: '01:30' })
    const before = selectReminders([task], prefs, Date.parse('2026-11-01T05:35:00Z'))
    const after = selectReminders([task], prefs, Date.parse('2026-11-01T06:35:00Z'))
    expect(before[0].key).toBe(after[0].key)
    expect(localClock(Date.parse('2026-03-08T07:30:00Z'), prefs.timezone).time).toBe('03:30')
  })
  it('emits neutral pre-emptive reminder 45 minutes before riskWindow (#109)', () => {
    const prefs = { ...DEFAULT_SETTINGS, timezone: 'UTC', habits: false, tasks: false, daily: false }
    // 2026-11-20 is Friday (weekday 5); risk window at Fri 20:00 triggers at 19:15
    const hit = selectReminders([], prefs, Date.parse('2026-11-20T19:20:00Z'), {
      riskWindows: [{ weekday: 5, hour: 20 }],
    })
    expect(hit).toHaveLength(1)
    expect(hit[0]).toMatchObject({ kind: 'riskWindow', key: 'risk:2026-11-20:5:20', url: '/recovery' })
    expect(hit[0].body).not.toMatch(/срыв|тяг|игр|ставк/i)

    // Midnight rollover: Saturday (6) 00:00 triggers on Friday (5) 23:15
    const midnightHit = selectReminders([], prefs, Date.parse('2026-11-20T23:20:00Z'), {
      riskWindows: [{ weekday: 6, hour: 0 }],
    })
    expect(midnightHit).toHaveLength(1)
    expect(midnightHit[0].key).toBe('risk:2026-11-20:6:0')
  })
})
