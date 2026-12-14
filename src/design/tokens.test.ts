import { describe, expect, it } from 'vitest'
import css from './tokens.css?raw'
import indexCss from '../index.css?raw'

/** Значения custom properties из блока с данным селектором. */
function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`No block ${selector}`)
  const end = css.indexOf('\n}', start)
  const values = new Map<string, string>()
  for (const match of css.slice(start, end).matchAll(/(--stride-[\w-]+):\s*([^;]+);/g)) values.set(match[1], match[2].trim())
  return values
}

const light = block(':root')
const dark = new Map([...light, ...block(":root[data-theme='dark']")])

function resolve(theme: Map<string, string>, name: string): string {
  let value = theme.get(name)
  for (let i = 0; value && value.startsWith('var(') && i < 5; i++) value = theme.get(value.slice(4, -1).trim())
  if (!value) throw new Error(`Token ${name} is missing`)
  return value
}

function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`Expected #rrggbb, got ${hex}`)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function hue(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => c / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max === min) return 0
  const d = max - min
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

describe.each([
  ['light', light],
  ['dark', dark],
])('Orbita palette, %s theme', (_name, theme) => {
  const t = (name: string) => resolve(theme, `--stride-color-${name}`)

  it('keeps body text readable on the background and on cards', () => {
    expect(contrast(t('label'), t('background'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t('label'), t('card'))).toBeGreaterThanOrEqual(4.5)
  })

  it('uses a violet accent that is readable as text on the background and on cards', () => {
    expect(hue(t('accent'))).toBeGreaterThanOrEqual(240)
    expect(hue(t('accent'))).toBeLessThanOrEqual(275)
    expect(contrast(t('accent'), t('background'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t('accent'), t('card'))).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps text on accent buttons readable', () => {
    expect(contrast(t('on-accent'), t('accent'))).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps status colors distinguishable on cards', () => {
    for (const name of ['danger', 'warning', 'success', 'ring-red-label', 'ring-green-label', 'ring-blue-label']) {
      expect(contrast(t(name), t('card')), name).toBeGreaterThanOrEqual(3)
    }
  })

  it('has a violet-tinted background, not a neutral grey', () => {
    expect(hue(t('background'))).toBeGreaterThanOrEqual(230)
    expect(hue(t('background'))).toBeLessThanOrEqual(275)
  })

  it('has a white highlight token for inner glints', () => {
    expect(t('highlight').toLowerCase()).toBe('#ffffff')
  })
})

describe('glints and glows', () => {
  it('never take their color from text-on-accent, which is dark in the dark theme', () => {
    expect(css).not.toMatch(/color-mix\([^)]*--stride-color-on-accent/)
    expect(indexCss).not.toMatch(/color-mix\([^)]*--(stride-)?color-on-accent/)
  })
})

describe('inset blocks inside cards and sheets', () => {
  it('stay a soft lavender in the light theme', () => {
    expect(resolve(light, '--stride-color-inset')).toBe(resolve(light, '--stride-color-background'))
  })

  it('are lighter than the card in the dark theme, not darker holes', () => {
    expect(luminance(resolve(dark, '--stride-color-inset'))).toBeGreaterThan(luminance(resolve(dark, '--stride-color-card')))
  })

  it('are used by screens instead of the page background', () => {
    const screens = import.meta.glob('../screens/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const components = import.meta.glob('./components/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const offenders = Object.entries({ ...screens, ...components })
      .filter(([path, source]) => !path.endsWith('.test.tsx') && /\bbg-background\b/.test(source))
      .map(([path]) => path)
    expect(offenders).toEqual([])
  })
})
