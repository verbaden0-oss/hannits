import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../../content/ru'
import { useTelegramNotifications } from '../../state/telegram'
import { TelegramPanel } from './TelegramPanel'

vi.mock('../../state/telegram', () => ({ useTelegramNotifications: vi.fn() }))

function model(): ReturnType<typeof useTelegramNotifications> {
  const settings = { habits: true, tasks: true, daily: false, commands: false, dailyTime: '08:00', timezone: 'UTC' }
  return {
    signedIn: true, status: { configured: true, initialized: true, connected: true,
      state: 'linked', settings, error: null },
    settings, setSettings: vi.fn(), link: null, busy: false, error: null, notice: null,
    refresh: vi.fn(), connect: vi.fn(), save: vi.fn(), test: vi.fn(), disconnect: vi.fn(),
    history: { userId: 'synthetic-user', items: [] }, historyError: false,
  }
}

describe('Telegram history panel', () => {
  beforeEach(() => vi.mocked(useTelegramNotifications).mockReturnValue(model()))

  it('renders every delivery outcome with a kind, local time and attempts', () => {
    const fixture = model()
    fixture.history = { userId: 'synthetic-user', items: [
      { kind: 'habit', state: 'sent', at: 1795163400000, attempts: 1 },
      { kind: 'task', state: 'blocked', at: 1795163300000, attempts: 1 },
      { kind: 'daily', state: 'uncertain', at: 1795163200000, attempts: 1 },
      { kind: 'task', state: 'rate-limited', at: 1795163100000, attempts: 2 },
      { kind: 'habit', state: 'skipped', at: 1795163000000, attempts: 4 },
      { kind: 'other', state: 'failed', at: 1795162900000, attempts: 1 },
    ] }
    vi.mocked(useTelegramNotifications).mockReturnValue(fixture)
    const html = renderToStaticMarkup(<TelegramPanel active />)
    for (const label of Object.values(ru.telegram.historyStates)) expect(html).toContain(label)
    for (const label of Object.values(ru.telegram.historyKinds)) expect(html).toContain(label)
    expect(html).toContain(ru.telegram.historyAttempts(4))
    expect(html.match(/<time /g)).toHaveLength(6)
    expect(html).not.toContain('synthetic-user')
  })

  it('distinguishes an empty journal, loading and a failed read', () => {
    expect(renderToStaticMarkup(<TelegramPanel active />)).toContain(ru.telegram.historyEmpty)
    const fixture = model()
    fixture.history = null
    vi.mocked(useTelegramNotifications).mockReturnValue(fixture)
    expect(renderToStaticMarkup(<TelegramPanel active />)).toContain(ru.telegram.historyLoading)
    fixture.historyError = true
    const html = renderToStaticMarkup(<TelegramPanel active />)
    expect(html).toContain(ru.telegram.historyError)
    expect(html).not.toContain(ru.telegram.historyEmpty)
    expect(html).not.toContain(ru.telegram.historyLoading)
  })

  it('does not render history for a signed-out visitor', () => {
    vi.mocked(useTelegramNotifications).mockReturnValue({ ...model(), signedIn: false })
    const html = renderToStaticMarkup(<TelegramPanel active />)
    expect(html).toContain(ru.telegram.signedOut)
    expect(html).not.toContain(ru.telegram.historyTitle)
  })

  it('explains the text-only AI controls and renders the opt-in toggle', () => {
    const html = renderToStaticMarkup(<TelegramPanel active />)
    expect(html).toContain(ru.telegram.commandsLabel)
    expect(html).toContain(ru.telegram.commandsHint)
    expect(html).toContain(ru.telegram.privacy)
    expect(html).toContain('role="switch"')
  })
})
