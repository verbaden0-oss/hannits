import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportBackup, BackupError } from '../db/backup'
import { db } from '../db/schema'
import { importData, createBackup } from './backup'
import { urgeLog } from './urges'
import { useRecoveryStore } from './recovery'
import type { LapseReview, RecoveryPlan, ThoughtRecord, UrgeEntry } from '../db/types'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  failWrites = false
  readonly [Symbol.toStringTag] = 'Storage'
  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error('quota')
    this.values.set(key, value)
  }
  removeItem(key: string) { this.values.delete(key) }
  key(index: number) { return [...this.values.keys()][index] ?? null }
}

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
  id: 'review-from-file',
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
  id: 'thought-from-file',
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
const practiceEvent = {
  id: 'practice-halt-1',
  practiceKey: 'halt' as const,
  date: '2026-11-25',
  completedAt: '2026-11-25T10:00:00.000Z',
}

const motivationSession = {
  id: 'motivation-1',
  date: '2026-11-24',
  createdAt: '2026-11-24T10:00:00.000Z',
  focus: 'Не играть вечером',
  whatItGives: 'Короткое отвлечение',
  whatItCosts: 'Сон и спокойствие',
  importance: 8,
  importanceReason: 'Хочу вернуть контроль',
  confidence: 5,
  confidenceSupport: 'Поможет позвонить другу',
  value: 'Семья',
  nextStep: 'halt' as const,
  nextStepText: '',
  followUp: null,
}

const urge: UrgeEntry = {
  date: '2026-11-12',
  urge: 'Открыть приложение',
  intensity: 7,
  emotion: 'Скука',
  at: '2026-11-12T10:30:00.000Z',
  hour: 12,
}

let storage: MemoryStorage

function jsonFile(value: unknown) {
  return new File([JSON.stringify(value)], 'stride-backup.json', { type: 'application/json' })
}

function privateData(urges: UrgeEntry[] = [urge]) {
  return { version: 1 as const, recoveryPlan: [plan], lapseReviews: [review], thoughtRecords: [thought], urges }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  storage = new MemoryStorage()
  vi.stubGlobal('localStorage', storage)
  useRecoveryStore.setState({ loaded: false, plan: plan, reviews: [], thoughts: [], urges: [] })
})
afterEach(() => vi.unstubAllGlobals())

