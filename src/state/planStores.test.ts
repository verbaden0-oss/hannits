import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/schema'
import { isPrivateTable, PRIVATE_TABLES, SYNCED_TABLES } from '../db/changeTracking'
import { useTaskStore } from './tasks'

function resetTasks() {
  useTaskStore.setState({ loaded: false, tasks: [] })
}

describe('задачи: хранилище', () => {
  beforeEach(async () => {
    await db.delete()
    db.open()
    resetTasks()
  })

  it('повторяющаяся задача завершается и создаёт следующий день', async () => {
    const id = await useTaskStore.getState().add({ title: 'Звонок', date: '2026-11-20', repeat: 'daily' })
    await useTaskStore.getState().toggle(id)

    const tasks = useTaskStore.getState().tasks
    expect(tasks).toHaveLength(2)
    const done = tasks.find((t) => t.id === id)
    const next = tasks.find((t) => t.id !== id)
    expect(done?.status).toBe('done')
    expect(next).toMatchObject({ status: 'open', date: '2026-11-21', repeat: 'daily', seriesId: id })
  })

  it('повтор не создаёт второй экземпляр на ту же дату', async () => {
    const id = await useTaskStore.getState().add({ title: 'Вода', date: '2026-11-20', repeat: 'daily' })
    await useTaskStore.getState().toggle(id)
    const next = useTaskStore.getState().tasks.find((t) => t.id !== id)
    await useTaskStore.getState().toggle(next!.id)
    await useTaskStore.getState().toggle(id)

    expect(useTaskStore.getState().tasks.filter((t) => t.date === '2026-11-22' && t.status === 'open')).toHaveLength(1)
  })

  it('перенос возвращает выполненную задачу в работу', async () => {
    const id = await useTaskStore.getState().add({ title: 'Письмо', date: '2026-11-20' })
    await useTaskStore.getState().toggle(id)
    await useTaskStore.getState().reschedule(id, '2026-11-23')
    expect(useTaskStore.getState().tasks[0]).toMatchObject({ status: 'open', date: '2026-11-23', completedAt: null })
  })
})

describe('облачная синхронизация данных', () => {
  it('задачи, цели, память ИИ и личные записи синхронизируются; личные помечены отдельно', () => {
    expect(SYNCED_TABLES).toContain('tasks')
    expect(SYNCED_TABLES).toContain('goals')
    expect(SYNCED_TABLES).toContain('coachMemory')
    for (const table of PRIVATE_TABLES) expect(SYNCED_TABLES).toContain(table)
    expect(isPrivateTable('thoughtRecords')).toBe(true)
    expect(isPrivateTable('tasks')).toBe(false)
  })
})
