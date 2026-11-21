import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  hasPushBannedWords,
  personalizePush,
  resolvePacing,
  resolveTone,
} from './push.js'

describe('Coach Push Personalization (#103)', () => {
  const testUserId = 'test-user-push-1'
  let mockCoachDb

  beforeEach(() => {
    mockCoachDb = {
      getSettings: vi.fn(() => ({
        enabled: true,
        push: true,
        tone: 'direct',
        pacing: 'steady',
        pacing_at: new Date().toISOString(),
      })),
      getDailyCalls: vi.fn(() => 0),
      getMonthlyUsd: vi.fn(() => 0),
      getGlobalDailyCalls: vi.fn(() => 0),
      recordUsage: vi.fn(),
    }
  })

  describe('resolvePacing', () => {
    it('возвращает pacing, если прошло меньше 36 часов', () => {
      const now = Date.now()
      const pacingAt = new Date(now - 10 * 60 * 60 * 1000).toISOString() // 10 часов назад
      expect(resolvePacing({ pacing: 'overload', pacing_at: pacingAt }, now)).toBe('overload')
    })

    it('сбрасывает в steady, если прошло 36 часов или более', () => {
      const now = Date.now()
      const pacingAt = new Date(now - 37 * 60 * 60 * 1000).toISOString() // 37 часов назад
      expect(resolvePacing({ pacing: 'overload', pacing_at: pacingAt }, now)).toBe('steady')
    })

    it('возвращает steady при отсутствии pacing или даты', () => {
      expect(resolvePacing(null, Date.now())).toBe('steady')
      expect(resolvePacing({ pacing: null }, Date.now())).toBe('steady')
      expect(resolvePacing({ pacing: 'overload', pacing_at: 'invalid-date' }, Date.now())).toBe('steady')
    })
  })

  describe('resolveTone', () => {
    it('в режимах overload и afterLapse принудительно возвращает soft', () => {
      expect(resolveTone('hard', 'overload')).toBe('soft')
      expect(resolveTone('direct', 'overload')).toBe('soft')
      expect(resolveTone('hard', 'afterLapse')).toBe('soft')
    })

    it('в режиме steady или momentum уважает тон пользователя', () => {
      expect(resolveTone('hard', 'steady')).toBe('hard')
      expect(resolveTone('soft', 'steady')).toBe('soft')
      expect(resolveTone('direct', 'steady')).toBe('direct')
    })
  })

  describe('hasPushBannedWords', () => {
    const banned = ['игра', 'ставка', 'казино', 'тяга', 'срыв', 'зависимость', 'долг', 'деньги', 'букмекер']

    it('обнаруживает запрещённые слова для экрана блокировки', () => {
      expect(hasPushBannedWords('Пора сделать ставку', banned)).toBe(true)
      expect(hasPushBannedWords('Как твоя тяга?', banned)).toBe(true)
      expect(hasPushBannedWords('Опасность срыва сегодня', banned)).toBe(true)
      expect(hasPushBannedWords('Вспомни про долги', banned)).toBe(true)
    })

    it('пропускает безопасные формулировки привычек и целей', () => {
      expect(hasPushBannedWords('Пора: Чтение книги', banned)).toBe(false)
      expect(hasPushBannedWords('10 минут прогулки. Хватит и маленького шага.', banned)).toBe(false)
      expect(hasPushBannedWords('План на день: 3 задачи', banned)).toBe(false)
    })
  })

  describe('personalizePush', () => {
    const sampleReminder = {
      key: 'habit:h1:2026-11-21:08:00',
      kind: 'habit',
      refId: 'h1',
      title: 'Пора: Прогулка',
      body: '15 минут на свежем воздухе',
      text: 'Пора: Прогулка\n15 минут на свежем воздухе',
    }

    const sampleRecords = [
      {
        tbl: 'habits',
        data: { id: 'h1', title: 'Прогулка', days: [1, 2, 3, 4, 5, 6, 7], time: '08:00', mini: '5 минут' },
      },
      {
        tbl: 'checkins',
        data: { habitId: 'h1', date: '2026-11-20', status: 'done' },
      },
    ]

    it('возвращает null, если пуши выключены в coach_settings', async () => {
      mockCoachDb.getSettings.mockReturnValueOnce({ enabled: true, push: false })
      const deepseek = { complete: vi.fn() }

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(res).toBeNull()
      expect(deepseek.complete).not.toHaveBeenCalled()
    })

    it('успешно генерирует живой текст пуша и сохраняет usage', async () => {
      const deepseek = {
        complete: vi.fn().mockResolvedValue({
          json: {
            title: 'Время для прогулки',
            body: '5 минут на свежем воздухе помогут перезагрузиться.',
          },
          usage: {
            hitTokens: 100,
            missTokens: 20,
            outTokens: 15,
            usd: 0.0001,
          },
        }),
      }

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(res).toEqual({
        title: 'Время для прогулки',
        body: '5 минут на свежем воздухе помогут перезагрузиться.',
        text: 'Stride · Время для прогулки\n5 минут на свежем воздухе помогут перезагрузиться.',
      })

      expect(deepseek.complete).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'push',
          timeoutMs: 3500,
        })
      )

      expect(mockCoachDb.recordUsage).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'push',
          userId: testUserId,
        })
      )
    })

    it('отклоняет ответ модели со стоп-словом и возвращает null (fallback)', async () => {
      const deepseek = {
        complete: vi.fn().mockResolvedValue({
          json: {
            title: 'Преодолей тягу',
            body: 'Не поддавайся срыву сегодня.',
          },
        }),
      }

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(res).toBeNull()
    })

    it('отклоняет ответ с markdown или превышением лимита символов', async () => {
      const deepseek = {
        complete: vi.fn().mockResolvedValue({
          json: {
            title: '**Жирный заголовок**',
            body: 'Обычный текст',
          },
        }),
      }

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(res).toBeNull()
    })

    it('при таймауте или сетевой ошибке возвращает null без падения', async () => {
      const deepseek = {
        complete: vi.fn().mockRejectedValue(new Error('timeout')),
      }

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(res).toBeNull()
    })

    it('в режиме overload тон принудительно передаётся в модель как soft', async () => {
      mockCoachDb.getSettings.mockReturnValueOnce({
        enabled: true,
        push: true,
        pacing: 'overload',
        pacing_at: new Date().toISOString(),
        tone: 'hard', // пользователь ставил hard, но в overload должно стать soft
      })

      const deepseek = {
        complete: vi.fn().mockResolvedValue({
          json: {
            title: 'Без спешки',
            body: 'Хватит одного маленького шага.',
          },
        }),
      }

      await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: sampleRecords,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
      })

      expect(deepseek.complete).toHaveBeenCalledWith(
        expect.objectContaining({
          user: expect.stringContaining('"tone":"soft"'),
        })
      )
    })

    it('передаёт реальную серию (current) по createdAt, учитывает limitsConfig и пишет failure: true при отказе (#107)', async () => {
      const recordsWithStreak = [
        {
          tbl: 'habits',
          deleted: false,
          data: { id: 'h1', title: 'Вода', mini: '1 стакан', days: [1, 2, 3, 4, 5, 6, 7], createdAt: '2026-11-18' },
        },
        { tbl: 'checkins', deleted: false, data: { habitId: 'h1', date: '2026-11-19', status: 'done' } },
        { tbl: 'checkins', deleted: false, data: { habitId: 'h1', date: '2026-11-20', status: 'done' } },
        { tbl: 'checkins', deleted: false, data: { habitId: 'h1', date: '2026-11-21', status: 'done' } },
      ]
      const deepseek = {
        complete: vi.fn().mockResolvedValue({
          json: { title: 'Ставка на успех', body: 'Запрещённое слово' },
          usage: { hitTokens: 10, missTokens: 20, outTokens: 5, usd: 0.0001 },
        }),
      }
      const fixedNow = () => Date.parse('2026-11-21T10:00:00Z')

      const res = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: recordsWithStreak,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
        now: fixedNow,
      })

      expect(res).toBeNull()
      expect(deepseek.complete).toHaveBeenCalledWith(
        expect.objectContaining({
          user: expect.stringContaining('"streak":3'),
        })
      )
      expect(mockCoachDb.recordUsage).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'push',
          failure: true,
          outTokens: 5,
        })
      )

      // Кастомный budgetUsd через limitsConfig блокирует вызов
      mockCoachDb.getMonthlyUsd.mockReturnValueOnce(5)
      deepseek.complete.mockClear()
      const blocked = await personalizePush({
        userId: testUserId,
        reminder: sampleReminder,
        records: recordsWithStreak,
        userSettings: { timezone: 'UTC' },
        coachDb: mockCoachDb,
        deepseek,
        limitsConfig: { budgetUsd: 5, dailyLimit: 100 },
        now: fixedNow,
      })
      expect(blocked).toBeNull()
      expect(deepseek.complete).not.toHaveBeenCalled()
    })
  })
})
