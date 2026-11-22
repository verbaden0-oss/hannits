import { describe, expect, it, vi } from 'vitest'
import { buildChatSnapshot, type ChatSnapshotV2 } from '../engine/coach/chatContext'
import type { CoachChatResult } from '../db/coach'
import { createTileAdviceRequester } from './coachTileAdvice'

const snapshot: ChatSnapshotV2 = buildChatSnapshot({
  today: '2026-11-22',
  weekday: 7,
  hour: 12,
  pacing: 'steady',
  tone: 'direct',
  habits: [],
  checkins: [],
  tasks: [],
  goals: [],
  skills: [],
  sessions: [],
  reflections: [],
  recoveryEnabled: false,
  riskWindows: [],
})

const target = {
  id: 'task-1',
  kind: 'task' as const,
  title: 'Подготовить план',
  details: { date: '2026-11-22', goal: 'Закончить проект' },
}

describe('coach tile advice requests', () => {
  it('не обращается к модели, если Наставник не включён', async () => {
    const send = vi.fn(async () => ({ crisis: false, reply: 'Совет.' }) as CoachChatResult)
    const request = createTileAdviceRequester({
      enabled: () => false,
      token: () => null,
      owner: () => null,
      online: () => true,
      snapshot: () => snapshot,
      send,
    })

    await expect(request(target)).resolves.toEqual({ status: 'disabled' })
    expect(send).not.toHaveBeenCalled()
  })

  it('передаёт краткий запрос и структурированный контекст, кэшируя успешный ответ', async () => {
    const send = vi.fn(async () => ({ crisis: false, reply: 'Выбери один небольшой шаг.' }) as CoachChatResult)
    const request = createTileAdviceRequester({
      enabled: () => true,
      token: () => 'test-session-token',
      owner: () => 'test-user',
      online: () => true,
      snapshot: () => snapshot,
      send,
      now: () => 1_000,
    })

    await expect(request(target)).resolves.toEqual({
      status: 'generated',
      advice: 'Выбери один небольшой шаг.',
    })
    await expect(request(target)).resolves.toEqual({
      status: 'generated',
      advice: 'Выбери один небольшой шаг.',
    })

    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        history: [],
        brief: null,
        snapshot,
        message: expect.stringContaining('Подготовить план'),
      }),
      'test-session-token',
    )
  })

  it('показывает сетевой статус без отправки, когда устройство офлайн', async () => {
    const send = vi.fn(async () => ({ crisis: false, reply: 'Совет.' }) as CoachChatResult)
    const request = createTileAdviceRequester({
      enabled: () => true,
      token: () => 'test-session-token',
      owner: () => 'test-user',
      online: () => false,
      snapshot: () => snapshot,
      send,
    })

    await expect(request(target)).resolves.toEqual({ status: 'offline' })
    expect(send).not.toHaveBeenCalled()
  })

  it('не переиспользует ответ другого аккаунта из локального кэша', async () => {
    let owner = 'first-user'
    let calls = 0
    const send = vi.fn(async () => {
      calls += 1
      return { crisis: false, reply: `Совет ${calls}.` } as CoachChatResult
    })
    const request = createTileAdviceRequester({
      enabled: () => true,
      token: () => 'test-session-token',
      owner: () => owner,
      online: () => true,
      snapshot: () => snapshot,
      send,
      now: () => 1_000,
    })

    await request(target)
    owner = 'second-user'
    await request(target)

    expect(send).toHaveBeenCalledTimes(2)
  })

  it('не показывает аварийный ответ модели как персональный совет', async () => {
    const send = vi.fn(async () => ({ crisis: true }) as CoachChatResult)
    const request = createTileAdviceRequester({
      enabled: () => true,
      token: () => 'test-session-token',
      owner: () => 'test-user',
      online: () => true,
      snapshot: () => snapshot,
      send,
    })

    await expect(request(target)).resolves.toEqual({ status: 'unavailable' })
  })
})
