import { describe, expect, it } from 'vitest'
import { createDeepSeek } from './deepseek.js'

/** Уровень, который реально уходит в запрос к модели. */
async function sentEffort(options, defaultReasoningEffort) {
  let body = null
  const client = createDeepSeek({
    apiKey: 'test',
    defaultReasoningEffort,
    log: () => {},
    fetcher: async (_url, init) => {
      body = JSON.parse(init.body)
      return Response.json({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: {} })
    },
  })
  await client.complete({ system: 's', user: 'u', ...options })
  return body.reasoning_effort
}

describe('глубина размышления по видам запросов', () => {
  it('фоновая работа думает максимально, короткие подсказки — быстро', async () => {
    for (const kind of ['agentTick', 'weeklyBrief', 'monthly', 'insights']) expect(await sentEffort({ kind })).toBe('max')
    for (const kind of ['suggest', 'distortionExercise']) expect(await sentEffort({ kind })).toBe('low')
  })

  it('беседа и разборы берут общий уровень сервера', async () => {
    for (const kind of ['chat', 'thought', 'lapse', 'claims']) {
      expect(await sentEffort({ kind })).toBe('high')
      expect(await sentEffort({ kind }, 'max')).toBe('max')
    }
  })

  it('явный уровень важнее таблицы, а без размышления уровень не отправляется', async () => {
    expect(await sentEffort({ kind: 'chat', reasoningEffort: 'low' })).toBe('low')
    expect(await sentEffort({ kind: 'line', enableThinking: false })).toBeUndefined()
  })
})
