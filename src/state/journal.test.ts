import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { JournalEntry } from '../db/journal'

const storage = vi.hoisted(() => {
  const data = new Map<string, string>()
  const api = {
    get length() { return data.size },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  }
  Object.defineProperty(globalThis, 'localStorage', { value: api, configurable: true })
  return api
})

import { useJournalStore, type JournalDraft } from './journal'
import { useSyncStore } from './sync'

const KEY = 'stride:journal-cache'
const session = (userId: string) => ({ token: `token-${userId}`, userId, email: `${userId}@example.test` })

function entry(id: string): JournalEntry {
  return { id, date: '2026-12-13', time: '10:00', title: '', body: id, mood: 3, energy: null, stress: null, tags: [], syncedAt: 1 }
}

function draft(id: string): JournalDraft {
  const { syncedAt: _syncedAt, ...rest } = entry(id)
  return rest
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const ids = () => useJournalStore.getState().entries.map((e) => e.id)
const fetchMock = vi.fn<typeof fetch>()

describe('хранилище дневника', () => {
  beforeEach(() => {
    storage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    useJournalStore.setState({ userId: null, entries: [], loading: false, failed: false })
    useSyncStore.setState({ session: session('one') })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('загружает записи, отбрасывает битые и запоминает их для этого аккаунта', async () => {
    fetchMock.mockResolvedValueOnce(json({ entries: [entry('a'), { id: 5 }, null] }))
    await useJournalStore.getState().load()
    expect(ids()).toEqual(['a'])
    expect(JSON.parse(storage.getItem(KEY) ?? '{}')).toMatchObject({ userId: 'one', entries: [{ id: 'a' }] })
  })

  it('без сети показывает кэш и предлагает повторить', async () => {
    storage.setItem(KEY, JSON.stringify({ userId: 'one', entries: [entry('cached')] }))
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await useJournalStore.getState().load()
    expect(ids()).toEqual(['cached'])
    expect(useJournalStore.getState()).toMatchObject({ failed: true, loading: false })
  })

  it('не показывает записи другого аккаунта', async () => {
    storage.setItem(KEY, JSON.stringify({ userId: 'two', entries: [entry('private')] }))
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await useJournalStore.getState().load()
    expect(ids()).toEqual([])
  })

  it('не принимает ответ, если за время загрузки сменился аккаунт', async () => {
    let answer: (value: Response) => void = () => undefined
    fetchMock.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    const loading = useJournalStore.getState().load()
    useSyncStore.setState({ session: session('two') })
    answer(json({ entries: [entry('private')] }))
    await loading
    expect(ids()).toEqual([])
    expect(storage.getItem(KEY)).toBeNull()
  })

  it('правка заменяет запись, а не добавляет вторую', async () => {
    useJournalStore.setState({ userId: 'one', entries: [entry('a'), entry('b')] })
    fetchMock.mockResolvedValueOnce(json({ entry: { ...entry('b'), body: 'новый' }, synced: false }))
    expect(await useJournalStore.getState().save(draft('b'))).toBe('saved')
    expect(ids()).toEqual(['b', 'a'])
    expect(useJournalStore.getState().entries[0].body).toBe('новый')
  })

  it('старый ответ загрузки не стирает только что сохранённую запись', async () => {
    let answer: (value: Response) => void = () => undefined
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
      .mockResolvedValueOnce(json({ entry: entry('new'), synced: true }))
      .mockResolvedValueOnce(json({ entries: [entry('new'), entry('old')] }))
    const loading = useJournalStore.getState().load()
    expect(await useJournalStore.getState().save(draft('new'))).toBe('synced')
    answer(json({ entries: [entry('old')] }))
    await loading
    expect(ids()).toEqual(['new', 'old'])
  })

  it('сообщает об ошибке и оставляет записи на месте', async () => {
    useJournalStore.setState({ userId: 'one', entries: [entry('a')] })
    fetchMock.mockImplementation(async () => json({ error: 'x' }, 500))
    expect(await useJournalStore.getState().save(draft('b'))).toBe('failed')
    expect(await useJournalStore.getState().remove('a')).toBe('failed')
    expect(ids()).toEqual(['a'])
  })

  it('без входа ничего не отправляет', async () => {
    useSyncStore.setState({ session: null })
    expect(await useJournalStore.getState().save(draft('a'))).toBe('signed-out')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('удаляет запись', async () => {
    useJournalStore.setState({ userId: 'one', entries: [entry('a'), entry('b')] })
    fetchMock.mockResolvedValueOnce(json({ ok: true }))
    expect(await useJournalStore.getState().remove('a')).toBe('removed')
    expect(ids()).toEqual(['b'])
  })
})
