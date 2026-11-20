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
