import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OrbitDial, dialMarker } from './OrbitDial'

const habits = { ratio: 0.5, hasPlan: true, color: 'var(--color-accent)' }

describe('OrbitDial', () => {
  it('is announced as one image with the given label and shows the center content', () => {
    const html = renderToStaticMarkup(<OrbitDial main={habits} label="Привычки 1 из 2" center={<b>1 / 2</b>} />)
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Привычки 1 из 2"')
    expect(html).toContain('<b>1 / 2</b>')
  })

  it('draws 60 ticks around the main ring', () => {
    const html = renderToStaticMarkup(<OrbitDial main={habits} label="x" center={null} />)
    expect(html.match(/data-tick=/g)).toHaveLength(60)
  })

  it('draws one thin arc per inner ring', () => {
    const inner = [
      { ratio: 0.2, hasPlan: true, color: 'var(--color-ring-green)' },
      { ratio: 1, hasPlan: true, color: 'var(--color-ring-blue)' },
    ]
    const html = renderToStaticMarkup(<OrbitDial main={habits} inner={inner} label="x" center={null} />)
    expect(html.match(/data-inner-arc=/g)).toHaveLength(2)
  })

  it('hides the marker when there is no plan', () => {
    const html = renderToStaticMarkup(<OrbitDial main={{ ...habits, hasPlan: false }} label="x" center={null} />)
    expect(html).not.toContain('data-marker')
  })
})

describe('dialMarker', () => {
  it('clamps overfilled rings to the full circle and starts at the top', () => {
    expect(dialMarker(1.4)).toEqual(dialMarker(1))
    const top = dialMarker(0)
    expect(top.x).toBeCloseTo(50)
    expect(top.y).toBeLessThan(10)
  })

  it('places a half-filled marker at the bottom', () => {
    const half = dialMarker(0.5)
    expect(half.x).toBeCloseTo(50)
    expect(half.y).toBeGreaterThan(90)
  })
})
