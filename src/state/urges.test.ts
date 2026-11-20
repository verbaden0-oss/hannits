import { afterEach, describe, expect, it, vi } from 'vitest'
import { importUrges, urgeLog } from './urges'
import type { UrgeEntry } from '../db/types'

class MemoryStorage {
  private values = new Map<string, string>()
  get length() { return this.values.size }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
  key(index: number) { return [...this.values.keys()][index] ?? null }
}

const saved: UrgeEntry = {
  date: '2026-11-12',
  urge: 'Открыть приложение',
  intensity: 7,
  emotion: 'Скука',
  at: '2026-11-12T10:30:00.000Z',
  hour: 12,
}

afterEach(() => vi.unstubAllGlobals())

describe('импорт локального журнала тяги', () => {
  it('заменяет текущие записи полной копией', () => {
    const storage = new MemoryStorage()
    storage.setItem('stride:urges', JSON.stringify([{ ...saved, urge: 'Старая запись' }]))
    vi.stubGlobal('localStorage', storage)

    expect(importUrges([saved], 'replace')).toBe(true)
    expect(urgeLog()).toEqual([saved])
  })

  it('объединяет уникальные записи и сохраняет только 30 последних', () => {
    const storage = new MemoryStorage()
    storage.setItem('stride:urges', JSON.stringify([saved]))
    vi.stubGlobal('localStorage', storage)
    const incoming = Array.from({ length: 31 }, (_, index) => ({
      ...saved,
      date: new Date(Date.UTC(2026, 11, index + 1)).toISOString().slice(0, 10),
      at: `${new Date(Date.UTC(2026, 11, index + 1)).toISOString().slice(0, 10)}T10:30:00.000Z`,
      urge: `Запись ${index}`,
    }))

    expect(importUrges([saved, ...incoming], 'merge')).toBe(true)
    const result = urgeLog()
    expect(result).toHaveLength(30)
    expect(result[0]?.at).toBe('2026-12-31T10:30:00.000Z')
  })

  it('сообщает о заблокированном хранилище, не объявляя импорт успешным', () => {
    const storage = new MemoryStorage()
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    vi.stubGlobal('localStorage', storage)

    expect(importUrges([saved], 'replace')).toBe(false)
  })
})
