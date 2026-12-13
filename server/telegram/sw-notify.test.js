import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const source = await readFile(new URL('../../public/sw-notify.js', import.meta.url), 'utf8')

const OWNER = 'u1'
const BINDING = '11111111-2222-4333-8444-555555555555'
const TAG = 'task-task-123-2026-11-22'
const granted = { owner: OWNER, 'push:binding': JSON.stringify({ ownerId: OWNER, bindingId: BINDING, active: true }) }

/** Минимальная замена IndexedDB: только чтение служебной таблицы `_sync`. */
function fakeIndexedDb(rows) {
  return {
    open: () => {
      const request = {}
      queueMicrotask(() => {
        request.result = {
          objectStoreNames: { contains: () => true },
          close: () => {},
          transaction: () => {
            const tx = { objectStore: () => ({ get: (key) => ({ result: key in rows ? { key, value: rows[key] } : undefined }) }) }
            queueMicrotask(() => tx.oncomplete())
            return tx
          },
        }
        request.onsuccess()
      })
      return request
    },
  }
}

async function push(message, { rows = granted, existing = [] } = {}) {
  const listeners = new Map()
  const registration = {
    getNotifications: vi.fn(async ({ tag }) => existing.filter((notification) => notification.tag === tag)),
    showNotification: vi.fn(async () => undefined),
  }
  const self = {
    navigator: {},
    registration,
    indexedDB: fakeIndexedDb(rows),
    addEventListener: (event, listener) => listeners.set(event, listener),
  }
  runInNewContext(source, { self })
  let pending
  listeners.get('push')({ data: { json: () => message }, waitUntil: (promise) => { pending = promise } })
  await pending
  return registration
}

const message = (notification, extra = {}) => ({ ownerId: OWNER, bindingId: BINDING, notification, ...extra })

describe('service-worker push', () => {
  it('replaces an existing task reminder with the AI version without alerting twice', async () => {
    const existing = { tag: TAG, close: vi.fn() }
    const registration = await push(message({ title: 'Немного уюта вечером', body: 'Спокойный шаг', tag: TAG }), { existing: [existing] })

    expect(existing.close).toHaveBeenCalledOnce()
    expect(registration.showNotification).toHaveBeenCalledWith('Немного уюта вечером', expect.objectContaining({
      tag: TAG,
      renotify: false,
      body: 'Спокойный шаг',
    }))
  })

  it('shows a task push normally when no matching notification is open', async () => {
    const registration = await push(message({ title: 'Задача', body: 'Открыть план', tag: TAG }))
    expect(registration.showNotification).toHaveBeenCalledWith('Задача', expect.objectContaining({ renotify: true, body: 'Открыть план' }))
  })

  it('stays silent for another account, a stale binding or a signed-out device', async () => {
    const notification = { title: 'Чужая задача', body: 'Не показывать', tag: TAG }
    const inactive = { ...granted, 'push:binding': JSON.stringify({ ownerId: OWNER, bindingId: BINDING, active: false }) }
    for (const registration of [
      await push(message(notification, { ownerId: 'u2' })),
      await push(message(notification, { bindingId: 'other' })),
      await push(message(notification), { rows: inactive }),
      await push(message(notification), { rows: {} }),
      await push(notification),
    ]) expect(registration.showNotification).not.toHaveBeenCalled()
  })
})
