import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../../content/ru'
import { resolveMotion, useMotion } from '../../design/motion'
import { BreathWord, BreathingOrb } from './BreathingOrb'
import { SosScreen } from './index'
import { WaitTimer } from './WaitTimer'

vi.mock('../../design/motion', async (importActual) => {
  const actual = await importActual<typeof import('../../design/motion')>()
  return { ...actual, useMotion: vi.fn() }
})

describe('SOS breathing screen', () => {
  beforeEach(() => vi.mocked(useMotion).mockReturnValue(resolveMotion(false)))

  it('lets the person start breathing without typing anything', () => {
    const html = renderToStaticMarkup(<MemoryRouter><SosScreen /></MemoryRouter>)
    expect(html).toContain(ru.sos.nameTitle)
    expect(html).toContain(ru.sos.namePlaceholder)
    expect(html).toContain(ru.sos.next)
    expect(html).not.toContain('disabled=""')
    // На первом шаге шар — украшение: слово фазы не показывается.
    for (const word of ru.sos.breathePhases) expect(html).not.toContain(word)
  })

  it('keeps the orb still but shows the phase word when motion is reduced', () => {
    const orb = <BreathingOrb><BreathWord className="text-title" /></BreathingOrb>
    expect(renderToStaticMarkup(orb)).toContain('scale(0.7)')
    vi.mocked(useMotion).mockReturnValue(resolveMotion(true))
    const html = renderToStaticMarkup(orb)
    expect(html).not.toContain('scale(')
    expect(html).toContain(ru.sos.breathePhases[0])
  })

  it('shows the remaining time on the dial and to screen readers', () => {
    const html = renderToStaticMarkup(<WaitTimer minutes={3} onDone={() => undefined} />)
    expect(html).toContain('>03:00<')
    expect(html).toContain(`aria-label="${ru.sos.timeLeft('03:00')}"`)
    expect(html).toContain('role="timer"')
    expect(html).toContain('--stride-timer-size')
    expect(html).not.toContain('container-type:size')
    expect(html).not.toContain('cqmin')
  })

  it('uses explicit token dimensions for the orb instead of container queries', () => {
    const html = renderToStaticMarkup(<MemoryRouter><SosScreen /></MemoryRouter>)
    expect(html).toContain('--stride-dial-size-large')
    expect(html).not.toContain('container-type:size')
    expect(html).not.toContain('cqmin')
  })
})
