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

function terms(text) {
  return new Set(
    (String(text ?? '').toLocaleLowerCase('ru').match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .filter((word) => !STOP_WORDS.has(word)),
  )
}

function relevance(text, queryTerms) {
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
  const taskIntent = /задач|дела|план|расплан|перенес|расписан|срок|приоритет|времени/i.test(query)
  const habitIntent = /привыч|ритуал|режим|мини[- ]?верси|отмети/i.test(query)
  const goalIntent = /цел[а-яё]*|развит|прогресс|приоритет/i.test(query)
  const skillIntent = /навык|обуч|практик|хобби|учить/i.test(query)
  const memoryIntent = /помн|предпоч|обычно|раньше|досье|учти|запом|памят|заметк|обо мне/i.test(query)
  const progressIntent = /прогресс|сколько сделал|что получилось|итог|динамик/i.test(query)
  const moodIntent = /настроен|энерг|стресс|устал|тревож|эмоц|самочувств|спит|сплю/i.test(query)
  const cbtOrRecoveryIntent = /тяг|срыв|игр|ставк|казин|слот|депозит|мысл|искажен|убежден|стыд|вин|злост|одиноч|скук|боюсь|страх|плохо|тяжел|накрыв|сорва|держит|опор|копинг|психолог|терап|разбер|поговор|чувств|отыгр/i.test(query)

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
