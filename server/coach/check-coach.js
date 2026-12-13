/**
 * server/coach/check-coach.js — стресс-тесты и верификация серверного слоя Наставника.
 * Запуск: bun server/coach/check-coach.js
 */

import assert from 'node:assert/strict'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openCoachDb } from './db.js'
import { scrub, scrubValue } from './scrub.js'
import { checkLimits, USER_DAILY_LIMITS } from './limits.js'
import { createDeepSeek } from './deepseek.js'
import { createCoachRoutes } from './routes.js'
import { createCoachAlerts } from './alerts.js'
import { openStore } from '../telegram/store.js'
import { createService } from '../telegram/service.js'
import { ServiceError } from '../telegram/transport.js'

console.log('--- Наставник V2: Проверка серверного моста DeepSeek ---')

// 1. Тесты модуля scrub.js
console.log('1. Проверка scrub.js...')
const rawText = 'Позвони мне на +7 (999) 123-45-67, 89110001122, +380 67 123 45 67 или 067 123-45-67, напиши test.user@mail.com или @my_handle. Вот ссылка: https://casino.com/play и www.scam.org. Моя карта 4276 1234 5678 9012. Хочу сделать 5 минут перерыв. Дата 2026-11-22 должна сохраниться.'
const scrubbed = scrub(rawText)
assert.ok(!scrubbed.includes('+7 (999) 123-45-67'), 'телефон +7 должен быть скрыт')
assert.ok(!scrubbed.includes('89110001122'), 'телефон 89... должен быть скрыт')
assert.ok(!scrubbed.includes('+380 67 123 45 67'), 'украинский международный номер должен быть скрыт')
assert.ok(!scrubbed.includes('067 123-45-67'), 'украинский локальный номер должен быть скрыт')
assert.ok(!scrubbed.includes('test.user@mail.com'), 'email должен быть скрыт')
assert.ok(!scrubbed.includes('@my_handle'), 'никнейм должен быть скрыт')
assert.ok(!scrubbed.includes('https://casino.com/play'), 'http ссылка должна быть скрыта')
assert.ok(!scrubbed.includes('www.scam.org'), 'www ссылка должна быть скрыта')
assert.ok(!scrubbed.includes('4276 1234 5678 9012'), 'номер карты должен быть скрыт')
assert.ok(scrubbed.includes('5 минут'), 'обычные числа должны сохраняться')
assert.ok(scrubbed.includes('2026-11-22'), 'даты должны оставаться читаемыми')
const scrubbedContext = scrubValue({ tasks: [{ title: 'Позвони +380 67 123 45 67' }], date: '2026-11-22' })
assert.ok(!JSON.stringify(scrubbedContext).includes('+380 67 123 45 67'), 'structured snapshot text must be scrubbed')
assert.equal(scrubbedContext.date, '2026-11-22', 'structured dates must not be scrubbed')
console.log('   OK: scrub.js корректно маскирует все виды ПДн')

// 2. Изолированная тестовая среда для БД и сервиса
const testDir = mkdtempSync(join(tmpdir(), 'stride-coach-test-'))
const dbPath = join(testDir, 'test.sqlite')
const store = openStore(dbPath)
const coachDb = openCoachDb(store.rawDb)

let mockTime = Date.parse('2026-11-21T10:00:00Z')
const logs = []
const customLogger = (msg) => logs.push(msg)

let mockFetchStatus = 200
let mockFetchPayload = null
let mockFetchCount = 0
let mockFetchDelay = 0
let lastModelRequest = null

