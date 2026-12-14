import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StrideDB } from '../schema'
import { setChangeClock } from '../changeTracking'
import type { Goal, Habit, Task } from '../types'
import { dataOwner, hasLocalData, hasUnsyncedData, setDataOwner, syncOnce, wipeLocal, wipePrivate } from './run'
import { shouldApplyRemote } from './merge'
import type { RemotePut, RemoteRecord, Session, SyncApi } from './api'

/** Фейковый сервер с правилами настоящего: только свои записи, обновление — если не старее, курсор `updated`. */
function fakeServer() {
  const rows = new Map<string, RemoteRecord & { user: string }>()
  let tick = 0
  const stamp = () => `2026-11-17 10:00:${String(Math.floor(tick / 1000)).padStart(2, '0')}.${String(tick++ % 1000).padStart(3, '0')}Z`
  const api: SyncApi = {
    login: async () => {
      throw new Error('not used')
    },
    register: async () => {
      throw new Error('not used')
    },
    refresh: async (s) => s,
    deleteAccount: async () => undefined,
    async pullCeiling(session) {
      const stamps = [...rows.values()].filter((r) => r.user === session.userId).map((r) => r.updated).sort()
      return stamps.at(-1) ?? null
    },
    async pull(session, since, afterId, perPage, _signal, ceiling) {
      return [...rows.values()]
        .filter((r) => r.user === session.userId)
        .filter((r) => !since || r.updated > since || (r.updated === since && (!afterId || r.id > afterId)))
        .filter((r) => !ceiling || r.updated <= ceiling)
        .sort((a, b) => a.updated.localeCompare(b.updated) || (a.id < b.id ? -1 : 1))
        .slice(0, perPage)
        .map(({ user: _user, ...r }) => r)
    },
    async putMany(session, recs) {
      const out: boolean[] = []
      for (const r of recs) out.push(await api.put(session, r))
      return out
    },
    async put(session, rec: RemotePut) {
      const existing = rows.get(rec.id)
      if (existing && existing.clientUpdatedAt > rec.clientUpdatedAt) return false
      rows.set(rec.id, { ...rec, user: session.userId, updated: stamp() })
      return true
    },
  }
  return { api, rows }
}

const session: Session = { token: 't', userId: 'u1', email: 'a@b.c' }

const habit = (id: string, title: string): Habit => ({
  id, catalogId: null, title, mini: 'm', full: 'f', anchor: null, days: [1, 2, 3, 4, 5, 6, 7], time: null, color: 'blue', icon: 'sun',
  level: 0, progression: ['m', 'f'], identity: null, place: null, fallback: null, allowance: null, contractSigned: null,
  createdAt: '2026-11-10', levelChangedAt: null, archived: false,
})

const goal = (id: string, title: string): Goal => ({
  id, title, why: null, targetDate: null, status: 'active', milestones: [],
  habitId: null, skillId: null, createdAt: '2026-11-10',
})

const task = (id: string, goalId: string): Task => ({
  id, title: 'Сделать первый шаг', note: null, date: '2026-11-17', time: null,
  durationMin: null, priority: 2, status: 'open', completedAt: null, goalId,
  habitId: null, skillId: null, practiceKey: null, repeat: 'none', seriesId: null,
  remind: false, sortOrder: 0, createdAt: '2026-11-10',
})

let a: StrideDB
let b: StrideDB
let clock = 1000

beforeEach(async () => {
  a = new StrideDB(`sync-a-${Math.random()}`)
  b = new StrideDB(`sync-b-${Math.random()}`)
  await Promise.all([a.open(), b.open()])
  clock = 1000
  setChangeClock(() => clock)
})

afterEach(async () => {
  setChangeClock(() => Date.now())
  await Promise.all([a.delete(), b.delete()])
})

