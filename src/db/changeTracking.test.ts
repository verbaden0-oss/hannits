import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StrideDB } from './schema'
import { setChangeClock } from './changeTracking'
import type { Checkin, Reflection } from './types'

let db: StrideDB
let now = 1000

beforeEach(async () => {
  db = new StrideDB(`ct-${Math.random()}`)
  await db.open()
  now = 1000
  setChangeClock(() => now)
})

afterEach(async () => {
  setChangeClock(() => Date.now())
  await db.delete()
})

const checkin = (id: string, date: string): Checkin => ({ id, habitId: 'h1', date, status: 'done' })

describe('учёт изменений для синхронизации', () => {
  it('put ставит updatedAt и кладёт запись в очередь', async () => {
    await db.checkins.put(checkin('h1:2026-11-17', '2026-11-17'))
    const stored = await db.checkins.get('h1:2026-11-17')
    expect(stored?.updatedAt).toBe(1000)
    expect(await db._outbox.toArray()).toEqual([{ key: 'checkins|h1:2026-11-17', table: 'checkins', id: 'h1:2026-11-17', op: 'put', at: 1000 }])
  })

  it('повторное изменение перекрывает запись очереди; удаление — op delete', async () => {
    await db.checkins.put(checkin('a', '2026-11-17'))
    now = 2000
    await db.checkins.delete('a')
    expect(await db._outbox.toArray()).toEqual([{ key: 'checkins|a', table: 'checkins', id: 'a', op: 'delete', at: 2000 }])
  })

  it('удаление по условию и clear() попадают в очередь по каждому ключу', async () => {
    await db.checkins.bulkPut([checkin('a', '2026-11-16'), checkin('b', '2026-11-17')])
    await db.checkins.where('habitId').equals('h1').delete()
    const ops = (await db._outbox.toArray()).map((e) => `${e.id}:${e.op}`).sort()
    expect(ops).toEqual(['a:delete', 'b:delete'])

    const r: Reflection = { date: '2026-11-17', mood: 4, note: null }
    await db.reflections.put(r)
    await db.reflections.clear()
    expect((await db._outbox.get('reflections|2026-11-17'))?.op).toBe('delete')
  })

  it('изменения с сервера (транзакция с _sync) не отслеживаются и не перештамповываются', async () => {
    await db.transaction('rw', [db.checkins, db._sync], async () => {
      await db.checkins.put({ ...checkin('r', '2026-11-17'), updatedAt: 42 })
    })
    expect((await db.checkins.get('r'))?.updatedAt).toBe(42)
    expect(await db._outbox.count()).toBe(0)
  })

  it('каталог не синхронизируется', async () => {
    await db.catalog.put({ id: 'c', title: 't', category: 'health', icon: 'sun', mini: 'm', full: 'f', difficulty: 1, identity: 'i', anchors: [], tips: [], progression: ['m'] })
    expect(await db._outbox.count()).toBe(0)
  })
})
