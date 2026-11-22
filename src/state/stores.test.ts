import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, SCHEMA_VERSION } from '../db/schema'
import { seedCatalog } from '../db/seed'
import { exportBackup, importBackup, validateBackup } from '../db/backup'
import { addDays, eachDay, today, weekKey } from '../engine/dates'
import type { Task } from '../db/types'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'
import { useDeviceStore } from './device'
import { useTaskStore } from './tasks'
import { skillXp } from './skillViews'

function resetStores() {
  useHabitStore.setState({ loaded: false, habits: [], checkins: [], streaks: {}, proposals: {} })
  useSkillStore.setState({ loaded: false, skills: [], sessions: [], cards: [], stageReady: {}, slowDown: {} })
  useProfileStore.setState({ loaded: false, reflections: [] })
  useTaskStore.setState({ loaded: false, tasks: [] })
}

function testTask(id: string, date: string | null, status: Task['status'] = 'open'): Task {
  return {
    id,
    title: id,
    note: null,
    date,
    time: null,
    durationMin: null,
    priority: 2,
    status,
    completedAt: status === 'done' ? new Date().toISOString() : null,
    goalId: null,
    habitId: null,
    skillId: null,
    practiceKey: null,
    repeat: 'none',
    seriesId: null,
    remind: false,
    sortOrder: 0,
    createdAt: today(),
  }
}

