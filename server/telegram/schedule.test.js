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
    expect(selectReminders(records, settings, now).map((r) => r.key)).toEqual([
      'habit:h:2026-11-20:08:00', 'task:t:2026-11-20:08:30', 'daily:2026-11-20',
    ])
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
  it('handles DST without fixed UTC offsets and dedupes repeated local time using the same key', () => {
    const prefs = { ...settings, timezone: 'America/New_York', habits: false, daily: false }
    const task = row('tasks', { id: 'dst', title: 'DST', status: 'open', date: '2026-11-01', time: '01:30' })
    const before = selectReminders([task], prefs, Date.parse('2026-11-01T05:35:00Z'))
    const after = selectReminders([task], prefs, Date.parse('2026-11-01T06:35:00Z'))
    expect(before[0].key).toBe(after[0].key)
    expect(localClock(Date.parse('2026-03-08T07:30:00Z'), prefs.timezone).time).toBe('03:30')
  })
})
