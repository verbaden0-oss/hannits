import { expect, it, vi } from 'vitest'
import { streamCoachChatTurn } from './coach'

it('discards partial text when the stream switches models', async () => {
  const frames = [
    ['delta', { delta: 'partial' }], ['reset', {}], ['delta', { delta: 'replacement' }], ['done', { reply: 'replacement' }],
  ].map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join('')
  vi.stubGlobal('fetch', async () => new Response(frames, { headers: { 'content-type': 'text/event-stream' } }))
  try {
    let text = ''
    const reply = await streamCoachChatTurn({ message: 'test', history: [] }, 'local', (delta, reset) => {
      text = reset ? delta : text + delta
    })
    expect(text).toBe('replacement')
    expect(reply?.reply).toBe(text)
  } finally {
    vi.unstubAllGlobals()
  }
})