describe('хранилища: сквозной сценарий (задачи 21–22)', () => {
  beforeEach(async () => {
    await db.delete()
    db.open()
    resetStores()
  })

  it('каталог загружается при первом запуске и не дублируется', async () => {
    expect(await seedCatalog()).toBe(150)
    expect(await seedCatalog()).toBe(150)
    expect(await db.catalog.count()).toBe(150)
  })

  it('гостевой старт сохраняется без создания привычки, подписи или напоминаний', async () => {
    await useProfileStore.getState().load()
    await useProfileStore.getState().update({ onboarded: true })
    await useProfileStore.getState().load()

    const profile = useProfileStore.getState().profile
    expect(profile.onboarded).toBe(true)
    expect(profile.identity).toBeNull()
    expect(profile.settings.reminderTime).toBeNull()
    expect(await db.habits.count()).toBe(0)
    expect(await db.skills.count()).toBe(0)
  })

  it('новый старт не сбрасывает существующий профиль, привычки и историю', async () => {
    await useProfileStore.getState().load()
    await useProfileStore.getState().update({
      name: 'Имя для проверки',
      identity: 'Существующая идентичность',
      settings: { reminderTime: '09:30' },
    })
    await useHabitStore.getState().load()
    const id = await useHabitStore.getState().addCustom({
      title: 'Существующая привычка',
      mini: 'Один шаг',
      full: 'Пять шагов',
      days: [1, 2, 3, 4, 5, 6, 7],
      icon: 'sun',
      color: 'blue',
    })
    await useHabitStore.getState().toggleCheckin(id)
    const before = await db.profile.get('me')
    const habits = await db.habits.toArray()
    const checkins = await db.checkins.toArray()

    await useProfileStore.getState().update({ onboarded: true })
    await useProfileStore.getState().load()

    expect(useProfileStore.getState().profile).toEqual({
      ...before,
      onboarded: true,
      updatedAt: expect.any(Number),
    })
    expect(await db.habits.toArray()).toEqual(habits)
    expect(await db.checkins.toArray()).toEqual(checkins)
  })

  it('привычка из каталога + отметка одним действием', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()

    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')
    expect(useHabitStore.getState().habits[0].progression).toHaveLength(4)

    await useHabitStore.getState().toggleCheckin(habitId)
    const date = today()
    const checkin = await db.checkins.where('[habitId+date]').equals([habitId, date]).first()
    expect(checkin?.status).toBe('done')
    expect(useHabitStore.getState().streaks[habitId]?.current).toBe(1)

    await useHabitStore.getState().toggleCheckin(habitId)
    expect(await db.checkins.where('[habitId+date]').equals([habitId, date]).first()).toBeUndefined()
  })

  it('пропущенные дни закрываются: первая заморозка, дальше — miss', async () => {
    await seedCatalog()
    const habitId = await useHabitStore.getState().addFromCatalog('walk-daily')
    const habit = useHabitStore.getState().habits[0]
    await db.habits.put({ ...habit, createdAt: addDays(today(), -3), levelChangedAt: null })

    await useHabitStore.getState().load()
    const freezes = await db.checkins.where('status').equals('freeze').toArray()
    const expectedWeeks = new Set(eachDay(addDays(today(), -3), addDays(today(), -1)).map(weekKey)).size
    expect(freezes).toHaveLength(expectedWeeks)
    expect(freezes[0].habitId).toBe(habitId)
    expect(useHabitStore.getState().streaks[habitId]?.current).toBe(0)
  })

  it('привычка-счётчик: цель за день достигается по +1, серия растёт', async () => {
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addCustom({
      title: 'Вода',
      mini: '1 стакан',
      full: '8 стаканов',
      days: [1, 2, 3, 4, 5, 6, 7],
      icon: 'sun',
      color: 'blue',
      targetCount: 3,
      unit: 'стакан',
    })
    const date = today()
    const bump = () => useHabitStore.getState().bumpCount(habitId)
    const current = async () => (await db.checkins.where('[habitId+date]').equals([habitId, date]).first())

    await bump()
    expect((await current())?.status).toBe('progress')
    expect((await current())?.count).toBe(1)
    expect(useHabitStore.getState().streaks[habitId]?.current).toBe(0)

    await bump()
    await bump()
    expect((await current())?.status).toBe('done')
    expect((await current())?.count).toBe(3)
    expect(useHabitStore.getState().streaks[habitId]?.current).toBe(1)

    // Больше цели не растёт
    await bump()
    expect((await current())?.count).toBe(3)

    // Снятие отметки обнуляет счётчик
    await useHabitStore.getState().clearToday(habitId)
    expect(await current()).toBeUndefined()
    expect(useHabitStore.getState().streaks[habitId]?.current).toBe(0)
  })

  it('навык: план, сессия, карточки и повторения', async () => {
    await seedCatalog()
    await useSkillStore.getState().load()

    const skillId = await useSkillStore.getState().create({
      kind: 'skill',
      title: 'Испанский',
      goal: 'Разговаривать на бытовые темы',
      startLevel: 1,
      minutesPerSession: 30,
      days: [1, 3, 5],
      stageWeeks: 3,
    })
    const skill = useSkillStore.getState().skills[0]
    expect(skill.stages.map((s) => s.key)).toEqual(['intro', 'basics', 'practice', 'confidence', 'mastery'])
    expect(skill.stages[0].minutes).toBe(15)
    expect(skill.stages[1].minutes).toBe(25)
    expect(useSkillStore.getState().stageReady[skillId]).toBe(false)

    await useSkillStore.getState().addSession(skillId, { rating: 8, focus: 'Произношение' })
    expect(skillXp(useSkillStore.getState().sessions, skillId)).toBe(15)
    expect(useSkillStore.getState().sessions[0].rating).toBe(8)

    await useSkillStore.getState().addCard(skillId, 'hola', 'привет')
    expect(useSkillStore.getState().dueCards(skillId)).toHaveLength(1)

    const card = useSkillStore.getState().dueCards(skillId)[0]
    await useSkillStore.getState().reviewCard(card.id, true)
    const reviewed = await db.cards.get(card.id)
    // Новая карточка после первого «Помню» — через 1 день (аудит 2, F6).
    expect(reviewed?.intervalDays).toBe(1)
    expect(reviewed?.dueDate).toBe(addDays(today(), 1))

    await useSkillStore.getState().removeCard(card.id)
    expect(await db.cards.get(card.id)).toBeUndefined()
    expect(useSkillStore.getState().cards).toHaveLength(0)
  })

  it('профиль: рефлексия, достижения', async () => {
    await seedCatalog()
    await useProfileStore.getState().load()
    expect(useProfileStore.getState().profile.id).toBe('me')

    await useProfileStore.getState().recordReflection(4, 'День хороший', { energy: 2, stress: 5 })
    const reflections = useProfileStore.getState().reflections
    expect(reflections).toHaveLength(1)
    expect(reflections[0].mood).toBe(4)
    expect(reflections[0]).toMatchObject({ energy: 2, stress: 5 })
    await useProfileStore.getState().recordReflection(3, 'Обновлённая заметка')
    expect(useProfileStore.getState().reflections[0]).toMatchObject({
      mood: 3, note: 'Обновлённая заметка', energy: 2, stress: 5,
    })
    expect(useProfileStore.getState().profile.achievements['first-reflection']).toBe(today())
  })

  it('бэкап: экспорт и импорт возвращают данные, чужие файлы отклоняются', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()
    await useHabitStore.getState().addFromCatalog('read-daily')

    const backup = await exportBackup()
    expect(backup.app).toBe('stride')
    expect(backup.schemaVersion).toBe(SCHEMA_VERSION)
    expect(backup.data.catalog).toHaveLength(150)
    expect(backup.data.habits).toHaveLength(1)
    backup.data.reflections = [{ date: today(), mood: 4, note: 'ok', energy: 3, stress: 2 }]
    expect(validateBackup(backup).data.reflections).toMatchObject([
      { mood: 4, energy: 3, stress: 2 },
    ])
    expect(() =>
      validateBackup({
        ...backup,
        data: { ...backup.data, reflections: [{ date: today(), mood: 4, note: null, energy: 6, stress: 2 }] },
      }),
    ).toThrow()

    await db.habits.clear()
    await db.catalog.clear()
    await importBackup(backup)
    expect(await db.catalog.count()).toBe(150)
    expect(await db.habits.count()).toBe(1)

    await expect(importBackup({ app: 'other' })).rejects.toThrow()

    // Аудит A08: битая запись отклоняет весь файл, старые данные остаются.
    const broken = { ...backup, data: { ...backup.data, habits: [{}] } }
    await expect(importBackup(broken)).rejects.toThrow('habits')
    expect(await db.habits.count()).toBe(1)
    await expect(importBackup({ app: 'stride', schemaVersion: 99, data: {} })).rejects.toThrow()
  })

  it('аудит A01: навык, созданный сегодня, не просит сбавить темп', async () => {
    await seedCatalog()
    await useSkillStore.getState().load()
    const id = await useSkillStore.getState().create({
      kind: 'skill', title: 'Гитара', goal: 'Сыграть три песни', startLevel: 1, minutesPerSession: 30, days: [1, 3, 5],
    })
    await useSkillStore.getState().load()
    expect(useSkillStore.getState().slowDown[id]).toBe(false)

    // Этап шёл три недели без сессий → предложение; «Позже» запоминается в базе.
    const skill = useSkillStore.getState().skills[0]
    await db.skills.put({ ...skill, stageStartedAt: addDays(today(), -28), createdAt: addDays(today(), -28) })
    await useSkillStore.getState().load()
    expect(useSkillStore.getState().slowDown[id]).toBe(true)
    await useSkillStore.getState().dismissSlowDown(id)
    await useSkillStore.getState().load()
    expect(useSkillStore.getState().slowDown[id]).toBe(false)
  })

  it('аудит A02/A03: снятие отметки без сюрприза; вторая ручная заморозка недели не ставится', async () => {
    await seedCatalog()
    await useProfileStore.getState().load()
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')

    await useHabitStore.getState().toggleCheckin(habitId)
    // Сюрприз «выпадет» на любом броске — проверяем, что на снятии броска нет.
    const original = Math.random
    Math.random = () => 0
    try {
      useDeviceStore.getState().setLastSurpriseAt(null)
      useDeviceStore.getState().setLastRollWon(false)
      await useHabitStore.getState().toggleCheckin(habitId)
      expect(useDeviceStore.getState().lastSurpriseAt).toBe(null)
    } finally {
      Math.random = original
    }

    await useHabitStore.getState().mark(habitId, 'freeze')
    expect(useHabitStore.getState().streaks[habitId].freezeAvailable).toBe(false)
  })

  it('id отметки — «привычка:дата»; «сделал вчера» заменяет заморозку и возвращает её', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')
    const habit = useHabitStore.getState().habits[0]
    await db.habits.put({ ...habit, createdAt: addDays(today(), -1) })
    await useHabitStore.getState().load()
    const yesterday = addDays(today(), -1)
    const frozen = await db.checkins.where('[habitId+date]').equals([habitId, yesterday]).first()
    expect(frozen?.status).toBe('freeze')
    expect(frozen?.id).toBe(`${habitId}:${yesterday}`)

    await useHabitStore.getState().markYesterday(habitId)
    const fixed = await db.checkins.where('[habitId+date]').equals([habitId, yesterday]).first()
    expect(fixed?.status).toBe('done')
    expect(useHabitStore.getState().streaks[habitId].current).toBe(1)
    expect(useHabitStore.getState().streaks[habitId].freezeAvailable).toBe(true)
  })

  it('миграция v1 → v2: русские названия этапов становятся ключами', async () => {
    const { migrateStages } = await import('../db/migrations')
    expect(migrateStages([{ name: 'Практика', weeks: 3, minutes: 30, targetSessions: 9 }, { name: '???', weeks: 3, minutes: 40, targetSessions: 9 }])).toEqual([
      { key: 'practice', weeks: 3, minutes: 30, targetSessions: 9 },
      { key: 'mastery', weeks: 3, minutes: 40, targetSessions: 9 },
    ])
    const backup = await exportBackup()
    const legacy = {
      ...backup,
      schemaVersion: 1,
      data: { ...backup.data, skills: [{ id: 's1', kind: 'skill', title: 'Гитара', goal: '', startLevel: 1, minutesPerSession: 30, days: [1], stageWeeks: 3, stages: [{ name: 'Знакомство', weeks: 3, minutes: 15, targetSessions: 3 }], currentStage: 0, stageStartedAt: null, xp: 0, createdAt: '2026-11-01' }] },
    }
    await importBackup(legacy)
    expect((await db.skills.get('s1'))?.stages[0].key).toBe('intro')
  })

  it('аудит 2 F1: правка навыка пересчитывает текущий и будущие этапы, пройденные — нет', async () => {
    await seedCatalog()
    await useSkillStore.getState().load()
    const id = await useSkillStore.getState().create({ kind: 'skill', title: 'Гитара', goal: 'g', startLevel: 1, minutesPerSession: 40, days: [1, 3, 5] })
    await useSkillStore.getState().advanceStage(id)
    const before = useSkillStore.getState().skills[0].stages
    await useSkillStore.getState().update(id, { title: 'Гитара 2', days: [1, 2, 3, 4, 5], minutesPerSession: 20 })
    const after = useSkillStore.getState().skills[0]
    expect(after.title).toBe('Гитара 2')
    expect(after.stages[0]).toEqual(before[0])
    expect(after.stages[1].targetSessions).toBe(15)
    expect(after.stages[1].minutes).toBe(15)
    expect((await db.skills.get(id))?.days).toEqual([1, 2, 3, 4, 5])
  })

  it('аудит 2 S3: опыт навыка — из сессий; повышение уровня — у привычки', async () => {
    await seedCatalog()
    await useSkillStore.getState().load()
    const id = await useSkillStore.getState().create({ kind: 'skill', title: 'Язык', goal: 'g', startLevel: 1, minutesPerSession: 30, days: [1] })
    await useSkillStore.getState().addSession(id, { minutes: 10, rating: 7 })
    await useSkillStore.getState().addSession(id, { minutes: 25, rating: 8 })
    expect(skillXp(useSkillStore.getState().sessions, id)).toBe(35)
  })

  it('аудит 2 S2: импорт «добавить» ничего не удаляет и заменяет отметку того же дня', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')
    await db.checkins.put({ id: 'old', habitId, date: '2026-11-10', status: 'miss' })
    const backup = await exportBackup()
    const file = {
      ...backup,
      data: { ...backup.data, habits: [], checkins: [{ id: `${habitId}:2026-11-10`, habitId, date: '2026-11-10', status: 'done' }] },
    }
    await importBackup(file, 'merge')
    expect(await db.habits.count()).toBe(1)
    const day = await db.checkins.where('[habitId+date]').equals([habitId, '2026-11-10']).toArray()
    expect(day.map((c) => c.status)).toEqual(['done'])
  })

  it('аудит 2 S5: архивная привычка не копит заморозки, и после возврата их нет за дни архива', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')
    const habit = useHabitStore.getState().habits[0]
    await db.habits.put({ ...habit, createdAt: addDays(today(), -30), archived: true })
    await useHabitStore.getState().load()
    expect(await db.checkins.where('habitId').equals(habitId).count()).toBe(0)
    await useHabitStore.getState().restore(habitId)
    expect(await db.checkins.where('habitId').equals(habitId).count()).toBe(0)
  })

  it('аудит A04: после повышения уровня предложение не повторяется', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addFromCatalog('read-daily')
    const habit = useHabitStore.getState().habits[0]
    await db.habits.put({ ...habit, createdAt: addDays(today(), -10) })
    for (let i = 1; i <= 8; i++) {
      await db.checkins.put({ id: crypto.randomUUID(), habitId, date: addDays(today(), -i), status: 'done' })
    }
    await useHabitStore.getState().load()
    expect(useHabitStore.getState().proposals[habitId]).toBe('up')

    await useHabitStore.getState().acceptProposal(habitId)
    await useHabitStore.getState().toggleCheckin(habitId)
    await useHabitStore.getState().load()
    expect(useHabitStore.getState().proposals[habitId]).toBeUndefined()
  })

  it('отметки через mark и clearToday корректно пересчитывают стрик и предложения', async () => {
    await seedCatalog()
    await useHabitStore.getState().load()

    const habitId = await useHabitStore.getState().addCustom({
      title: 'Медитация',
      mini: '1 минута',
      full: '10 минут',
      days: [1, 2, 3, 4, 5, 6, 7],
      icon: 'sparkles',
      color: 'blue',
    })
    expect(useHabitStore.getState().streaks[habitId]).toBeDefined()
    expect(useHabitStore.getState().streaks[habitId].current).toBe(0)

    // Отметка mini через шторку действий
    await useHabitStore.getState().mark(habitId, 'mini')
    expect(useHabitStore.getState().streaks[habitId].current).toBe(1)
    const checkin = await db.checkins.where('[habitId+date]').equals([habitId, today()]).first()
    expect(checkin?.status).toBe('mini')

    // Сброс через clearToday
    await useHabitStore.getState().clearToday(habitId)
    expect(useHabitStore.getState().streaks[habitId].current).toBe(0)
    expect(await db.checkins.where('[habitId+date]').equals([habitId, today()]).first()).toBeUndefined()
  })

  it('массовый перенос задач проходит целиком и Undo восстанавливает даты', async () => {
    const oldDate = addDays(today(), -3)
    const recentDate = addDays(today(), -1)
    const oldTask = testTask('old-open', oldDate)
    const recentTask = testTask('recent-open', recentDate)
    const doneTask = testTask('already-done', oldDate, 'done')
    const somedayTask = testTask('undated', null)
    await db.tasks.bulkPut([oldTask, recentTask, doneTask, somedayTask])
    await useTaskStore.getState().load()

    const snapshots = await useTaskStore.getState().rescheduleMany(
      ['old-open', 'recent-open', 'already-done', 'undated', 'missing'],
      today(),
    )

    expect(snapshots.map((task) => task.id).sort()).toEqual(['old-open', 'recent-open'])
    expect((await db.tasks.get('old-open'))?.date).toBe(today())
    expect((await db.tasks.get('recent-open'))?.date).toBe(today())
    expect((await db.tasks.get('old-open'))?.postponedCount).toBe(1)
    expect((await db.tasks.get('already-done'))?.date).toBe(oldDate)
    expect((await db.tasks.get('undated'))?.date).toBeNull()

    await useTaskStore.getState().restoreSnapshots(snapshots)
    expect((await db.tasks.get('old-open'))?.date).toBe(oldDate)
    expect((await db.tasks.get('recent-open'))?.date).toBe(recentDate)
    expect((await db.tasks.get('old-open'))?.postponedCount).toBeUndefined()
    expect(useTaskStore.getState().tasks.find((task) => task.id === 'recent-open')?.date).toBe(recentDate)
  })

  it('задачи со временем напоминают по умолчанию и сохраняют явный отказ', async () => {
    await useTaskStore.getState().load()
    const id = await useTaskStore.getState().add({ title: 'Задача с напоминанием', date: today(), time: '18:30' })
    expect(useTaskStore.getState().tasks.find((task) => task.id === id)).toMatchObject({
      time: '18:30',
      remind: true,
      remindConfigured: true,
    })

    await useTaskStore.getState().update(id, { remind: false })
    expect(useTaskStore.getState().tasks.find((task) => task.id === id)).toMatchObject({
      remind: false,
      remindConfigured: true,
    })
  })
})