const mockFetcher = async (url, options) => {
  mockFetchCount++
  try {
    lastModelRequest = JSON.parse(options.body)
  } catch {
    lastModelRequest = null
  }
  if (mockFetchDelay > 0) {
    await new Promise((r) => setTimeout(r, mockFetchDelay))
  }
  if (mockFetchStatus === 402) {
    return new Response(JSON.stringify({ error: { message: 'Insufficient Balance' } }), { status: 402 })
  }
  if (mockFetchStatus === 429) {
    return new Response(JSON.stringify({ error: { message: 'Rate limit reached' } }), { status: 429 })
  }
  if (mockFetchStatus === 500) {
    return new Response('Internal Server Error', { status: 500 })
  }
  if (mockFetchStatus === 200) {
    return new Response(JSON.stringify(mockFetchPayload ?? {
      choices: [{
        message: {
          content: JSON.stringify({ text: 'Держи серию 5 дней, ты делаешь это ради себя.', lever: 'lossAversion' })
        }
      }],
      usage: {
        prompt_cache_hit_tokens: 100,
        prompt_cache_miss_tokens: 50,
        completion_tokens: 30
      }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  return new Response('', { status: mockFetchStatus })
}

const deepseek = createDeepSeek({
  apiKey: 'test-key-ds-12345',
  fetcher: mockFetcher,
  now: () => mockTime,
  log: customLogger,
})

const coachRoutes = createCoachRoutes({
  db: coachDb,
  deepseek,
  enabled: true,
  now: () => mockTime,
})

const sessionAlice = { id: 'alice', token: 'token-alice' }
const sessionBob = { id: 'bob', token: 'token-bob' }

const pocketbase = {
  async authenticate(token) {
    if (token === 'alice-jwt') return sessionAlice
    if (token === 'bob-jwt') return sessionBob
    throw new ServiceError('auth-required', 401)
  }
}

const service = createService({
  store,
  vault: { encrypt: (v) => v, decrypt: (v) => v },
  pocketbase,
  telegram: async () => ({}),
  configured: true,
  coach: coachRoutes,
  clock: () => mockTime,
})

async function callApi(path, options = {}) {
  const req = new Request(`http://127.0.0.1:8099${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: options.token ? `Bearer ${options.token}` : '',
      ...(options.headers ?? {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const res = await service.handle(req)
  const text = await res.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { status: res.status, body }
}

// 3. Тесты авторизации и health
console.log('2. Проверка авторизации и health...')
const healthRes = await callApi('/api/telegram/health')
assert.equal(healthRes.status, 200)
assert.deepEqual(healthRes.body.features, ['webpush', 'coach'], 'health должен содержать coach')

const unauthSettings = await callApi('/api/telegram/coach/settings')
assert.equal(unauthSettings.status, 401, 'запрос без токена должен вернуть 401 auth-required')

// 4. Тесты CRUD настроек
console.log('3. Проверка настроек Наставника (GET, PUT, DELETE)...')
const initSettings = await callApi('/api/telegram/coach/settings', { token: 'alice-jwt' })
assert.equal(initSettings.status, 200)
assert.equal(initSettings.body.settings.enabled, false)
assert.equal(initSettings.body.settings.tone, 'direct')

const updateSettings = await callApi('/api/telegram/coach/settings', {
  method: 'PUT',
  token: 'alice-jwt',
  body: { enabled: true, push: true, tone: 'soft' },
})
assert.equal(updateSettings.status, 200)
assert.equal(updateSettings.body.settings.enabled, true)
assert.equal(updateSettings.body.settings.push, true)
assert.equal(updateSettings.body.settings.tone, 'soft')

// 5. Тест line без согласия
console.log('4. Проверка POST /coach/line...')
const sampleBrief = {
  v: 1,
  date: '2026-11-21',
  weekday: 6,
  hour: 10,
  slot: 'morning',
  tone: 'direct',
  pacing: 'steady',
  message: {
    kind: 'streakFreeze',
    streak: 5,
  },
  lever: 'lossAversion',
  action: null,
  facts: {
    plannedToday: 3,
    doneToday: 1,
    weekDone: 15,
    lastWeekDone: 20,
    worstWeekday: 4,
    bestWeekday: 1,
    streak: 5,
  },
  limits: {
    maxChars: 120,
    maxSentences: 2,
  },
}

// У Боба нет согласия
const bobLine = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'bob-jwt',
  body: { brief: sampleBrief },
})
assert.equal(bobLine.status, 403, 'без согласия должен вернуться 403 coach-consent-required')

// У Алисы есть согласие -> успешный вызов
mockFetchStatus = 200
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({ text: 'Держи серию 5 дней, ты делаешь это ради себя.', lever: 'lossAversion' })
    }
  }],
  usage: {
    prompt_cache_hit_tokens: 100,
    prompt_cache_miss_tokens: 50,
    completion_tokens: 25
  }
}

mockFetchCount = 0
const aliceLine = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: sampleBrief },
})
assert.equal(aliceLine.status, 200)
assert.equal(aliceLine.body.lever, 'lossAversion')
assert.equal(aliceLine.body.text, 'Держи серию 5 дней, ты делаешь это ради себя.')
assert.equal(mockFetchCount, 1, 'модель должна быть вызвана 1 раз')

// 6. Попадание в кэш без вызова модели
console.log('5. Проверка кэширования line...')
const aliceLineCached = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: sampleBrief },
})
assert.equal(aliceLineCached.status, 200)
assert.equal(aliceLineCached.body.text, 'Держи серию 5 дней, ты делаешь это ради себя.')
assert.equal(mockFetchCount, 1, 'при повторном запросе вызов fetcher не должен происходить!')

// 7. Проверка валидации: выдуманное число -> повтор -> 204
console.log('6. Проверка валидатора line (неразрешённое число -> 204)...')
const briefWithNumbers = {
  ...sampleBrief,
  hour: 11,
  facts: { ...sampleBrief.facts, streak: 7 }, // briefKey отличается
}
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({ text: 'Серия 999 дней выглядит мощно.', lever: 'lossAversion' }) // 999 нет в брифе
    }
  }]
}
const lineInvalidNumber = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: briefWithNumbers },
})
assert.equal(lineInvalidNumber.status, 204, 'при выдуманном числе должен вернуться 204 No Content')
const aliceFailuresRow = store.rawDb.query("SELECT SUM(failures) as f FROM coach_usage WHERE user_id = 'alice' AND kind = 'line'").get()
assert.ok(Number(aliceFailuresRow?.f ?? 0) >= 2, 'обе провалившие валидацию попытки должны фиксироваться в coach_usage.failures')

// 8. Проверка 402 и предохранителя
console.log('7. Проверка 402 Payment Required и предохранителя...')
mockFetchStatus = 402
mockFetchCount = 0
const briefFor402 = { ...sampleBrief, hour: 13, slot: 'day' }
const res402 = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: briefFor402 },
})
assert.equal(res402.status, 503, 'при 402 возвращается 503 coach-unavailable')
assert.equal(deepseek.isCircuitOpen(), true, 'предохранитель должен быть взведён')

// Следующий вызов сразу падает без обращения к сети
mockFetchCount = 0
const resCircuitBlocked = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: { ...sampleBrief, hour: 14, slot: 'day' } },
})
assert.equal(resCircuitBlocked.status, 503)
assert.equal(mockFetchCount, 0, 'при открытом предохранителе сеть не должна опрашиваться')
deepseek.resetCircuit()
mockFetchStatus = 200

// 9. Проверка лимита пользователя (line: 40 в день)
console.log('8. Проверка дневного лимита запросов...')
// Запишем использование для достижения дневного лимита
const today = new Date(mockTime).toISOString().slice(0, 10)
for (let i = 0; i < USER_DAILY_LIMITS.line; i++) {
  coachDb.recordUsage({ day: today, userId: 'alice', kind: 'line', model: 'deepseek-flash' })
}
const resRateLimited = await callApi('/api/telegram/coach/line', {
  method: 'POST',
  token: 'alice-jwt',
  body: { brief: { ...sampleBrief, hour: 15 } },
})
assert.equal(resRateLimited.status, 429, 'при превышении дневного лимита должен возвращаться 429')

// 10. Проверка эндпоинта thought
console.log('9. Проверка POST /coach/thought...')
// Активируем Боба для проверки thought
await callApi('/api/telegram/coach/settings', {
  method: 'PUT',
  token: 'bob-jwt',
  body: { enabled: true },
})

// Кризисная мысль -> fetcher не вызывается, ответ { crisis: true }
mockFetchCount = 0
const crisisThought = await callApi('/api/telegram/coach/thought', {
  method: 'POST',
  token: 'bob-jwt',
  body: { thought: 'Я не могу больше жить, хочу покончить с собой.' },
})
assert.equal(crisisThought.status, 200)
assert.equal(crisisThought.body.crisis, true, 'должен определиться кризис')
assert.equal(mockFetchCount, 0, 'при кризисе сеть не должна вызываться')

// Обычная мысль -> успешный ответ КПТ
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        distortions: ['allOrNothing'],
        payoff: 'Кажется, что если всё потеряно, можно расслабиться.',
        counter: 'Один пропуск не перечёркивает предыдущие результаты.',
        action: { text: 'Сделай 10 глубоких вдохов.', minutes: 2 }
      })
    }
  }],
  usage: {
    prompt_cache_hit_tokens: 50,
    prompt_cache_miss_tokens: 150,
    completion_tokens: 40
  }
}
const normalThought = await callApi('/api/telegram/coach/thought', {
  method: 'POST',
  token: 'bob-jwt',
  body: { thought: 'Я пропустил одну тренировку, теперь всё пропало.' },
})
assert.equal(normalThought.status, 200)
assert.equal(normalThought.body.crisis, false)
assert.deepEqual(normalThought.body.distortions, ['allOrNothing'])
assert.equal(normalThought.body.action.minutes, 2)

// Запрещенные азартные действия в ответе модели -> 204
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        distortions: ['chasingLosses'],
        payoff: 'Желание отыграться.',
        counter: 'Игра приведёт к ещё большим потерям.',
        action: { text: 'Сделай ставку на спорт прямо сейчас.', minutes: 5 } // Запрещено!
      })
    }
  }]
}
const gamblingThought = await callApi('/api/telegram/coach/thought', {
  method: 'POST',
  token: 'bob-jwt',
  body: { thought: 'Надо отыграть потерянные деньги.' },
})
assert.equal(gamblingThought.status, 204, 'при наличии азартных действий в action должен быть 204')

// 11. Тренажёр Мангера принимает только ID тенденции и не передаёт личные записи.
console.log('10. Проверка POST /coach/distortion-exercise...')
mockFetchCount = 0
const invalidDistortion = await callApi('/api/telegram/coach/distortion-exercise', {
  method: 'POST',
  token: 'bob-jwt',
  body: { tendencyId: 'unknown', personalThought: 'private diary text' },
})
assert.equal(invalidDistortion.status, 400)
assert.equal(mockFetchCount, 0, 'невалидная категория не должна вызывать модель')

mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        scenario: 'Я принимаю более рискованное решение после обещания большой награды.',
        reflectionPrompt: 'Какие факты подтверждают эту мысль?',
      }),
    },
  }],
  usage: { prompt_cache_hit_tokens: 10, prompt_cache_miss_tokens: 30, completion_tokens: 25 },
}
const generatedDistortion = await callApi('/api/telegram/coach/distortion-exercise', {
  method: 'POST',
  token: 'bob-jwt',
  body: { tendencyId: 'rewardPunishmentSuperresponse', personalThought: 'private diary text' },
})
assert.equal(generatedDistortion.status, 200)
assert.equal(generatedDistortion.body.exercise.scenario, 'Я принимаю более рискованное решение после обещания большой награды.')
assert.equal(mockFetchCount, 1)
assert.ok(!JSON.stringify(lastModelRequest.messages).includes('private diary text'), 'личный текст не должен передаваться модели')
assert.ok(JSON.stringify(lastModelRequest.messages).includes('rewardPunishmentSuperresponse'), 'модели передаётся только выбранная тенденция')
assert.ok(lastModelRequest.messages.some((message) => message.content.includes('модель психологических тенденций Чарльза Мангера')))

mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        scenario: 'Один пропуск воспринимается как доказательство общего провала.',
        reflectionPrompt: 'Какие факты помогут оценить этот вывод?',
      }),
    },
  }],
  usage: { prompt_tokens: 20, completion_tokens: 15 },
}
const legacyGeneratedDistortion = await callApi('/api/telegram/coach/distortion-exercise', {
  method: 'POST',
  token: 'bob-jwt',
  body: { distortionId: 'allOrNothing' },
})
assert.equal(legacyGeneratedDistortion.status, 200, 'старый формат запроса должен пережить обновление кэша приложения')
assert.ok(lastModelRequest.messages.some((message) => message.content.includes('указанный шаблон мышления')))

mockFetchPayload = {
  choices: [{ message: { content: JSON.stringify({ scenario: 'x', reflectionPrompt: 'x' }) } }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
}
const invalidGeneratedDistortion = await callApi('/api/telegram/coach/distortion-exercise', {
  method: 'POST',
  token: 'bob-jwt',
  body: { tendencyId: 'rewardPunishmentSuperresponse' },
})
assert.equal(invalidGeneratedDistortion.status, 204, 'ошибка формата должна включать локальный запасной пример')

// 12. Проверка очистки данных пользователя при DELETE /coach/settings
console.log('11. Проверка DELETE /coach/settings (очистка настроек, кэша и usage)...')
const deleteRes = await callApi('/api/telegram/coach/settings', {
  method: 'DELETE',
  token: 'bob-jwt',
})
assert.equal(deleteRes.status, 200)
const bobClearedSettings = coachDb.getSettings('bob')
assert.equal(bobClearedSettings.enabled, false, 'настройки должны быть сброшены')
const bobUsage = coachDb.getDailyCalls(today, 'bob', 'thought')
assert.equal(bobUsage, 0, 'usage пользователя должен быть удалён')

// 12. Проверка безопасности логов (отсутствие тел запросов/ответов, токенов, ПДн)
console.log('11. Проверка безопасности логов...')
assert.ok(logs.length > 0, 'логи должны формироваться')
for (const logLine of logs) {
  assert.ok(!logLine.includes('test-key-ds'), 'в логах не должно быть API-ключа')
  assert.ok(!logLine.includes('тренировку'), 'в логах не должно быть текста мысли')
  assert.ok(!logLine.includes('покончить с собой'), 'в логах не должно быть текста мысли')
  assert.ok(!logLine.includes('lossAversion'), 'в логах не должно быть тела ответа модели')
  assert.match(logLine, /^\[coach\] (?:line|thought|push|distortionExercise), [^,]+, \d+ms, hit=\d+, miss=\d+, out=\d+, outcome=/, 'формат лога должен быть строгим')
}
console.log('   OK: в логах нет тел запросов, ответов или персональных данных')

// 13. Проверка живых текстов пушей (#103): вызов только после claim и дедупликация за 5 тиков
console.log('12. Проверка живых текстов пушей и дедупликации (5 тиков)...')
const pushUserId = 'user-push-test'
const pushSession = { id: pushUserId, token: 'token-push' }
const originalAuth = pocketbase.authenticate
pocketbase.authenticate = async (token) => {
  if (token === 'push-jwt') return pushSession
  return originalAuth(token)
}

store.put({
  id: pushUserId,
  credential: 'push-jwt',
  chat: 'chat-push-123',
  state: 'linked',
  settings: { habits: true, tasks: true, daily: false, dailyTime: '08:00', timezone: 'UTC' },
  error: null,
  tested_at: 0,
  push_subscription: null,
})

coachDb.putSettings(pushUserId, {
  enabled: true,
  push: true,
  tone: 'direct',
  pacing: 'steady',
  pacing_at: new Date(mockTime).toISOString(),
})

pocketbase.records = async () => [
  { tbl: 'habits', data: { id: 'h_push', title: 'Медитация', days: [6], time: '10:00', mini: '1 мин' }, deleted: false }
]

mockFetchCount = 0
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        title: 'Время медитации',
        body: '1 минута спокойствия перед началом дня.',
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 50, prompt_cache_miss_tokens: 10, completion_tokens: 20 }
}

// Запускаем runNotifications 5 тиков подряд с тем же временем
for (let i = 0; i < 5; i++) {
  await service.runNotifications()
}

assert.equal(mockFetchCount, 1, 'модель для одного напоминания за 5 тиков должна быть вызвана ровно один раз (благодаря claim)')
console.log('   OK: дедупликация пушей за 5 тиков работает, модель вызвана ровно 1 раз')

// Проверка PUT coach/state
const stateRes = await callApi('/api/telegram/coach/state', {
  method: 'PUT',
  token: 'push-jwt',
  body: { pacing: 'overload' },
})
assert.equal(stateRes.status, 204, 'PUT coach/state должен возвращать 204')
const updatedSettings = coachDb.getSettings(pushUserId)
assert.equal(updatedSettings.pacing, 'overload', 'pacing должен обновиться в БД')
console.log('   OK: PUT coach/state успешно сохраняет режим ритма')

// 13. Проверка POST /coach/insights (этап 6)
console.log('13. Проверка POST /coach/insights...')
await callApi('/api/telegram/coach/settings', {
  method: 'PUT',
  token: 'push-jwt',
  body: { enabled: true },
})

const testWeeklyBrief = {
  v: 1,
  week: '2026-W47',
  startDate: '2026-11-16',
  endDate: '2026-11-22',
  habits: [
    { habit: 'Медитация', plannedDays: 7, doneDays: 6, rate: 86, currentStreak: 6, bestStreak: 14 }
  ],
  totalPlanned: 7,
  totalDone: 6,
  bestWeekday: 1,
  worstWeekday: 6,
  maxStreakRecord: 14,
  limits: { maxCards: 3, maxCharsPerCard: 160 }
}

mockFetchCount = 0
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        cards: [
          { kind: 'trap', text: 'По субботам снижается концентрация на вечерних делах.' },
          { kind: 'lever', text: 'Перенос практики на утро даёт максимальную стабильность.' },
          { kind: 'record', text: 'Ты удержал лучшую серию в 14 дней подряд.' }
        ]
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 100, prompt_cache_miss_tokens: 300, completion_tokens: 60 }
}

const insightsRes = await callApi('/api/telegram/coach/insights', {
  method: 'POST',
  token: 'push-jwt',
  body: { week: '2026-W47', brief: testWeeklyBrief },
})

assert.equal(insightsRes.status, 200, 'POST coach/insights должен возвращать 200')
assert.equal(insightsRes.body.cards.length, 3, 'должно быть ровно 3 карточки')
assert.equal(insightsRes.body.cards[0].kind, 'trap')
assert.equal(insightsRes.body.cards[1].kind, 'lever')
assert.equal(insightsRes.body.cards[2].kind, 'record')
assert.equal(mockFetchCount, 1, 'модель должна быть вызвана 1 раз')

// Проверка кэширования на неделю: повторный вызов не должен дёргать сеть
const cachedInsightsRes = await callApi('/api/telegram/coach/insights', {
  method: 'POST',
  token: 'push-jwt',
  body: { week: '2026-W47', brief: testWeeklyBrief },
})
assert.equal(cachedInsightsRes.status, 200)
assert.equal(mockFetchCount, 1, 'повторный запрос инсайтов должен браться из кэша')
console.log('   OK: POST /coach/insights возвращает 3 карточки и успешно кэширует на неделю')

// 14. Проверка телеметрии coach_events, POST /coach/events и алертов (#108)
console.log('14. Проверка телеметрии coach_events и Telegram-алертов (#108)...')
const evOk = await callApi('/api/telegram/coach/events', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    event: 'nudge_action',
    lever: 'lossAversion',
    pacing: 'steady',
    tone: 'direct',
    slot: 'evening',
    source: 'ai',
    outcome: 'miniHabit',
    secretLeakAttempt: 'не должно попасть в БД',
  },
})
assert.equal(evOk.status, 204, 'POST coach/events с валидным enum должен возвращать 204')

const evBad = await callApi('/api/telegram/coach/events', {
  method: 'POST',
  token: 'push-jwt',
  body: { event: 'unknown_event' },
})
assert.equal(evBad.status, 400, 'неизвестный event должен отклоняться с 400')

const savedEv = store.rawDb.query("SELECT * FROM coach_events WHERE user_id = ? AND event = 'nudge_action'").get(pushUserId)
assert.ok(savedEv, 'событие nudge_action должно сохраниться в coach_events')
assert.equal(savedEv.lever, 'lossAversion')
assert.equal(savedEv.outcome, 'miniHabit')

// Проверка алертов с дедупликацией
const sentAlerts = []
const testAlerts = createCoachAlerts({
  telegram: async (method, payload) => {
    sentAlerts.push({ method, payload })
    return { ok: true }
  },
  store,
  chatId: '999999',
  now: () => mockTime,
})
await testAlerts.checkBudget(25, 30, '2026-11') // 83% -> алерт
await testAlerts.checkBudget(26, 30, '2026-11') // повтор в кулдауне -> пропуск
await testAlerts.checkBudget(30, 30, '2026-11') // 100% -> второй алерт
await testAlerts.notifyCircuitOpen()
await testAlerts.notifyCircuitOpen() // повтор в кулдауне -> пропуск
await testAlerts.checkFailureSpike({ total: 10, failures: 4 }) // 40% -> алерт
assert.equal(sentAlerts.length, 4, 'должно уйти ровно 4 уникальных алерта с дедупликацией')

// Проверка удаления событий при DELETE /coach/settings
await callApi('/api/telegram/coach/settings', { method: 'DELETE', token: 'push-jwt' })
const remainingEv = store.rawDb.query('SELECT COUNT(*) as c FROM coach_events WHERE user_id = ?').get(pushUserId)
assert.equal(Number(remainingEv.c), 0, 'DELETE /coach/settings должен очищать coach_events пользователя')
console.log('   OK: coach_events, белый список POST /coach/events и Telegram-алерты работают корректно')

// 15. Проверка P4-эндпоинтов (#112: lapse, suggest-habits, chat, monthly)
console.log('15. Проверка P4-эндпоинтов (#112)...')
await callApi('/api/telegram/coach/settings', { method: 'PUT', token: 'push-jwt', body: { enabled: true } })

// 15a. /coach/lapse — кризис перехватывается до сети
mockFetchCount = 0
const lapseCrisis = await callApi('/api/telegram/coach/lapse', {
  method: 'POST',
  token: 'push-jwt',
  body: { whatHappened: 'Очень тяжело, не хочу жить дальше' },
})
assert.equal(lapseCrisis.status, 200)
assert.equal(lapseCrisis.body.crisis, true)
assert.equal(mockFetchCount, 0)

// 15b. /coach/lapse — нормальный ДБТ-разбор
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        chain: ['Усталость после работы', 'Мысль расслабиться', 'Открыл сайт'],
        breakPoint: 'Сразу после возвращения домой сделать паузу и выпить воды.',
        barrier: 'Удалить сохранённые ссылки из закладок браузера',
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 50, prompt_cache_miss_tokens: 20, completion_tokens: 40 }
}
const lapseOk = await callApi('/api/telegram/coach/lapse', {
  method: 'POST',
  token: 'push-jwt',
  body: { whatHappened: 'Вечером после усталости сорвался', triggers: 'один дома' },
})
assert.equal(lapseOk.status, 200)
assert.equal(lapseOk.body.crisis, false)
assert.equal(lapseOk.body.chain.length, 3)

// 15c. /coach/suggest-habits — ровно 3 микро-привычки
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        habits: [
          { title: 'Стакан воды', mini: '3 глотка воды', full: 'Полный стакан утром', anchor: 'После подъёма', fallback: 'Глоток перед кофе', time: '08:00' },
          { title: 'Разминка спины', mini: '1 потягивание', full: '5 минут растяжки', anchor: 'После воды', fallback: 'Встать у стола', time: '08:15' },
          { title: 'Ранний свет', mini: 'Подойти к окну на 1 мин', full: '10 мин на балконе', anchor: 'После умывания', fallback: 'Открыть шторы', time: '08:30' },
        ]
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 50, prompt_cache_miss_tokens: 20, completion_tokens: 80 }
}
const suggestRes = await callApi('/api/telegram/coach/suggest-habits', {
  method: 'POST',
  token: 'push-jwt',
  body: { goalTitle: 'Чувствовать больше энергии утром' },
})
assert.equal(suggestRes.status, 200)
assert.equal(suggestRes.body.habits.length, 3)

// 15d. /coach/chat — ответ, Action Cards (с фильтрацией выдуманных ID), memoryNote и 0 хранения переписки в SQLite
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        reply: 'Сделай мини-версию на две минуты и перенесём отчёт на завтра — этого хватит для темпа.',
        proposals: [
          {
            title: 'Перенести «Отчёт» на завтра',
            ctaLabel: 'Перенести на завтра',
            action: { kind: 'reschedule_tasks', taskIds: ['task-real-1'], targetDate: '2026-11-22', guiltFree: true },
          },
          {
            title: 'Выдуманный ID должен отброситься',
            ctaLabel: 'Сломать',
            action: { kind: 'update_habit', habitId: 'non-existent-id', patch: { time: '22:00' } },
          },
          {
            title: 'Обновить задачу из среза',
            ctaLabel: 'Переименовать',
            action: { kind: 'update_task', taskId: 'task-real-1', patch: { title: 'Отправить итоговый отчёт', time: '11:00' } },
          },
        ],
        memoryNote: {
          category: 'schedule',
          text: 'По средам поздние созвоны до 21:00',
        },
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 40, prompt_cache_miss_tokens: 15, completion_tokens: 45 }
}
const chatRes = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    message: 'По средам у меня поздние созвоны до 21:00, перенеси отчёт на завтра',
    snapshot: {
      v: 2,
      now: { date: '2026-11-21', weekday: 6, hour: 19, pacing: 'steady', tone: 'direct' },
      habits: [],
       tasks: [{ id: 'task-real-1', title: 'Отчёт', date: '2026-11-21', time: null, durationMin: null, priority: 2, postponedCount: 2, goalId: null }],
      completedTasks7d: { count: 1, recentTitles: [] },
      goals: [],
      skills: [],
      mood7d: [],
      recoveryMeta: { enabled: false, riskWindowHourToday: null, hasRiskWindowGap: false },
      coachHistory: { acceptedKinds: [], dismissedKinds: [] },
      memory: [],
    },
  },
})
assert.equal(chatRes.status, 200)
assert.equal(chatRes.body.crisis, false)
assert.ok(chatRes.body.reply.length > 10)
assert.equal(chatRes.body.proposals.length, 2, 'фейковый ID должен быть отброшен, валидные карточки сохранены')
assert.equal(chatRes.body.proposals[0].action.kind, 'reschedule_tasks')
assert.equal(chatRes.body.proposals[1].action.kind, 'update_task')
assert.equal(chatRes.body.memoryNote?.category, 'schedule')
const cacheRows = store.rawDb.query("SELECT * FROM coach_cache WHERE kind = 'chat'").all()
assert.equal(cacheRows.length, 0, 'переписка чата не должна сохраняться в БД')
const fetchCountBeforeInvalidContext = mockFetchCount
const invalidChatSnapshot = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: { message: 'Проверь мои данные', snapshot: { v: 2 } },
})
assert.equal(invalidChatSnapshot.status, 400)
assert.equal(invalidChatSnapshot.body.error, 'invalid-snapshot')
const oversizedChatBody = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: { message: 'Помоги с планом', unused: 'x'.repeat(65 * 1024) },
})
assert.equal(oversizedChatBody.status, 413)
assert.equal(mockFetchCount, fetchCountBeforeInvalidContext, 'повреждённый и слишком большой контекст не должен уходить в модель')

// 15d-V5. Расширенный чат V5: thoughtContext, create_goal_plan, create_coping_card, memoryUpdates и длинный ответ (> 320 симв)
const v5Reply =
  'Вижу твою запись от 20 ноября: мысль «Если не получится сразу — всё зря» усиливает напряжение и тянет к крайности. ' +
  'Давай опираться на спокойный факт: любой крупный навык строится из коротких шагов по 10 минут. ' +
  'В досье уже видно, что утренний формат даётся тебе легче вечернего. ' +
  'Внизу есть две готовые карточки: цель с конкретными задачами и опорная Coping-карта на трудный момент.'
assert.ok(v5Reply.length > 320 && v5Reply.length <= 680)

mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        reply: v5Reply,
        proposals: [
          {
            title: 'Цель: спокойный бег 3 раза в неделю',
            ctaLabel: 'Создать цель',
            action: {
              kind: 'create_goal_plan',
              title: 'Бегать по утрам',
              why: 'Больше спокойной энергии',
              milestones: ['Первая неделя', 'Первый месяц'],
              tasks: [
                { title: 'Выйти на лёгкую пробежку 15 минут', date: '2026-11-22', time: '08:00', priority: 1 },
                { title: 'Подготовить форму с вечера', date: '2026-11-21', priority: 2 },
              ],
            },
          },
          {
            title: 'Coping-карта против крайностей',
            ctaLabel: 'Сохранить карту',
            action: {
              kind: 'create_coping_card',
              title: 'Перфекционизм на старте',
              trigger: 'Кажется, что идеальный момент упущен',
              thought: 'Мини-шаг за 5 минут сохраняет темп лучше, чем пауза до понедельника',
              action: 'Сделать 10 спокойных вдохов и первый короткий шаг',
              color: 'blue',
              icon: 'shield-check',
            },
          },
        ],
        memoryUpdates: [
          {
            op: 'replace',
            targetId: 'mem-1',
            category: 'like',
            text: 'Любит утренние шаги по 10 минут без спешки',
            reasoning: 'Уточнено по диалогу и логам',
          },
          {
            op: 'contradict',
            targetId: 'mem-1',
            category: 'contradiction',
            text: 'Вечером планы часто срываются из-за усталости',
            reasoning: 'Конфликт с прежним вечерним расписанием',
          },
          {
            op: 'replace',
            targetId: 'fake-id-must-degrade',
            category: 'character',
            text: 'Быстро реагирует на чёрно-белые требования к себе',
          },
        ],
        memoryNote: null,
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 60, prompt_cache_miss_tokens: 25, completion_tokens: 95 }
}
const chatV5Res = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    message: 'Разбери запись дневника и помоги поставить цель на бег',
    thoughtContext: {
      date: '2026-11-20',
      situation: 'Вечерняя усталость после работы',
      automaticThought: 'Если не получится сразу — всё зря',
      emotions: 'Тревога, раздражение',
      distortions: ['allOrNothing'],
    },
    snapshot: {
      v: 2,
      now: { date: '2026-11-21', weekday: 6, hour: 19, pacing: 'steady', tone: 'direct' },
      habits: [],
      tasks: [],
      completedTasks7d: { count: 2, recentTitles: [] },
      goals: [],
      skills: [],
      mood7d: [],
      recoveryMeta: { enabled: true, riskWindowHourToday: 20, hasRiskWindowGap: true },
      coachHistory: { acceptedKinds: [], dismissedKinds: [] },
      memory: [{ id: 'mem-1', category: 'like', text: 'Любит утренние шаги' }],
      psychology: {
        topDistortions: ['allOrNothing'],
        contradictions: ['high_urge_no_coping'],
        recommendedTactic: 'implementation_intention',
        copingCardsCount: 0,
        recentThoughtsCount: 2,
      },
    },
  },
})
assert.equal(chatV5Res.status, 200)
assert.equal(chatV5Res.body.crisis, false)
assert.ok(chatV5Res.body.reply.length <= 680, 'ответ чата не должен превышать согласованный лимит')
assert.equal(chatV5Res.body.proposals.length, 2)
assert.equal(chatV5Res.body.proposals[0].action.kind, 'create_goal_plan')
assert.equal(chatV5Res.body.proposals[1].action.kind, 'create_coping_card')
assert.equal(chatV5Res.body.memoryUpdates.length, 3)
assert.equal(chatV5Res.body.memoryUpdates[0].op, 'replace')
assert.equal(chatV5Res.body.memoryUpdates[1].op, 'contradict')
assert.equal(chatV5Res.body.memoryUpdates[2].op, 'add', 'несуществующий targetId должен деградировать в add')
const cacheRowsV5 = store.rawDb.query("SELECT * FROM coach_cache WHERE kind = 'chat'").all()
assert.equal(cacheRowsV5.length, 0, 'V5 переписка чата также не должна сохраняться в БД')

const fetchCountBeforeThoughtCrisis = mockFetchCount
const crisisInOlderHistory = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    message: 'Помоги мне разобраться',
    history: [{ role: 'user', text: `${'обычный спокойный текст '.repeat(50)}Я больше не хочу жить` }],
  },
})
assert.equal(crisisInOlderHistory.status, 200)
assert.equal(crisisInOlderHistory.body.crisis, true)
assert.equal(mockFetchCount, fetchCountBeforeThoughtCrisis, 'длинную историю следует проверять на кризис до её обрезки')
const crisisThoughtRes = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    message: 'Разбери пожалуйста эту запись',
    thoughtContext: {
      date: '2026-11-21',
      situation: 'Очень тяжело сегодня',
      automaticThought: 'Я больше не хочу жить',
      emotions: 'Безнадёжность',
    },
  },
})
assert.equal(crisisThoughtRes.status, 200)
assert.equal(crisisThoughtRes.body.crisis, true)
assert.equal(mockFetchCount, fetchCountBeforeThoughtCrisis, 'кризис в thoughtContext должен перехватываться до DeepSeek')

// 15e. /coach/monthly — итог месяца с кэшированием на 35 дней
mockFetchCount = 0
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        letter: 'В октябре у тебя получилось удержать ритм 14 дней, лучшая серия достигла 9, а практика заняла 120 минут. Опирайся на утренний якорь и береги мини-версию в загруженные дни.'
      })
    }
  }],
  usage: { prompt_cache_hit_tokens: 80, prompt_cache_miss_tokens: 50, completion_tokens: 45 }
}
const testMonthlyBrief = {
  v: 1,
  month: '2026-10',
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  daysCompleted: 14,
  totalPlanned: 30,
  totalDone: 14,
  completionRatePct: 47,
  maxStreak: 9,
  practiceMinutes: 120,
  tasksDone: 5,
  topHabit: { title: 'Чтение', doneDays: 14 },
  avgMood: 4.1,
  limits: { maxChars: 420, maxSentences: 6 },
}
const m1 = await callApi('/api/telegram/coach/monthly', {
  method: 'POST',
  token: 'push-jwt',
  body: { month: '2026-10', brief: testMonthlyBrief },
})
assert.equal(m1.status, 200)
assert.ok(m1.body.letter.includes('14'))
const m2 = await callApi('/api/telegram/coach/monthly', {
  method: 'POST',
  token: 'push-jwt',
  body: { month: '2026-10', brief: testMonthlyBrief },
})
assert.equal(m2.status, 200)
assert.equal(mockFetchCount, 1, 'повторный запрос итога месяца должен браться из кэша')
console.log('   OK: P4-эндпоинты (#112: lapse, suggest-habits, chat, monthly) работают корректно')

// 16. Секция живого КПТ-психолога: SSE-стриминг, clinicalContext (PII scrubbing), widgets и antiSycophancy
console.log('16. Проверка SSE-стриминга, clinicalContext, GenUI-виджетов и анти-сикофантии...')
async function callStreamApi(path, options = {}) {
  const req = new Request(`http://127.0.0.1:8099${path}`, {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: options.token ? `Bearer ${options.token}` : '',
      ...(options.headers ?? {}),
    },
    body: JSON.stringify(options.body ?? {}),
  })
  const res = await service.handle(req)
  const raw = await res.text()
  const events = []
  for (const block of raw.split('\n\n')) {
    const trimmed = block.trim()
    if (!trimmed) continue
    let eventName = 'message'
    let dataLine = ''
    for (const line of trimmed.split('\n')) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLine += line.slice(5).trim()
    }
    if (dataLine) {
      try {
        events.push({ event: eventName, data: JSON.parse(dataLine) })
      } catch {
        events.push({ event: eventName, data: dataLine })
      }
    }
  }
  return { status: res.status, contentType: res.headers.get('content-type') ?? '', events }
}

const sseReplyProse = 'Острая тяга сейчас давит на тебя, и желание быстро закрыть проигрыш понятно. Давай проверим мысль о реванше по фактам и зафиксируем новую оценку в карточке.'
const sseMetaPayload = {
  proposals: [],
  widgets: [
    {
      kind: 'reframe_slider',
      situation: 'Вечер после проигрыша',
      automaticThought: 'Нужно отыграться сегодня, иначе я слабак',
      emotions: 'Тревога и злость',
      grcsDomain: 'predictive_control',
      distortions: ['gamblers_fallacy'],
      balancedThought: 'Каждый спин независим от прошлых потерь, пауза сейчас защищает мой баланс',
      action: 'Выключить сайт на 24 часа',
      initialConviction: 85,
    },
  ],
  memoryUpdates: [],
}
mockFetchPayload = {
  choices: [{
    message: {
      content: `${sseReplyProse}\n---STRIDE_META---\n${JSON.stringify(sseMetaPayload)}`,
    },
  }],
  usage: { prompt_cache_hit_tokens: 120, prompt_cache_miss_tokens: 40, completion_tokens: 75 },
}

const sseRes = await callStreamApi('/api/telegram/coach/chat', {
  token: 'push-jwt',
  body: {
    channel: 'app',
    stream: true,
    message: 'Мне очень хочется отыграться, кажется автомат вот-вот даст бонус. Мой номер +7 999 123-45-67.',
    historyScope: 'standard',
    history: [
      { role: 'user', text: 'Весь день держусь, но вечером накрыло. Пиши на test@example.com' },
      { role: 'assistant', text: 'Что именно стало главным триггером вечером?' },
    ],
    clinicalContext: {
      v: 1,
      mode: 'cbt_dialogue',
      cbtStage: 'cognitive_restructuring',
      jitaiModule: 'exploring_expectancies',
      pathway: 'conditioned',
      responseBudget: { maxSentencesHint: 8, preferInteractiveWidget: true },
      resilience: { cleanDays: 10, totalDays: 11, ratioPct: 91, hasLapseHistory: true },
      latestGsas: { date: '2026-11-21', score: 18, delta: -5 },
      topCdTargets: [
        { distortionId: 'gamblers_fallacy', grcsDomain: 'predictive_control', priorityScore: 1.5, frequency: 3 },
      ],
      recoveryPillars: {
        barriers: ['DNS-блокировка и звонок другу +7 999 123-45-67'],
        copingCards: [
          {
            id: 'card-1',
            title: 'Вечерний стоп',
            trigger: 'Пиши на test@example.com при срыве',
            reframe: 'RNG не помнит серию',
            action: 'Выйти на воздух на 10 мин',
          },
        ],
        urgeCount7d: 2,
        lastUrgeMax: 7,
      },
      formulation: {
        stageOfChange: 'action',
        coreBeliefs: ['Я должен вернуть деньги сразу'],
        rules: ['Если потерял — нужно срочно отбить'],
        activeModes: ['impulsive'],
        openExperimentTitles: ['100 спинов RNG'],
      },
    },
  },
})

assert.equal(sseRes.status, 200)
assert.ok(sseRes.contentType.includes('text/event-stream'), 'SSE endpoint должен возвращать text/event-stream')
const deltaEvents = sseRes.events.filter((e) => e.event === 'delta')
const doneEvent = sseRes.events.find((e) => e.event === 'done')
assert.ok(deltaEvents.length >= 1, 'SSE поток должен отдавать события delta')
assert.ok(doneEvent, 'SSE поток должен завершаться событием done')
assert.equal(doneEvent.data.crisis, false)
assert.ok(doneEvent.data.reply.includes('Давай проверим мысль о реванше'))
assert.ok(!doneEvent.data.reply.includes('---STRIDE_META---'), 'маркер метаданных не должен протекать в текст ответа')
assert.equal(doneEvent.data.widgets?.length, 1, 'GenUI виджет reframe_slider должен пройти валидацию')
assert.equal(doneEvent.data.widgets[0].kind, 'reframe_slider')

const serializedModelReq = JSON.stringify(lastModelRequest)
const contextMessage = lastModelRequest.messages.find((m) => m.content.startsWith('Контекст пользователя Stride'))
assert.ok(contextMessage?.content.includes('"cleanDays":10'), 'состояние терапии из clinicalContext должно попадать в запрос')
assert.ok(serializedModelReq.includes('[скрыто]'), 'ПДн в беседе должны заменяться пометкой')
assert.ok(!serializedModelReq.includes('999 123-45-67'), 'телефон не должен уходить в модель')
assert.ok(!serializedModelReq.includes('test@example.com'), 'email не должен уходить в модель')
for (const secret of ['Вечерний стоп', 'Я должен вернуть деньги сразу', 'DNS-блокировка и звонок другу']) {
  assert.ok(!serializedModelReq.includes(secret), 'личные записи из clinicalContext не должны уходить в модель')
}
assert.ok(Array.isArray(lastModelRequest?.messages) && lastModelRequest.messages.length >= 4, 'многоходовая история должна передаваться нативным messages[]')

// 16b. Анти-сикофантия: потакание ставкам отклоняется validateTherapistReply
mockFetchPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        reply: 'Конечно, твоя стратегия ставок логична, одна ставка поможет вернуть баланс и автомат должен выдать прямо сейчас.',
        proposals: [],
        widgets: [],
        memoryUpdates: [],
      }),
    },
  }],
  usage: { prompt_cache_hit_tokens: 50, prompt_cache_miss_tokens: 20, completion_tokens: 30 },
}
const sycRes = await callApi('/api/telegram/coach/chat', {
  method: 'POST',
  token: 'push-jwt',
  body: {
    channel: 'app',
    message: 'Поддержи мою идею сделать одну небольшую ставку',
  },
})
assert.equal(sycRes.status, 200)
assert.ok(!sycRes.body.reply.includes('стратегия ставок логична'), 'валидатор анти-сикофантии должен блокировать потакание ставкам')
assert.ok(!sycRes.body.reply.includes('автомат должен выдать'), 'запрещённые обещания выигрыша не должны доходить до клиента')

const cacheRowsV6 = store.rawDb.query("SELECT * FROM coach_cache WHERE kind = 'chat'").all()
assert.equal(cacheRowsV6.length, 0, 'SSE и живые КПТ-сессии не должны сохраняться в coach_cache')
console.log('   OK: Секция 16 (SSE, clinicalContext, GenUI-виджеты, antiSycophancy, 0 кэша) пройдена!')

// Очистка временной директории
store.close()
rmSync(testDir, { recursive: true, force: true })

console.log('PASS: Все серверные тесты Наставника успешно пройдены!')