describe('полный экспорт и импорт локальных записей', () => {
  it('собирает план и дневники из базы вместе с журналом тяги', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    storage.setItem('stride:urges', JSON.stringify([urge]))

    const backup = await createBackup()

    expect(backup.privateData).toEqual(privateData())
  })

  it('заменяет локальную копию, перечитывает экран и не синхронизирует личные таблицы', async () => {
    const backup = await exportBackup()
    backup.privateData = privateData()
    await db.recoveryPlan.put({ ...plan, values: ['Старая ценность'] })
    await db.lapseReviews.add({ ...review, id: 'old-review' })
    await db.thoughtRecords.add({ ...thought, id: 'old-thought' })
    storage.setItem('stride:urges', JSON.stringify([{ ...urge, urge: 'Старая запись' }]))

    await importData(jsonFile(backup), 'replace')

    expect(await db.recoveryPlan.toArray()).toEqual([plan])
    expect(await db.lapseReviews.toArray()).toEqual([review])
    expect(await db.thoughtRecords.toArray()).toEqual([thought])
    expect(urgeLog()).toEqual([urge])
    expect(useRecoveryStore.getState().plan).toEqual({
      ...plan,
      practiceHistory: [],
      motivationSessions: [],
      copingCards: [],
    })
    expect(useRecoveryStore.getState().reviews).toEqual([review])
    expect(useRecoveryStore.getState().thoughts).toEqual([thought])
    const synchronizedTables = (await db._outbox.toArray()).map((entry) => entry.table)
    expect(synchronizedTables).not.toContain('recoveryPlan')
    expect(synchronizedTables).not.toContain('lapseReviews')
    expect(synchronizedTables).not.toContain('thoughtRecords')
  })

  it('объединяет записи без потери текущих и не дублирует одинаковую тягу', async () => {
    await db.lapseReviews.add({ ...review, id: 'existing-review' })
    const existingUrge = { ...urge, urge: 'Текущая запись', at: '2026-11-13T10:30:00.000Z' }
    storage.setItem('stride:urges', JSON.stringify([existingUrge]))
    const backup = await exportBackup()
    backup.privateData = privateData([urge, urge])

    await importData(jsonFile(backup), 'merge')

    expect(await db.lapseReviews.count()).toBe(2)
    expect(await db.thoughtRecords.count()).toBe(1)
    expect(await db.recoveryPlan.get('me')).toEqual(plan)
    expect(urgeLog()).toHaveLength(2)
    expect(new Set(urgeLog().map((entry) => entry.urge))).toEqual(new Set([urge.urge, existingUrge.urge]))
  })

  it('сохраняет локальные данные при замене копией старого формата', async () => {
    await db.recoveryPlan.put(plan)
    await db.lapseReviews.add(review)
    await db.thoughtRecords.add(thought)
    storage.setItem('stride:urges', JSON.stringify([urge]))
    const legacy = await exportBackup()
    delete legacy.privateData

    await importData(jsonFile(legacy), 'replace')

    expect(await db.recoveryPlan.toArray()).toEqual([plan])
    expect(await db.lapseReviews.toArray()).toEqual([review])
    expect(await db.thoughtRecords.toArray()).toEqual([thought])
    expect(urgeLog()).toEqual([urge])
  })

  it('отклоняет повреждённую копию и сохраняет все текущие локальные записи', async () => {
    await db.recoveryPlan.put(plan)
    storage.setItem('stride:urges', JSON.stringify([urge]))
    const backup = await exportBackup()
    const corrupt = { ...backup, privateData: { ...privateData(), thoughtRecords: [{}] } }

    await expect(importData(jsonFile(corrupt), 'replace')).rejects.toBeInstanceOf(BackupError)
    expect(await db.recoveryPlan.toArray()).toEqual([plan])
    expect(urgeLog()).toEqual([urge])
  })

  it('сохраняет завершённые практики в личной копии, не добавляя их в синхронизацию', async () => {
    const planWithPractice = { ...plan, practiceHistory: [practiceEvent] }
    await db.recoveryPlan.put(planWithPractice)

    const backup = await createBackup()
    expect(backup.privateData?.recoveryPlan).toEqual([planWithPractice])

    await importData(jsonFile(backup), 'replace')

    expect(await db.recoveryPlan.get('me')).toEqual(planWithPractice)
    expect((await db._outbox.toArray()).map((entry) => entry.table)).not.toContain('recoveryPlan')
  })

  it('сохраняет мотивационные записи локально, переносит в личной копии и проверяет границы', async () => {
    const saved = await useRecoveryStore.getState().saveMotivationSession(motivationSession)
    expect(saved).toMatchObject({
      focus: motivationSession.focus,
      importance: 8,
      confidence: 5,
      followUp: null,
    })
    await useRecoveryStore.getState().recordMotivationFollowUp(saved.id, 'partial')
    const skippedRatings = await useRecoveryStore.getState().saveMotivationSession({
      ...motivationSession,
      importance: null,
      confidence: null,
    })

    const backup = await createBackup()
    expect(backup.privateData?.recoveryPlan[0].motivationSessions?.[0]).toMatchObject({
      id: saved.id,
      followUp: 'partial',
    })
    expect(backup.privateData?.recoveryPlan[0].motivationSessions?.find((item) => item.id === skippedRatings.id))
      .toMatchObject({ importance: null, confidence: null })
    expect((await db._outbox.toArray()).map((entry) => entry.table)).not.toContain('recoveryPlan')

    await importData(jsonFile(backup), 'replace')
    expect((await db.recoveryPlan.get('me'))?.motivationSessions).toEqual(
      backup.privateData?.recoveryPlan[0].motivationSessions,
    )

    const corrupt = await exportBackup()
    corrupt.privateData = {
      ...privateData(),
      recoveryPlan: [{
        ...plan,
        motivationSessions: [{ ...motivationSession, confidence: 11 }],
      }],
    }
    await expect(importData(jsonFile(corrupt), 'replace')).rejects.toMatchObject({
      code: 'corrupt-private-data',
    })
  })

  it('не принимает некорректную историю практик из файла копии', async () => {
    const backup = await exportBackup()
    backup.privateData = {
      ...privateData(),
      recoveryPlan: [{ ...plan, practiceHistory: [{ ...practiceEvent, date: 'not-a-date' }] }],
    }

    await expect(importData(jsonFile(backup), 'replace')).rejects.toMatchObject({ code: 'corrupt-private-data' })
  })

  it('записывает завершённую практику только в локальный план', async () => {
    await useRecoveryStore.getState().completePractice('halt')

    const saved = await db.recoveryPlan.get('me')
    expect(saved?.practiceHistory).toHaveLength(1)
    expect(saved?.practiceHistory?.[0]).toMatchObject({ practiceKey: 'halt' })
    expect(useRecoveryStore.getState().plan.practiceHistory).toEqual(saved?.practiceHistory)
    expect((await db._outbox.toArray()).map((entry) => entry.table)).not.toContain('recoveryPlan')
  })

  it('не очищает базы, если браузер запрещает записать локальный журнал', async () => {
    await db.recoveryPlan.put(plan)
    const backup = await exportBackup()
    backup.privateData = privateData()
    storage.failWrites = true

    await expect(importData(jsonFile(backup), 'replace')).rejects.toMatchObject({ code: 'local-storage' })
    expect(await db.recoveryPlan.toArray()).toEqual([plan])
  })

  it('откатывает журнал тяги, если транзакция базы не прошла', async () => {
    await db.recoveryPlan.put({ ...plan, values: ['Текущие записи'] })
    const oldUrge = { ...urge, urge: 'Текущая запись' }
    storage.setItem('stride:urges', JSON.stringify([oldUrge]))
    const backup = await exportBackup()
    backup.privateData = privateData([urge])
    vi.spyOn(db.lapseReviews, 'bulkAdd').mockRejectedValueOnce(new Error('write failed'))

    await expect(importData(jsonFile(backup), 'replace')).rejects.toThrow('write failed')

    expect(await db.recoveryPlan.get('me')).toEqual({ ...plan, values: ['Текущие записи'] })
    expect(urgeLog()).toEqual([oldUrge])
  })

  it('сохраняет coping-карты в личной копии и поддерживает создание/удаление в сторе', async () => {
    const cardId = await useRecoveryStore.getState().addCopingCard({
      title: 'Вечерняя пауза',
      trigger: 'Усталость в 21:00',
      thought: 'Импульс длится 10 минут',
      action: 'Выйти пройтись на 5 минут',
      color: 'blue',
      icon: 'shield-check',
      source: 'user',
    })
    const backup = await createBackup()
    expect(backup.privateData?.recoveryPlan[0].copingCards).toHaveLength(1)
    expect(backup.privateData?.recoveryPlan[0].copingCards?.[0].id).toBe(cardId)

    await useRecoveryStore.getState().removeCopingCard(cardId)
    expect(useRecoveryStore.getState().plan.copingCards).toEqual([])

    await importData(jsonFile(backup), 'replace')
    expect(useRecoveryStore.getState().plan.copingCards).toHaveLength(1)
    expect(useRecoveryStore.getState().plan.copingCards?.[0].title).toBe('Вечерняя пауза')
  })

  it('принимает в бэкапе новые практики Опоры (casinoDeconstructor и cognitiveDistortions) и задачи с ними', async () => {
    await useRecoveryStore.getState().completePractice('casinoDeconstructor')
    await useRecoveryStore.getState().completePractice('cognitiveDistortions')
    await db.tasks.add({
      id: 't-casino',
      title: 'Анти-казино · Рентген',
      note: null,
      date: '2026-11-24',
      time: null,
      durationMin: 10,
      priority: 2,
      status: 'open',
      goalId: null,
      habitId: null,
      skillId: null,
      practiceKey: 'casinoDeconstructor',
      repeat: 'none',
      seriesId: null,
      remind: false,
      sortOrder: 0,
      createdAt: '2026-11-24',
      completedAt: null,
    })

    const backup = await createBackup()
    await importData(jsonFile(backup), 'replace')

    const restoredPlan = await db.recoveryPlan.get('me')
    expect(restoredPlan?.practiceHistory?.map((e) => e.practiceKey)).toEqual([
      'casinoDeconstructor',
      'cognitiveDistortions',
    ])
    const restoredTask = await db.tasks.get('t-casino')
    expect(restoredTask?.practiceKey).toBe('casinoDeconstructor')
  })
})
