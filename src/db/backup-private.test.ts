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
  currency: '₽',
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
    expect(backup.privateData).toEqual({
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

    expect(await db.recoveryPlan.toArray()).toEqual([plan])
    expect(await db.lapseReviews.toArray()).toEqual([review])
    expect(await db.thoughtRecords.toArray()).toEqual([thought])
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

    expect(await db.recoveryPlan.toArray()).toEqual([plan])
    expect(await db.lapseReviews.toArray()).toEqual([review])
    expect(await db.thoughtRecords.toArray()).toEqual([thought])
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
    expect(await db.recoveryPlan.get('me')).toEqual(plan)
  })

  it('не отправляет личные таблицы в очередь синхронизации', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    expect(await db._outbox.toArray()).toEqual([])
  })
})
