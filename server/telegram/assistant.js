import { createHash } from 'node:crypto'
import { ru } from '../../src/content/ru.ts'
import { localClock } from './schedule.js'

const PROPOSAL_TTL_MS = 15 * 60_000
const UNDO_TTL_MS = 10 * 60_000

function offsetDate(date, offset) {
  const value = new Date(`${date}T12:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() + offset)
  return value.toISOString().slice(0, 10)
}

function tableData(records, table) {
  return records
    .filter((row) => row.tbl === table && !row.deleted && row.data && typeof row.data === 'object')
    .map((row) => row.data)
}

export function parseTelegramCommand(text) {
  const match = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s|$)/i.exec(String(text ?? '').trim())
  return match ? match[1].toLowerCase() : null
}

export function isExplicitTelegramAction(text) {
  const value = String(text ?? '').trim()
  if (!value || /(?:^|[\s,])\u043D\u0435\s+(?:\u043D\u0430\u0434\u043E|\u043D\u0443\u0436\u043D\u043E|\u0445\u043E\u0447\u0443|\u043F\u0440\u043E\u0441\u0438\u043B(?:\u0430)?|\u0441\u043E\u0437\u0434\u0430|\u0434\u043E\u0431\u0430\u0432|\u0438\u0437\u043C\u0435\u043D|\u043F\u0435\u0440\u0435\u043D\u0435\u0441|\u0443\u0434\u0430\u043B|\u043E\u0442\u043C\u0435\u0442|\u043F\u043E\u043C\u0435\u043D|\u043E\u0431\u043D\u043E\u0432)(?:$|[\s,])/i.test(value)) {
    return false
  }
  const withoutCourtesy = value
    .replace(/^(?:(?:\u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430|\u0434\u0430\u0432\u0430\u0439|\u0442\u044B|\u043C\u043E\u0436\u0435\u0448\u044C|\u043C\u043E\u0433(?:\u043B\u0430)?\s+\u0431\u044B|\u044F\s+\u0445\u043E\u0447\u0443|\u0445\u043E\u0447\u0443|\u043C\u043D\u0435\s+\u043D\u0443\u0436\u043D\u043E|\u043D\u0443\u0436\u043D\u043E|\u043D\u0430\u0434\u043E)\s*,?\s*){0,4}/i, '')
    .replace(/^\u0447\u0442\u043E\u0431\u044B\s+\u0442\u044B\s+/i, '')
  return /^(?:\u0441\u043E\u0437\u0434\u0430\u0439|\u0441\u043E\u0437\u0434\u0430\u0442\u044C|\u0441\u043E\u0437\u0434\u0430\u043B[\u0430\u0438]?|\u0441\u043E\u0437\u0434\u0430\u0434\u0438\u043C|\u0434\u043E\u0431\u0430\u0432\u044C|\u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C|\u0434\u043E\u0431\u0430\u0432\u0438\u043B[\u0430\u0438]?|\u0434\u043E\u0431\u0430\u0432\u0438\u043C|\u043F\u043E\u0441\u0442\u0430\u0432\u044C|\u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C|\u043F\u043E\u0441\u0442\u0430\u0432\u0438\u043B[\u0430\u0438]?|\u0437\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u0443\u0439|\u0437\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C|\u0437\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u043B[\u0430\u0438]?|\u0438\u0437\u043C\u0435\u043D\u0438|\u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C|\u0438\u0437\u043C\u0435\u043D\u0438\u043B[\u0430\u0438]?|\u0438\u0437\u043C\u0435\u043D\u0438\u043C|\u043E\u0431\u043D\u043E\u0432\u0438|\u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C|\u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u0443\u0439|\u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C|\u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0438|\u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438|\u043F\u0435\u0440\u0435\u043D\u0451\u0441|\u043F\u0435\u0440\u0435\u043D\u0435\u0441\u043B\u0430|\u043F\u0435\u0440\u0435\u0434\u0432\u0438\u043D\u044C|\u0441\u0434\u0432\u0438\u043D\u044C|\u043F\u043E\u043C\u0435\u043D\u044F\u0439|\u043F\u043E\u043C\u0435\u043D\u044F\u0442\u044C|\u0437\u0430\u043C\u0435\u043D\u0438|\u0437\u0430\u043C\u0435\u043D\u0438\u0442\u044C|\u0443\u0434\u0430\u043B\u0438|\u0443\u0434\u0430\u043B\u0438\u0442\u044C|\u043E\u0442\u043C\u0435\u043D\u0438|\u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C|\u043E\u0442\u043C\u0435\u0442\u044C|\u043E\u0442\u043C\u0435\u0442\u0438\u0442\u044C|\u043F\u043E\u043C\u0435\u0442\u044C|\u043F\u043E\u043C\u0435\u0442\u0438\u0442\u044C)(?=$|[^\u0430-\u044F\u0451])/i.test(withoutCourtesy)
}

export function telegramActionId(userId, updateId, index = 0) {
  return createHash('sha256')
    .update(`stride-telegram:${userId}:${updateId}:${index}`)
    .digest('hex')
    .slice(0, 16)
}

export function buildTelegramSnapshot(records, settings, nowMs) {
  const clock = localClock(nowMs, settings?.timezone)
  const from7 = offsetDate(clock.date, -6)
  const data = Object.fromEntries(
    ['habits', 'tasks', 'checkins', 'goals', 'skills', 'sessions'].map((table) => [table, tableData(records, table)]),
  )
  const checkinByKey = new Map(
    data.checkins.map((item) => [`${item.habitId}:${item.date}`, item.status]),
  )
  const completedTasks = data.tasks.filter((task) =>
    task.status === 'done' && typeof task.completedAt === 'string' && task.completedAt.slice(0, 10) >= from7,
  )
  const openTasks = data.tasks
    .filter((task) => task.status === 'open')
    .sort((a, b) => {
      const aDue = a.date && a.date <= clock.date ? 0 : 1
      const bDue = b.date && b.date <= clock.date ? 0 : 1
      return aDue - bDue || (a.priority ?? 2) - (b.priority ?? 2) ||
        String(a.time ?? '99:99').localeCompare(String(b.time ?? '99:99'))
    })
    .slice(0, 40)

  const habits = data.habits.filter((habit) => !habit.archived).slice(0, 30).map((habit) => {
    const days = Array.isArray(habit.days) ? habit.days.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7) : []
    const progression = Array.isArray(habit.progression) ? habit.progression : []
    const todayStatus = checkinByKey.get(`${habit.id}:${clock.date}`)
    const scheduledToday = days.length === 0 || days.includes(clock.weekday)
    const log7d = Array.from({ length: 7 }, (_, index) => {
      const status = checkinByKey.get(`${habit.id}:${offsetDate(clock.date, index - 6)}`)
      return status === 'done' ? 'd' : status === 'mini' ? 'm' : status === 'miss' ? 'x' : status === 'freeze' ? 'f' : '.'
    }).join('')
    return {
      id: String(habit.id ?? ''),
      title: String(habit.title ?? '').slice(0, 35),
      mini: String(habit.mini ?? progression[0] ?? '').slice(0, 40),
      days,
      weeklyTarget: Number(habit.weeklyTarget) >= 1 ? Number(habit.weeklyTarget) : null,
      time: typeof habit.time === 'string' ? habit.time : null,
      anchor: typeof habit.anchor === 'string' ? habit.anchor.slice(0, 35) : null,
      fallback: typeof habit.fallback === 'string' ? habit.fallback.slice(0, 40) : null,
      openToday: scheduledToday && !['done', 'mini', 'miss', 'freeze'].includes(todayStatus),
      level: Number.isInteger(habit.level) ? habit.level : 0,
      maxLevel: Math.max(0, progression.length - 1),
      log7d,
      actualHour: null,
      miniRate14d: null,
    }
  })

  const tasks = openTasks.map((task) => ({
    id: String(task.id ?? ''),
    title: String(task.title ?? '').slice(0, 45),
    date: typeof task.date === 'string' ? task.date : null,
    time: typeof task.time === 'string' ? task.time : null,
    durationMin: Number.isFinite(task.durationMin) ? task.durationMin : null,
    priority: [1, 2, 3].includes(task.priority) ? task.priority : 2,
    postponedCount: Number.isInteger(task.postponedCount) ? task.postponedCount : 0,
    goalId: typeof task.goalId === 'string' ? task.goalId : null,
  }))

  const goals = data.goals.filter((goal) => goal.status === 'active').slice(0, 20).map((goal) => {
    const nextMilestone = Array.isArray(goal.milestones) ? goal.milestones.find((item) => !item.done) : null
    return {
      id: String(goal.id ?? ''),
      title: String(goal.title ?? '').slice(0, 40),
      why: typeof goal.why === 'string' ? goal.why.slice(0, 80) : null,
      targetDate: typeof goal.targetDate === 'string' ? goal.targetDate : null,
      hasHabit: Boolean(goal.habitId),
      hasSkill: Boolean(goal.skillId),
      openTasksCount: openTasks.filter((task) => task.goalId === goal.id).length,
      nextMilestone: typeof nextMilestone?.title === 'string' ? nextMilestone.title.slice(0, 40) : null,
    }
  })

  const skills = data.skills.slice(0, 20).map((skill) => ({
    id: String(skill.id ?? ''),
    kind: skill.kind === 'hobby' ? 'hobby' : 'skill',
    title: String(skill.title ?? '').slice(0, 40),
    goal: String(skill.goal ?? '').slice(0, 80),
    baseMinutes: Number.isFinite(skill.minutesPerSession) ? skill.minutesPerSession : 0,
    days: Array.isArray(skill.days) ? skill.days.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7) : [],
    stageWeeks: Number.isFinite(skill.stageWeeks) ? skill.stageWeeks : 3,
    minutes: Number.isFinite(skill.stages?.[skill.currentStage]?.minutes) ? skill.stages[skill.currentStage].minutes : 0,
    sessions7d: data.sessions.filter((session) => session.skillId === skill.id && session.date >= from7).length,
    lastFocus: null,
    lastRating: null,
  }))

  return {
    v: 2,
    now: { date: clock.date, weekday: clock.weekday, hour: Number(clock.time.slice(0, 2)), pacing: 'steady', tone: 'soft' },
    habits,
    tasks,
    completedTasks7d: { count: completedTasks.length, recentTitles: completedTasks.slice(-3).map((task) => String(task.title ?? '').slice(0, 45)) },
    goals,
    skills,
    mood7d: [],
    recoveryMeta: { enabled: false, riskWindowHourToday: null, hasRiskWindowGap: false },
    coachHistory: { acceptedKinds: [], dismissedKinds: [] },
    memory: [],
  }
}

export function formatTelegramToday(records, settings, nowMs) {
  const clock = localClock(nowMs, settings?.timezone)
  const tasks = tableData(records, 'tasks')
    .filter((task) => task.status === 'open' && task.date === clock.date)
    .sort((a, b) => String(a.time ?? '99:99').localeCompare(String(b.time ?? '99:99')))
  const habits = tableData(records, 'habits').filter((habit) =>
    !habit.archived &&
    (!Array.isArray(habit.days) || habit.days.length === 0 || habit.days.includes(clock.weekday)),
  )
  const checkins = tableData(records, 'checkins')
  const lines = [ru.telegram.commandsTodayTitle, '']
  lines.push(`${ru.telegram.commandsTodayTasks} (${tasks.length}):`)
  if (tasks.length === 0) lines.push(ru.telegram.commandsTodayNoTasks)
  else for (const task of tasks.slice(0, 6)) {
    lines.push(`• ${task.time ? `${task.time} · ` : ''}${String(task.title ?? '').slice(0, 120)}`)
  }

  lines.push('', `${ru.telegram.commandsTodayHabits}:`)
  if (habits.length === 0) lines.push(ru.telegram.commandsTodayNoHabits)
  else for (const habit of habits.slice(0, 8)) {
    const checkin = checkins.find((item) => item.habitId === habit.id && item.date === clock.date)
    const marker = checkin?.status === 'done' || checkin?.status === 'mini' ? '✓' : '○'
    lines.push(`${marker} ${String(habit.title ?? '').slice(0, 100)}`)
  }
  return lines.join('\n').slice(0, 3900)
}

export function supportsTelegramAction(action) {
  if (!action || typeof action !== 'object') return false
  if (action.kind === 'create_task' || action.kind === 'update_task' || action.kind === 'update_habit') return true
  return action.kind === 'create_habit' && !action.goalId
}

export function buildProposalMarkup(proposals, userId, store, now) {
  const supported = proposals.filter((proposal) => supportsTelegramAction(proposal.action)).slice(0, 3)
  if (supported.length === 0) return null

  const keyboard = supported.map((proposal) => {
    const id = store.saveCallback(userId, {
      kind: 'coach',
      op: 'apply',
      action: proposal.action,
      label: proposal.title,
    }, now + PROPOSAL_TTL_MS)
    const text = String(proposal.ctaLabel || proposal.title || ru.telegram.commandsProposalConfirm).slice(0, 50)
    return [{ text: `✓ ${text}`, callback_data: `k:${id}` }]
  })
  const cancelId = store.saveCallback(userId, { kind: 'coach', op: 'cancel' }, now + PROPOSAL_TTL_MS)
  keyboard.push([{ text: ru.telegram.commandsProposalCancel, callback_data: `k:${cancelId}` }])
  return { inline_keyboard: keyboard }
}

export function buildUndoMarkup(userId, undo, store, now) {
  const id = store.saveCallback(userId, { kind: 'coach', op: 'undo', undo }, now + UNDO_TTL_MS)
  return { inline_keyboard: [[{ text: ru.telegram.commandsUndo, callback_data: `k:${id}` }]] }
}

export const telegramCommandText = {
  help: ru.telegram.commandsHelp,
  enabled: ru.telegram.commandsEnabled,
  disabled: ru.telegram.commandsDisabled,
  off: ru.telegram.commandsOff,
  needConsent: ru.telegram.commandsNeedConsent,
  unavailable: ru.telegram.commandsUnavailable,
  tooLong: ru.telegram.commandsTooLong,
  wait: ru.telegram.commandsWait,
  voiceUnsupported: ru.telegram.commandsVoiceUnsupported,
  crisis: ru.telegram.commandsCrisis,
  applied: ru.telegram.commandsApplied,
  autoApplied: ru.telegram.commandsAutoApplied,
  autoPartial: ru.telegram.commandsAutoPartial,
  noAction: ru.telegram.commandsNoAction,
  undone: ru.telegram.commandsUndone,
  stale: ru.telegram.commandsStale,
  cancelled: ru.telegram.commandsCancelled,
  openApp: ru.telegram.commandsOpenApp,
  linked: ru.telegram.commandsLinked,
  authRequired: ru.telegram.authRequired,
}
