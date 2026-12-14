import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './schema'
import { exportBackup, importBackup, validateBackup } from './backup'
import type { LapseReview, RecoveryPlan, ThoughtRecord, UrgeEntry } from './types'

const plan: RecoveryPlan = {
  id: 'me',
  enabled: true,
  startedAt: '2026-11-01',
  relapses: ['2026-11-10'],
  dailySpend: 125,
  currency: '₴',
  values: ['Семья'],
  warningSigns: ['Бессонница'],
  triggers: ['Стресс'],
  barriers: ['Блокировка сайтов'],
}

const review: LapseReview = {
  id: 'review-a',
  date: '2026-11-10',
  whatHappened: 'Сложный день',
  triggers: ['Стресс'],
  thoughts: ['Не справлюсь'],
  feelings: ['Тревога'],
  whatHelped: ['Позвонил другу'],
  nextTime: 'Выйти на прогулку',
  createdAt: '2026-11-10',
}

const thought: ThoughtRecord = {
  id: 'thought-a',
  date: '2026-11-11',
  situation: 'Разговор',
  automaticThought: 'Меня осудят',
  emotions: 'Тревога',
  evidenceFor: '',
  evidenceAgainst: 'Поддержали',
  balancedThought: 'Я могу уточнить',
  action: 'Спросить',
  createdAt: '2026-11-11',
}

const urge: UrgeEntry = {
  date: '2026-11-12',
  urge: 'Открыть приложение',
  intensity: 7,
  emotion: 'Скука',
  at: '2026-11-12T10:30:00.000Z',
  hour: 12,
}

function resetPrivateState() {
  return db.transaction('rw', [db.recoveryPlan, db.lapseReviews, db.thoughtRecords], async () => {
    await Promise.all([db.recoveryPlan.clear(), db.lapseReviews.clear(), db.thoughtRecords.clear()])
  })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await resetPrivateState()
})

