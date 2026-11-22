import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const source = await readFile(new URL('../../public/sw-notify.js', import.meta.url), 'utf8')

function makeServiceWorker(existing) {
  const listeners = new Map()
  const registration = {
    getNotifications: vi.fn(async ({ tag }) => existing.filter((notification) => notification.tag === tag)),
    showNotification: vi.fn(async () => undefined),
  }
  const self = {
    navigator: {},
    registration,
    addEventListener: (event, listener) => listeners.set(event, listener),
  }
  runInNewContext(source, { self })
  return { listeners, registration }
}

describe('service-worker push dedupe', () => {
  it('replaces an existing task reminder with the AI version without alerting twice', async () => {
    const existing = { tag: 'task-task-123-2026-11-22', close: vi.fn() }
    const { listeners, registration } = makeServiceWorker([existing])
    let pending
    listeners.get('push')({
      data: { json: () => ({ title: 'Немного уюта вечером', body: 'Спокойный шаг', tag: existing.tag }) },
      waitUntil: (promise) => { pending = promise },
    })

    await pending

    expect(existing.close).toHaveBeenCalledOnce()
    expect(registration.getNotifications).toHaveBeenCalledWith({ tag: existing.tag })
    expect(registration.showNotification).toHaveBeenCalledWith('Немного уюта вечером', expect.objectContaining({
      tag: existing.tag,
      renotify: false,
      body: 'Спокойный шаг',
    }))
  })

  it('shows a task push normally when no matching notification is open', async () => {
    const { listeners, registration } = makeServiceWorker([])
    let pending
    listeners.get('push')({
      data: { json: () => ({ title: 'Задача', body: 'Открыть план', tag: 'task-task-123-2026-11-22' }) },
      waitUntil: (promise) => { pending = promise },
    })

    await pending

    expect(registration.showNotification).toHaveBeenCalledWith('Задача', expect.objectContaining({ renotify: true }))
  })
})
