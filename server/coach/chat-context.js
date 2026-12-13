import { parseChatSnapshot } from './chat-snapshot-schema.js'

const MAX_BODY_BYTES = 64 * 1024
export const MAX_CHAT_USER_BYTES = 48 * 1024
const STOP_WORDS = new Set([
  'это', 'как', 'что', 'чем', 'мне', 'меня', 'мой', 'моя', 'мое', 'мои', 'тебе',
  'тебя', 'твой', 'твоя', 'твои', 'для', 'или', 'если', 'уже', 'еще', 'надо',
  'нужно', 'можно', 'хочу', 'хотел', 'хотела', 'помоги', 'пожалуйста', 'сделай',
  'покажи', 'расскажи', 'давай', 'есть', 'было', 'будет', 'сегодня', 'завтра',
  'задача', 'задачи', 'задачу', 'задачами', 'привычка', 'привычки', 'привычку',
  'цель', 'цели', 'навык', 'навыки', 'план', 'планы', 'дело', 'дела',
])

export function terms(text) {
  return new Set(
    (String(text ?? '').toLocaleLowerCase('ru').match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .filter((word) => !STOP_WORDS.has(word)),
  )
}

export function relevance(text, queryTerms) {
  const candidateTerms = terms(text)
  let score = 0
  for (const query of queryTerms) {
    for (const candidate of candidateTerms) {
      if (query === candidate) score += 3
      else if (
        query.length >= 4 &&
        candidate.length >= 4 &&
        (query.startsWith(candidate.slice(0, 5)) || candidate.startsWith(query.slice(0, 5)))
      ) {
        score += 1
      }
    }
  }
  return score
}

function choose(items, textOf, limit, queryTerms, fallback = () => false, fallbackScore = () => 0) {
  return items
    .map((item, index) => {
      const directScore = relevance(textOf(item), queryTerms)
      return {
        item,
        index,
        direct: directScore > 0,
        score: directScore || fallbackScore(item),
      }
    })
    .filter((row) => row.direct || fallback(row.item))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ item }) => item)
}