describe('локальные записи в резервной копии', () => {
  it('экспортирует план, разборы, дневник мыслей и журнал тяги', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    const backup = await exportBackup([urge])
    expect(backup.privateData).toMatchObject({
      version: 1,
      recoveryPlan: [plan],
      lapseReviews: [review],
      thoughtRecords: [thought],
      urges: [urge],
    })
  })

  it('заменяет локальные записи данными копии в той же транзакции', async () => {
    const backup = await exportBackup([urge])
    backup.privateData = {
      version: 1,
      recoveryPlan: [plan],
      lapseReviews: [review],
      thoughtRecords: [thought],
      urges: [urge],
    }
    await db.recoveryPlan.put({ ...plan, values: ['Старая запись'] })
    await db.lapseReviews.add({ ...review, id: 'old-review' })
    await db.thoughtRecords.add({ ...thought, id: 'old-thought' })

    await importBackup(backup, 'replace')

    expect(await db.recoveryPlan.toArray()).toMatchObject([plan])
    expect(await db.lapseReviews.toArray()).toMatchObject([review])
    expect(await db.thoughtRecords.toArray()).toMatchObject([thought])
  })

  it('при добавлении сохраняет существующее и обновляет совпадающие записи', async () => {
    await db.recoveryPlan.put({ ...plan, values: ['Текущее'] })
    await db.lapseReviews.add({ ...review, id: 'current-review' })
    await db.thoughtRecords.add({ ...thought, id: 'current-thought' })
    const backup = await exportBackup([urge])
    backup.privateData = {
      version: 1,
      recoveryPlan: [plan],
      lapseReviews: [review],
      thoughtRecords: [thought],
      urges: [urge],
    }

    await importBackup(backup, 'merge')

    expect((await db.recoveryPlan.get('me'))?.values).toEqual(['Семья'])
    expect(await db.lapseReviews.count()).toBe(2)
    expect(await db.thoughtRecords.count()).toBe(2)
  })

  it('старый файл без личного раздела не удаляет локальные записи', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    const backup = await exportBackup()
    delete backup.privateData

    await importBackup(backup, 'replace')

    expect(await db.recoveryPlan.toArray()).toMatchObject([plan])
    expect(await db.lapseReviews.toArray()).toMatchObject([review])
    expect(await db.thoughtRecords.toArray()).toMatchObject([thought])
  })

  it('полный файл с пустыми личными таблицами очищает их только при явной замене', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    const backup = await exportBackup()
    backup.privateData = { version: 1, recoveryPlan: [], lapseReviews: [], thoughtRecords: [], urges: [] }

    await importBackup(backup, 'replace')

    expect(await db.recoveryPlan.count()).toBe(0)
    expect(await db.lapseReviews.count()).toBe(0)
    expect(await db.thoughtRecords.count()).toBe(0)
  })

  it('отклоняет повреждённые личные записи до изменения хранилища', async () => {
    await db.recoveryPlan.put(plan)
    const backup = await exportBackup()
    const corrupt = {
      ...backup,
      privateData: {
        version: 1 as const,
        recoveryPlan: [plan],
        lapseReviews: [{}],
        thoughtRecords: [],
        urges: [],
      },
    }

    expect(() => validateBackup(corrupt)).toThrow('corrupt-private-data')
    expect(await db.recoveryPlan.get('me')).toMatchObject(plan)
  })

  it('ставит личные записи в очередь синхронизации', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    expect((await db._outbox.toArray()).map((entry) => entry.table).sort()).toEqual(['lapseReviews', 'recoveryPlan', 'thoughtRecords'])
  })

  it('экспортирует и импортирует контакт экстренной поддержки и разбор мыслей с ИИ-полями', async () => {
    const planWithContact: RecoveryPlan = {
      ...plan,
      supportContact: { name: 'Друг', phone: '+7 999 123-45-67' },
    }
    const thoughtWithAi: ThoughtRecord = {
      ...thought,
      id: 'thought-ai',
      distortions: ['catastrophizing', 'allOrNothing'],
      payoff: 'Позволяет отложить сложный звонок',
      aiAssisted: true,
    }
    await db.recoveryPlan.put(planWithContact)
    await db.thoughtRecords.add(thoughtWithAi)

    const backup = await exportBackup()
    await resetPrivateState()
    await importBackup(backup, 'replace')

    expect(await db.recoveryPlan.get('me')).toMatchObject(planWithContact)
    expect(await db.thoughtRecords.get('thought-ai')).toMatchObject(thoughtWithAi)
  })

  it('отклоняет некорректные идентификаторы когнитивных искажений в копии', async () => {
    const backup = await exportBackup()
    const corrupt = {
      ...backup,
      privateData: {
        version: 1 as const,
        recoveryPlan: [plan],
        lapseReviews: [],
        thoughtRecords: [
          {
            ...thought,
            distortions: ['notAValidDistortion'],
          },
        ],
        urges: [],
      },
    }

    expect(() => validateBackup(corrupt)).toThrow('corrupt-private-data')
  })

  it('отклоняет некорректный контакт экстренной поддержки при превышении длины', async () => {
    const backup = await exportBackup()
    const corrupt = {
      ...backup,
      privateData: {
        version: 1 as const,
        recoveryPlan: [
          {
            ...plan,
            supportContact: { name: 'A'.repeat(61), phone: '+7 999' },
          },
        ],
        lapseReviews: [],
        thoughtRecords: [],
        urges: [],
      },
    }

    expect(() => validateBackup(corrupt)).toThrow('corrupt-private-data')
  })
})

it('restores memory atomically and distinguishes legacy from empty backups', async () => {
  const backup = await exportBackup()
  const record = { id: 'mutedAuto', data: ['a'] }
  await db.coachMemory.put(record)
  delete backup.data.coachMemory
  await importBackup(validateBackup(backup), 'replace')
  expect(await db.coachMemory.get(record.id)).toMatchObject(record)
  backup.data.coachMemory = [{ id: 'dismissed', data: {} }]
  await importBackup(backup, 'merge')
  expect(await db.coachMemory.count()).toBe(2)
  await importBackup(backup, 'replace')
  expect(await db.coachMemory.toArray()).toMatchObject(backup.data.coachMemory!)
  backup.data.coachMemory = [{ id: 'notes', data: [{}] }]
  await expect(importBackup(backup)).rejects.toThrow()
  backup.data.coachMemory = [record, record]
  await expect(importBackup(backup)).rejects.toThrow()
  expect(await db.coachMemory.get('dismissed')).toBeDefined()
  backup.data.coachMemory = []
  await importBackup(backup)
  expect(await db.coachMemory.count()).toBe(0)
})

it('merges memory items by id without losing local notes', async () => {
  const backup = await exportBackup()
  const a = { id: 'a', text: 'first', category: 'goal' }
  const b = { ...a, id: 'b' }
  await db.coachMemory.put({ id: 'notes', data: [a, b] })
  const updated = { ...b, text: 'updated' }
  backup.data.coachMemory = [{ id: 'notes', data: [updated] }]
  await importBackup(backup, 'merge')
  expect((await db.coachMemory.get('notes'))?.data).toEqual([a, updated])
})
