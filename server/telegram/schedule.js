/** Pure reminder selection. All clocks and user-owned records are arguments. */
export const DEFAULT_SETTINGS = { habits: true, tasks: true, daily: true, commands: false, dailyTime: '08:00', timezone: 'UTC' }

export function validTimezone(zone) {
  if (typeof zone !== 'string' || zone.length > 80) return false
  try { new Intl.DateTimeFormat('en', { timeZone: zone }).format(0); return true } catch { return false }
}

export function validateSettings(value) {
  if (!value || typeof value !== 'object' || !validTimezone(value.timezone) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.dailyTime) ||
    ['habits', 'tasks', 'daily'].some((key) => typeof value[key] !== 'boolean') ||
    (value.commands !== undefined && typeof value.commands !== 'boolean')) return null
  return { habits: value.habits, tasks: value.tasks, daily: value.daily, commands: value.commands === true, dailyTime: value.dailyTime, timezone: value.timezone }
}

export function localClock(now, timezone) {
  const safeZone = validTimezone(timezone) ? timezone : 'UTC'
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: safeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((p) => [p.type, p.value]))
  const date = `${parts.year}-${parts.month}-${parts.day}`
  const day = new Date(`${date}T12:00:00Z`).getUTCDay()
  return { date, time: `${parts.hour}:${parts.minute}`, weekday: day || 7 }
}

function minutes(time) {
  return typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null
}

function due(time, now) {
  const at = minutes(time)
  const current = minutes(now)
  return at !== null && current !== null && current >= at && current - at < 120
}

function title(value) { return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 180) }

export function selectReminders(records, settings, now, extra = {}) {
  const clock = localClock(now, settings.timezone)
  const tables = { habits: [], tasks: [], checkins: [], skills: [], sessions: [], cards: [], profile: [] }
  for (const row of records) {
    if (!row.deleted && Array.isArray(tables[row.tbl]) && row.data && typeof row.data === 'object' && !Array.isArray(row.data)) {
      tables[row.tbl].push(row.data)
    }
  }
  const userProfile = tables.profile[0]
  const dailyTime = userProfile?.settings?.reminderTime || settings.dailyTime || '08:00'
  const marked = new Set(tables.checkins.filter((c) => c.date === clock.date && c.status !== 'progress').map((c) => c.habitId))
  const habits = tables.habits.filter((h) => !h.archived && Array.isArray(h.days) &&
    h.days.includes(clock.weekday) && !marked.has(h.id))
  const tasks = tables.tasks.filter((t) => t.status === 'open' && t.date === clock.date)
  const result = []
  if (settings.habits) for (const habit of habits) {
    if (!due(habit.time, clock.time)) continue
    const titleText = title(habit.title)
    const levelText = title(habit.progression?.[habit.level] ?? habit.mini)
    const extra = [habit.anchor ? `— ${habit.anchor}` : '', habit.allowance ? `. Разрешаю себе: ${habit.allowance}` : ''].filter(Boolean).join(' ')
    const bodyText = extra ? `${levelText} ${extra}` : `${levelText}. Хватит и небольшого шага.`
    result.push({
      key: `habit:${habit.id}:${clock.date}:${habit.time}`,
      tag: `habit-${habit.id}`,
      kind: 'habit',
      refId: habit.id,
      date: clock.date,
      title: `Пора: ${titleText}`,
      body: bodyText,
      url: '/today',
      text: `Stride · ${titleText}\n${levelText}\nХватит и небольшого шага.`,
    })
  }
  if (settings.tasks) for (const task of tasks) {
    // Old task records had no UI to opt out; their scheduled time implies consent.
    // New records set remindConfigured and can explicitly disable the notification.
    if (task.remindConfigured === true && !task.remind) continue
    if (!due(task.time, clock.time)) continue
    const taskTitle = title(task.title)
    result.push({
      key: `task:${task.id}:${clock.date}:${task.time}`,
      tag: `task-${task.id}-${clock.date}`,
      kind: 'task',
      refId: task.id,
      date: clock.date,
      title: `Задача на ${task.time}`,
      body: taskTitle,
      url: '/today',
      text: `Stride · задача на ${task.time}\n${taskTitle}`,
    })
  }
  if (settings.daily && due(dailyTime, clock.time)) {
    const practiced = new Set(tables.sessions.filter((s) => s.date === clock.date).map((s) => s.skillId))
    const practice = tables.skills.filter((s) => Array.isArray(s.days) && s.days.includes(clock.weekday) &&
      s.stages?.[s.currentStage] && !practiced.has(s.id)).length
    const cards = tables.cards.filter((c) => c.dueDate <= clock.date).length
    if (habits.length + tasks.length + practice + cards > 0) {
      const parts = []
      if (habits.length > 0) parts.push(`${habits.length} привычек`)
      if (tasks.length > 0) parts.push(`${tasks.length} задач`)
      if (practice > 0) parts.push(`${practice} практик`)
      if (cards > 0) parts.push(`${cards} карточек`)
      const bodyText = `Сегодня ждут: ${parts.join(', ')}. Хватит и мини-версии.`
      result.push({
        key: `daily:${clock.date}`,
        tag: `daily-${clock.date}`,
        kind: 'daily',
        refId: null,
        title: 'Stride · План на сегодня',
        body: bodyText,
        url: '/today',
        text: `Stride · план на сегодня\nПривычки: ${habits.length}\nЗадачи: ${tasks.length}\nПрактики: ${practice}\nКарточки к повторению: ${cards}\nМожно начать с самого маленького шага.`,
      })
    }
  }
  if (Array.isArray(extra?.riskWindows)) {
    for (const win of extra.riskWindows) {
      if (!win || !Number.isInteger(win.weekday) || !Number.isInteger(win.hour)) continue
      const targetMinutes = win.hour * 60 - 45
      const shiftedDay = targetMinutes < 0 ? (win.weekday === 1 ? 7 : win.weekday - 1) : win.weekday
      const normalizedMin = targetMinutes < 0 ? targetMinutes + 1440 : targetMinutes
      const triggerTime = `${String(Math.floor(normalizedMin / 60)).padStart(2, '0')}:${String(normalizedMin % 60).padStart(2, '0')}`
      if (shiftedDay === clock.weekday && due(triggerTime, clock.time)) {
        result.push({
          key: `risk:${clock.date}:${win.weekday}:${win.hour}`,
          tag: `risk-${win.weekday}-${win.hour}`,
          kind: 'riskWindow',
          refId: null,
          title: 'Stride · Время опоры',
          body: 'Хороший момент сделать спокойную паузу и заглянуть в свой план.',
          url: '/recovery',
          text: 'Stride · Время опоры\nХороший момент сделать спокойную паузу и заглянуть в свой план.',
        })
      }
    }
  }
  return result
}