export function compactChatSnapshot(input, queryText) {
  const snapshot = parseChatSnapshot(input)
  if (!snapshot) return { ok: false, error: 'invalid-snapshot' }

  const query = String(queryText ?? '')
  const queryTerms = terms(query)
  const taskIntent = /\u0437\u0430\u0434\u0430\u0447|\u0434\u0435\u043B\u0430|\u043F\u043B\u0430\u043D|\u0440\u0430\u0441\u043F\u043B\u0430\u043D|\u043F\u0435\u0440\u0435\u043D\u0435\u0441|\u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D|\u0441\u0440\u043E\u043A|\u043F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442|\u0432\u0440\u0435\u043C\u0435\u043D\u0438/i.test(query)
  const habitIntent = /\u043F\u0440\u0438\u0432\u044B\u0447|\u0440\u0438\u0442\u0443\u0430\u043B|\u0440\u0435\u0436\u0438\u043C|\u043C\u0438\u043D\u0438[- ]?\u0432\u0435\u0440\u0441\u0438|\u043E\u0442\u043C\u0435\u0442\u0438/i.test(query)
  const goalIntent = /\u0446\u0435\u043B[\u0430-\u044F\u0451]*|\u0440\u0430\u0437\u0432\u0438\u0442|\u043F\u0440\u043E\u0433\u0440\u0435\u0441\u0441|\u043F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442/i.test(query)
  const skillIntent = /\u043D\u0430\u0432\u044B\u043A|\u043E\u0431\u0443\u0447|\u043F\u0440\u0430\u043A\u0442\u0438\u043A|\u0445\u043E\u0431\u0431\u0438|\u0443\u0447\u0438\u0442\u044C/i.test(query)
  const memoryIntent = /\u043F\u043E\u043C\u043D|\u043F\u0440\u0435\u0434\u043F\u043E\u0447|\u043E\u0431\u044B\u0447\u043D\u043E|\u0440\u0430\u043D\u044C\u0448\u0435|\u0434\u043E\u0441\u044C\u0435|\u0443\u0447\u0442\u0438|\u0437\u0430\u043F\u043E\u043C|\u043F\u0430\u043C\u044F\u0442|\u0437\u0430\u043C\u0435\u0442\u043A|\u043E\u0431\u043E \u043C\u043D\u0435/i.test(query)
  const progressIntent = /\u043F\u0440\u043E\u0433\u0440\u0435\u0441\u0441|\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0441\u0434\u0435\u043B\u0430\u043B|\u0447\u0442\u043E \u043F\u043E\u043B\u0443\u0447\u0438\u043B\u043E\u0441\u044C|\u0438\u0442\u043E\u0433|\u0434\u0438\u043D\u0430\u043C\u0438\u043A/i.test(query)
  const moodIntent = /\u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D|\u044D\u043D\u0435\u0440\u0433|\u0441\u0442\u0440\u0435\u0441\u0441|\u0443\u0441\u0442\u0430\u043B|\u0442\u0440\u0435\u0432\u043E\u0436|\u044D\u043C\u043E\u0446|\u0441\u0430\u043C\u043E\u0447\u0443\u0432\u0441\u0442\u0432|\u0441\u043F\u0438\u0442|\u0441\u043F\u043B\u044E/i.test(query)
  const cbtOrRecoveryIntent = /\u0442\u044F\u0433|\u0441\u0440\u044B\u0432|\u0438\u0433\u0440|\u0441\u0442\u0430\u0432\u043A|\u043A\u0430\u0437\u0438\u043D|\u0441\u043B\u043E\u0442|\u0434\u0435\u043F\u043E\u0437\u0438\u0442|\u043C\u044B\u0441\u043B|\u0438\u0441\u043A\u0430\u0436\u0435\u043D|\u0443\u0431\u0435\u0436\u0434\u0435\u043D|\u0441\u0442\u044B\u0434|\u0432\u0438\u043D|\u0437\u043B\u043E\u0441\u0442|\u043E\u0434\u0438\u043D\u043E\u0447|\u0441\u043A\u0443\u043A|\u0431\u043E\u044E\u0441\u044C|\u0441\u0442\u0440\u0430\u0445|\u043F\u043B\u043E\u0445\u043E|\u0442\u044F\u0436\u0435\u043B|\u043D\u0430\u043A\u0440\u044B\u0432|\u0441\u043E\u0440\u0432\u0430|\u0434\u0435\u0440\u0436\u0438\u0442|\u043E\u043F\u043E\u0440|\u043A\u043E\u043F\u0438\u043D\u0433|\u043F\u0441\u0438\u0445\u043E\u043B\u043E\u0433|\u0442\u0435\u0440\u0430\u043F|\u0440\u0430\u0437\u0431\u0435\u0440|\u043F\u043E\u0433\u043E\u0432\u043E\u0440|\u0447\u0443\u0432\u0441\u0442\u0432|\u043E\u0442\u044B\u0433\u0440/i.test(query)

  const tasks = choose(
    snapshot.tasks,
    (item) => item.title,
    8,
    queryTerms,
    (item) =>
      taskIntent &&
      (item.date === snapshot.now.date ||
        (item.date !== null && item.date < snapshot.now.date) ||
        item.postponedCount >= 2),
    (item) => (item.date !== null && item.date <= snapshot.now.date ? 4 : 0) + Math.min(item.postponedCount, 3),
  )
  const selectedGoalIds = new Set(tasks.map((item) => item.goalId).filter(Boolean))
  const habits = choose(
    snapshot.habits,
    (item) => `${item.title} ${item.anchor ?? ''} ${item.fallback ?? ''}`,
    6,
    queryTerms,
    (item) => habitIntent && item.openToday,
    (item) => (item.openToday ? 1 : 0),
  )
  const goals = choose(
    snapshot.goals,
    (item) => `${item.title} ${item.why ?? ''} ${item.nextMilestone ?? ''}`,
    6,
    queryTerms,
    (item) => goalIntent || selectedGoalIds.has(item.id),
    (item) => (selectedGoalIds.has(item.id) ? 10 : item.openTasksCount > 0 ? 1 : 0),
  )
  const skills = choose(
    snapshot.skills,
    (item) => `${item.title} ${item.goal} ${item.lastFocus ?? ''}`,
    5,
    queryTerms,
    () => skillIntent,
    (item) => (item.sessions7d > 0 ? 1 : 0),
  )
  const memory = choose(
    snapshot.memory,
    (item) => `${item.category} ${item.text} ${item.reasoning ?? ''}`,
    cbtOrRecoveryIntent ? 12 : 4,
    queryTerms,
    () => memoryIntent || goalIntent || habitIntent || skillIntent || cbtOrRecoveryIntent,
    (item) => (item.category === 'distortion' || item.category === 'trigger' || item.category === 'pattern' || item.category === 'tactic' ? 2 : 1),
  )

  const compact = {
    ...snapshot,
    habits,
    tasks,
    goals,
    skills,
    memory,
    mood7d: moodIntent || cbtOrRecoveryIntent ? snapshot.mood7d : [],
    completedTasks7d: {
      count: snapshot.completedTasks7d.count,
      recentTitles: progressIntent ? snapshot.completedTasks7d.recentTitles : [],
    },
  }
  return { ok: true, snapshot: compact, bytes: new TextEncoder().encode(JSON.stringify(compact)).byteLength }
}

export async function readBoundedJsonBody(request) {
  const declaredLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return { ok: false, error: 'body-too-large' }
  }
  const reader = request.body?.getReader()
  if (!reader) return { ok: true, value: null }
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {})
        return { ok: false, error: 'body-too-large' }
      }
      chunks.push(value)
    }
  } catch {
    return { ok: false, error: 'invalid-body' }
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) }
  } catch {
    return { ok: true, value: null }
  }
}
