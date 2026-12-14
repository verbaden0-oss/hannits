import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Button } from './Button'

describe('shared button layout', () => {
  it('grows for long labels while keeping the standard minimum touch size', () => {
    const html = renderToStaticMarkup(<Button>Long accessible action</Button>)
    expect(html).toContain('min-h-[var(--stride-button-height)]')
    expect(html).toContain('whitespace-normal')
    expect(html).toContain('text-body')
    expect(html).toContain('type="button"')
    expect(html).not.toContain('inline-flex h-[')
  })
})

describe('Orbita button shapes', () => {
  it('draws the main action as an accent pill', () => {
    const html = renderToStaticMarkup(<Button>Отметить</Button>)
    expect(html).toContain('rounded-full')
    expect(html).toContain('bg-accent')
    expect(html).toContain('text-on-accent')
  })

  it('draws the secondary action as a soft tonal pill', () => {
    const html = renderToStaticMarkup(<Button variant="secondary">Позже</Button>)
    expect(html).toContain('rounded-full')
    expect(html).toContain('bg-accent-soft')
    expect(html).toContain('text-accent')
  })
})
