import { renderToStaticMarkup } from 'react-dom/server'
import { Plus } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Button } from './Button'
import { Disclosure } from './Disclosure'
import { IconButton } from './IconButton'
import { MoodFace, moodColor } from './MoodFace'
import { RingBadge } from './Ring'

const noop = () => undefined

describe('small and disabled buttons', () => {
  it('keeps the touch height when the button is small', () => {
    const html = renderToStaticMarkup(<Button size="small">Разобрать</Button>)
    expect(html).toContain('min-h-[var(--stride-touch)]')
    expect(html).toContain('text-caption')
    expect(html).not.toContain('text-body')
  })

  it('does not fade the disabled main button: control-primary draws its own quiet state', () => {
    expect(renderToStaticMarkup(<Button disabled>Далее</Button>)).not.toContain('disabled:opacity-40')
    expect(renderToStaticMarkup(<Button disabled variant="secondary">Далее</Button>)).toContain('disabled:opacity-40')
  })
})

describe('destructive button', () => {
  it('stays red: the accent gradient of the main button must not cover it', () => {
    const html = renderToStaticMarkup(<Button variant="destructive">Удалить</Button>)
    expect(html).toContain('bg-danger')
    expect(html).not.toContain('control-primary')
  })
})

describe('IconButton', () => {
  it('is announced by its label and keeps the 44 px target around a smaller circle', () => {
    const html = renderToStaticMarkup(<IconButton icon={Plus} label="Добавить" onClick={noop} />)
    expect(html).toContain('aria-label="Добавить"')
    expect(html).toContain('touch')
    expect(html).toContain('size-[var(--stride-icon-button)]')
  })
})

describe('Disclosure', () => {
  it('names the row by its visible text and reports the state', () => {
    const html = renderToStaticMarkup(<Disclosure open={false} onToggle={noop} label="Ещё 7" controls="locked" />)
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls="locked"')
    expect(html).toContain('Ещё 7')
    expect(html).not.toContain('aria-label')
  })

  it('moves the text into the label when only the arrow is shown', () => {
    const html = renderToStaticMarkup(<Disclosure compact open onToggle={noop} label="Скрыть рекорды" />)
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('aria-label="Скрыть рекорды"')
    expect(html).not.toContain('>Скрыть рекорды<')
  })
})

describe('MoodFace', () => {
  it('draws five different faces and never leaves the 1–5 scale', () => {
    const faces = [1, 2, 3, 4, 5].map((score) => renderToStaticMarkup(<MoodFace score={score} />))
    expect(new Set(faces).size).toBe(5)
    expect(renderToStaticMarkup(<MoodFace score={0} />)).toBe(faces[0])
    expect(renderToStaticMarkup(<MoodFace score={9} />)).toBe(faces[4])
    expect(renderToStaticMarkup(<MoodFace score={3.4} />)).toBe(faces[2])
    expect(new Set([1, 2, 3, 4, 5].map(moodColor)).size).toBe(5)
  })
})

describe('RingBadge', () => {
  it('is one image for the screen reader, with the value inside', () => {
    const html = renderToStaticMarkup(
      <RingBadge value={{ ratio: 0.5, hasPlan: true, color: 'var(--color-ring-green)' }} label="Готово 50%">50%</RingBadge>,
    )
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Готово 50%"')
    expect(html).toContain('50%')
  })
})