describe('синхронизация: два устройства', () => {
  it('синхронизирует оценки энергии и стресса вместе с рефлексией', async () => {
    const { api } = fakeServer()
    const reflection = {
      date: '2026-11-17',
      mood: 4,
      note: 'Спокойный день',
      energy: 3,
      stress: 2,
    }
    await a.reflections.put(reflection)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    expect(await b.reflections.get(reflection.date)).toMatchObject(reflection)
  })

  it('сохраняет выполненный статус и время завершения задачи на обоих устройствах', async () => {
    const { api } = fakeServer()
    const linkedGoal = goal('g1', 'Подготовить проект')
    const linkedTask = task('t1', linkedGoal.id)
    await a.goals.put(linkedGoal)
    await a.tasks.put(linkedTask)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    for (const db of [a, b]) {
      expect(await db.tasks.get(linkedTask.id)).toMatchObject({
        ...linkedTask, status: 'open', completedAt: null,
      })
    }

    clock = 2000
    const completedAt = '2026-11-17T10:30:45.123Z'
    await b.tasks.update(linkedTask.id, { status: 'done', completedAt })
    expect(await a.tasks.get(linkedTask.id)).toMatchObject({ status: 'open', completedAt: null })
    expect(await b.tasks.get(linkedTask.id)).toMatchObject({ status: 'done', completedAt })
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)

    const expectCompletedTask = async () => {
      for (const db of [a, b]) {
        expect(await db.tasks.get(linkedTask.id)).toMatchObject({
          ...linkedTask, status: 'done', completedAt,
        })
        expect(await db.tasks.count()).toBe(1)
      }
    }
    await expectCompletedTask()

    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await expectCompletedTask()
  })

  it('сохраняет повторное открытие задачи после завершения на другом устройстве', async () => {
    const { api, rows } = fakeServer()
    const initialTask = task('reopened-task', 'g1')
    await a.tasks.put(initialTask)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    clock = 2000
    const completedAt = '2026-11-20T10:00:02.000Z'
    await a.tasks.put({ ...initialTask, status: 'done', completedAt })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    expect(await b.tasks.get(initialTask.id)).toMatchObject({ status: 'done', completedAt })

    clock = 3000
    const reopened = { ...(await b.tasks.get(initialTask.id))!, status: 'open' as const, completedAt: null }
    await b.tasks.put(reopened)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    for (const device of [a, b]) {
      expect(await device.tasks.get(initialTask.id)).toMatchObject({
        ...initialTask,
        status: 'open',
        completedAt: null,
      })
      expect(await device.tasks.count()).toBe(1)
      expect(await device._outbox.get('tasks|reopened-task')).toBeUndefined()
    }
    const serverTask = [...rows.values()].find((row) => row.tbl === 'tasks' && row.rid === initialTask.id)
    expect(serverTask?.data).toMatchObject({ status: 'open', completedAt: null })
  })

  it('сохраняет самый поздний офлайн-выбор статуса при обоих порядках обмена', async () => {
    const { api, rows } = fakeServer()
    const initialTask = task('offline-conflict', 'g1')
    await a.tasks.put(initialTask)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    clock = 1500
    const initialCompletion = '2026-11-20T10:00:01.500Z'
    await a.tasks.put({ ...initialTask, status: 'done', completedAt: initialCompletion })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    // Оба устройства остаются офлайн на время серии действий; каждая запись
    // проходит через ту же очередь изменений, что и обычная локальная правка.
    clock = 2000
    await a.tasks.put({ ...initialTask, status: 'open', completedAt: null })
    clock = 3000
    await b.tasks.put({ ...initialTask, status: 'open', completedAt: null })
    clock = 4000
    await a.tasks.put({ ...initialTask, status: 'done', completedAt: '2026-11-20T10:00:04.000Z' })
    clock = 4500
    await b.tasks.put({ ...initialTask, status: 'done', completedAt: '2026-11-20T10:00:04.500Z' })

    // B повторно открывает задачу позже A: этот порядок должен победить,
    // даже если более старая версия A первой попадёт на сервер.
    clock = 4800
    await b.tasks.put({ ...initialTask, status: 'open', completedAt: null })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)

    const expectOpen = async () => {
      for (const device of [a, b]) {
        expect(await device.tasks.get(initialTask.id)).toMatchObject({ status: 'open', completedAt: null })
        expect(await device.tasks.count()).toBe(1)
        expect(await device._outbox.get('tasks|offline-conflict')).toBeUndefined()
      }
      const serverTask = [...rows.values()].find((row) => row.tbl === 'tasks' && row.rid === initialTask.id)
      expect(serverTask?.data).toMatchObject({ status: 'open', completedAt: null })
    }
    await expectOpen()
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await expectOpen()

    // Проверяем и обратный приоритет: новое завершение не теряется,
    // если устройство с этой записью синхронизируется первым.
    const nextTask = task('offline-conflict-done', 'g1')
    await a.tasks.put(nextTask)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    clock = 6000
    await a.tasks.put({ ...nextTask, status: 'done', completedAt: '2026-11-20T10:00:06.000Z' })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    clock = 7000
    await a.tasks.put({ ...nextTask, status: 'open', completedAt: null })
    clock = 8000
    await b.tasks.put({ ...nextTask, status: 'open', completedAt: null })
    clock = 9000
    await a.tasks.put({ ...nextTask, status: 'done', completedAt: '2026-11-20T10:00:09.000Z' })
    clock = 9500
    await b.tasks.put({ ...nextTask, status: 'done', completedAt: '2026-11-20T10:00:09.500Z' })
    clock = 9800
    await b.tasks.put({ ...nextTask, status: 'open', completedAt: null })
    clock = 10000
    const latestCompletion = '2026-11-20T10:00:10.000Z'
    await b.tasks.put({ ...nextTask, status: 'done', completedAt: latestCompletion })
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    for (const device of [a, b]) {
      expect(await device.tasks.get(nextTask.id)).toMatchObject({ status: 'done', completedAt: latestCompletion })
      expect(await device.tasks.where('id').equals(nextTask.id).count()).toBe(1)
      expect(await device._outbox.get('tasks|offline-conflict-done')).toBeUndefined()
    }
    const completedServerTask = [...rows.values()].find((row) => row.tbl === 'tasks' && row.rid === nextTask.id)
    expect(completedServerTask?.data).toMatchObject({ status: 'done', completedAt: latestCompletion })
  })

  it('переносит задачу к другой цели на обоих устройствах без старой связи', async () => {
    const { api } = fakeServer()
    const originalGoal = goal('g1', 'Подготовить проект')
    const destinationGoal = goal('g2', 'Запустить проект')
    const linkedTask = task('t1', originalGoal.id)
    await a.goals.bulkPut([originalGoal, destinationGoal])
    await a.tasks.put(linkedTask)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    for (const db of [a, b]) {
      expect(await db.tasks.get(linkedTask.id)).toMatchObject(linkedTask)
      expect(await db.goals.get(destinationGoal.id)).toMatchObject(destinationGoal)
    }

    clock = 2000
    await b.tasks.update(linkedTask.id, { goalId: destinationGoal.id })
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)

    const expectMovedTask = async () => {
      for (const db of [a, b]) {
        expect(await db.tasks.get(linkedTask.id)).toMatchObject({ ...linkedTask, goalId: destinationGoal.id })
        expect(await db.tasks.where('goalId').equals(originalGoal.id).toArray()).toEqual([])
        expect(await db.tasks.where('goalId').equals(destinationGoal.id).primaryKeys()).toEqual([linkedTask.id])
        expect(await db.tasks.count()).toBe(1)
        expect(await db.goals.get(originalGoal.id)).toMatchObject(originalGoal)
        expect(await db.goals.get(destinationGoal.id)).toMatchObject(destinationGoal)
      }
    }
    await expectMovedTask()

    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await expectMovedTask()
  })

  it('сохраняет связь задачи с целью при получении, правках, конфликте и удалении цели', async () => {
    const { api } = fakeServer()
    const linkedGoal = goal('g1', 'Подготовить проект')
    await a.goals.put(linkedGoal)
    await a.tasks.put(task('t1', linkedGoal.id))
    await a.tasks.put({ ...task('t2', linkedGoal.id), title: 'Сделать второй шаг' })
    await syncOnce(a, api, session, () => clock)

    await syncOnce(b, api, session, () => clock)
    expect(await b.goals.get(linkedGoal.id)).toMatchObject({ title: 'Подготовить проект' })
    expect(await b.tasks.get('t1')).toMatchObject({ goalId: linkedGoal.id })
    expect(await b.tasks.get('t2')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })

    clock = 2000
    await b.goals.put({ ...linkedGoal, title: 'Проект после правки', milestones: [{ id: 'm1', title: 'Черновик', done: false }] })
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    expect(await a.goals.get(linkedGoal.id)).toMatchObject({
      title: 'Проект после правки',
      milestones: [{ id: 'm1', title: 'Черновик', done: false }],
    })
    expect(await a.tasks.get('t1')).toMatchObject({ goalId: linkedGoal.id })
    expect(await a.tasks.get('t2')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })

    clock = 3000
    await a.goals.put({ ...(await a.goals.get(linkedGoal.id))!, title: 'Изменение A' })
    clock = 4000
    await b.goals.put({ ...(await b.goals.get(linkedGoal.id))!, title: 'Изменение B' })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    for (const db of [a, b]) {
      expect(await db.goals.get(linkedGoal.id)).toMatchObject({ title: 'Изменение B' })
      expect(await db.tasks.get('t1')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })
      expect(await db.tasks.get('t2')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })
    }

    clock = 5000
    await b.tasks.delete('t1')
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    for (const db of [a, b]) {
      expect(await db.tasks.get('t1')).toBeUndefined()
      expect(await db.tasks.get('t2')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })
    }

    clock = 6000
    await b.goals.delete(linkedGoal.id)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    for (const db of [a, b]) {
      expect(await db.goals.get(linkedGoal.id)).toBeUndefined()
      expect(await db.tasks.get('t2')).toMatchObject({ goalId: linkedGoal.id, status: 'open' })
    }
  })

  it('новое устройство получает данные аккаунта; профиль сервера побеждает пустой локальный', async () => {
    const { api } = fakeServer()
    await a.habits.put(habit('h1', 'Чтение'))
    await a.checkins.put({ id: 'h1:2026-11-17', habitId: 'h1', date: '2026-11-17', status: 'done' })
    await a.profile.put({ id: 'me', name: 'Аня', identity: null, achievements: {}, levelsUpped: 0, settings: { reminderTime: null }, onboarded: true, createdAt: '2026-11-10' })
    const first = await syncOnce(a, api, session, () => clock)
    expect(first.pushed).toBe(3)
    expect(await a._outbox.count()).toBe(0)

    clock = 5000 // у второго устройства пустой профиль «новее» по часам — но это первый вход
    await b.profile.put({ id: 'me', name: '', identity: null, achievements: {}, levelsUpped: 0, settings: { reminderTime: null }, onboarded: false, createdAt: '2026-11-17' })
    await syncOnce(b, api, session, () => clock)
    expect((await b.habits.get('h1'))?.title).toBe('Чтение')
    expect(await b.checkins.count()).toBe(1)
    expect((await b.profile.get('me'))?.onboarded).toBe(true)
  })

  it('правка на одном устройстве доходит до другого; при конфликте побеждает более поздняя', async () => {
    const { api } = fakeServer()
    await a.habits.put(habit('h1', 'Чтение'))
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)

    clock = 2000
    await a.habits.put(habit('h1', 'Чтение A'))
    clock = 3000
    await b.habits.put(habit('h1', 'Чтение B'))
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    expect((await a.habits.get('h1'))?.title).toBe('Чтение B')
    expect((await b.habits.get('h1'))?.title).toBe('Чтение B')
  })

  it('удаление расходится по устройствам', async () => {
    const { api } = fakeServer()
    await a.habits.put(habit('h1', 'Чтение'))
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    clock = 2000
    await b.habits.delete('h1')
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    expect(await a.habits.get('h1')).toBeUndefined()
  })

  it('две отметки одного дня под разными id сходятся в одну', async () => {
    const { api } = fakeServer()
    await a.checkins.put({ id: 'old-a', habitId: 'h1', date: '2026-11-17', status: 'done' })
    await syncOnce(a, api, session, () => clock)
    await b.checkins.put({ id: 'old-b', habitId: 'h1', date: '2026-11-17', status: 'mini' })
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    const ids = [...(await a.checkins.toArray()).map((c) => c.id), '|', ...(await b.checkins.toArray()).map((c) => c.id)]
    expect(ids).toEqual(['old-a', '|', 'old-a'])
  })

  it('достижения из профилей разных устройств объединяются', async () => {
    const { api } = fakeServer()
    const base = { id: 'me' as const, name: 'Аня', identity: null, levelsUpped: 0, settings: { reminderTime: null }, onboarded: true, createdAt: '2026-11-10' }
    await a.profile.put({ ...base, achievements: { 'first-checkin': '2026-11-10' } })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    clock = 2000
    await a.profile.put({ ...base, achievements: { 'first-checkin': '2026-11-10', 'streak-7': '2026-11-16' } })
    clock = 3000
    await b.profile.put({ ...base, name: 'Анна', achievements: { 'first-checkin': '2026-11-10', 'first-reflection': '2026-11-17' } })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    await syncOnce(a, api, session, () => clock)
    for (const db of [a, b]) {
      const p = await db.profile.get('me')
      expect(p?.name).toBe('Анна')
      expect(Object.keys(p?.achievements ?? {}).sort()).toEqual(['first-checkin', 'first-reflection', 'streak-7'])
    }
  })

  it('стирание с устройства не удаляет данные на сервере; владелец данных запоминается', async () => {
    const { api } = fakeServer()
    await a.habits.put(habit('h1', 'Чтение'))
    await syncOnce(a, api, session, () => clock)
    await setDataOwner(a, session.userId)
    expect(await dataOwner(a)).toBe('u1')
    expect(await hasLocalData(a)).toBe(true)

    await wipeLocal(a)
    expect(await hasLocalData(a)).toBe(false)
    expect(await a._outbox.count()).toBe(0)
    expect(await dataOwner(a)).toBe(null)
    // Сервер не получил удалений: новое устройство видит привычку.
    await syncOnce(b, api, session, () => clock)
    expect((await b.habits.get('h1'))?.title).toBe('Чтение')
  })

  it('битая запись с сервера не ломает базу', async () => {
    const { api, rows } = fakeServer()
    rows.set('x', { id: 'x', tbl: 'habits', rid: 'bad', data: { id: 'bad' }, deleted: false, clientUpdatedAt: 1, updated: '2026-11-17 09:00:00.000Z', user: 'u1' })
    const r = await syncOnce(a, api, session, () => clock)
    expect(r.pulled).toBe(1)
    expect(await a.habits.count()).toBe(0)
  })

  it('личные записи «Опоры» доходят до второго устройства', async () => {
    const { api } = fakeServer()
    await a.thoughtRecords.put({
      id: 'th1', date: '2026-11-17', situation: 'Разговор', automaticThought: 'Меня осудят', emotions: 'Тревога',
      evidenceFor: '', evidenceAgainst: '', balancedThought: 'Можно уточнить', action: '', createdAt: '2026-11-17',
    })
    await syncOnce(a, api, session, () => clock)
    await syncOnce(b, api, session, () => clock)
    expect((await b.thoughtRecords.get('th1'))?.balancedThought).toBe('Можно уточнить')
  })

  it('повторяет незавершённую загрузку без потери страниц', async () => {
    const { api, rows } = fakeServer()
    await syncOnce(a, api, session)
    for (let i = 0; i < 201; i++) {
      const id = `h${String(i).padStart(3, '0')}`
      const updated = `2026-11-17 10:00:00.${id.slice(1)}Z`
      rows.set(id, { id, tbl: 'habits', rid: id, data: { ...habit(id, id) }, deleted: false, clientUpdatedAt: 1, updated, user: 'u1' })
    }
    const interrupted: SyncApi = { ...api, async pull(...args) {
      if (args[2]) throw new Error('offline')
      return api.pull(...args)
    } }
    await expect(syncOnce(a, interrupted, session)).rejects.toThrow('offline')
    expect(await a.habits.count()).toBe(200)
    expect((await syncOnce(a, api, session)).pulled).toBe(201)
    expect(await a.habits.count()).toBe(201)
    expect(await a._outbox.count()).toBe(0)
  })

  it('записи с одинаковым временем сервера не теряются на границе страниц', async () => {
    const { api, rows } = fakeServer()
    const updated = '2026-11-17 10:00:00.000Z'
    for (let i = 0; i < 450; i++) {
      const id = `h${String(i).padStart(3, '0')}`
      rows.set(id, { id, tbl: 'habits', rid: id, data: { ...habit(id, id) }, deleted: false, clientUpdatedAt: 1, updated, user: 'u1' })
    }
    expect((await syncOnce(a, api, session, () => clock)).pulled).toBe(450)
    expect(await a.habits.count()).toBe(450)
  })

  it('помнит о неотправленном и убирает личное с устройства, не удаляя на сервере', async () => {
    const { api, rows } = fakeServer()
    await a.lapseReviews.put({
      id: 'r1', date: '2026-11-17', whatHappened: 'Сложный день', triggers: [], thoughts: [], feelings: [], whatHelped: [],
      nextTime: '', createdAt: '2026-11-17',
    })
    expect(await hasUnsyncedData(a, session.userId)).toBe(true)
    await syncOnce(a, api, session, () => clock)
    await setDataOwner(a, session.userId)
    expect(await hasUnsyncedData(a, session.userId)).toBe(false)

    await wipePrivate(a)
    expect(await a.lapseReviews.count()).toBe(0)
    expect(await a._outbox.count()).toBe(0)
    expect([...rows.values()].filter((row) => row.deleted)).toEqual([])
  })

  it('правило «кто новее»: без локальных правок сервер прав; первый вход — сервер прав', () => {
    expect(shouldApplyRemote({ localUpdatedAt: 5, localDirty: false, remoteUpdatedAt: 1, initial: false })).toBe(true)
    expect(shouldApplyRemote({ localUpdatedAt: 5, localDirty: true, remoteUpdatedAt: 1, initial: false })).toBe(false)
    expect(shouldApplyRemote({ localUpdatedAt: 5, localDirty: true, remoteUpdatedAt: 1, initial: true })).toBe(true)
    expect(shouldApplyRemote({ localUpdatedAt: 5, localDirty: true, remoteUpdatedAt: 5, initial: false })).toBe(true)
  })

  it('logout ждёт завершения синхронизации и отменяет запущенный проход', async () => {
    const { api, rows } = fakeServer()
    // На сервере уже есть данные — синхронизация займёт время
    rows.set('h1', { id: 'h1', tbl: 'habits', rid: 'h1', data: { ...habit('h1', 'Серверная') }, deleted: false, clientUpdatedAt: 100, updated: '2026-11-17 10:00:00.000Z', user: 'u1' })

    let syncStarted = false
    let syncResolved = false
    const controller = new AbortController()
    const slowApi: SyncApi = {
      ...api,
      async pull(sess, since, afterId, perPage) {
        syncStarted = true
        // Ждём сигнал, чтобы logout успел прийти
        await new Promise((r) => setTimeout(r, 50))
        syncResolved = true
        return api.pull(sess, since, afterId, perPage)
      },
    }

    const syncPromise = syncOnce(a, slowApi, session, () => clock, controller.signal)
    // logout пришёл пока синхронизация ещё работает
    await new Promise((r) => setTimeout(r, 10))
    controller.abort() // симулируем logout -> abort
    await wipeLocal(a) // симулируем logout('erase') -> wipeLocal

    await syncPromise
    // Проход завершился, но данные не должны быть применены (wipeLocal стер всё)
    expect(syncStarted).toBe(true)
    expect(syncResolved).toBe(true)
    // После logout данные на устройстве пусты
    expect(await a.habits.count()).toBe(0)
  })
})
