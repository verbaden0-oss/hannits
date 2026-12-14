import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ru } from '../../content/ru'
import { Segmented } from './Segmented'
import { mainTabs, TabBar } from './TabBar'

describe('TabBar', () => {
  it('preserves route order, the active link and a single accessible chat name for both labels', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/journal']}><TabBar tabs={mainTabs} /></MemoryRouter>,
    )
    const links = html.match(/<a\b.*?<\/a>/g) ?? []
    expect(links.map((link) => link.match(/href="([^"]+)"/)?.[1])).toEqual(['/today', '/plan', '/chat', '/journal', '/recovery'])
    expect(links[2]).toContain('aria-label="Чат с Наставником"')
    expect(links[2]).toContain('>Наставник</span>')
    expect(links[2]).toContain('>Чат</span>')
    expect(links[3]).toContain('aria-current="page"')
    expect(links[3]).toContain('>Дневник</span>')
    expect(html).not.toContain('truncate')
  })
})

describe('Segmented', () => {
  const labels = [ru.agenda.doneView.tasksTab, ru.plan.segments.goals, ru.path.habits, ru.path.skills]
  const options = labels.map((label) => ({ label, value: label }))
  const props = { options, label: ru.screens.plan, value: ru.path.habits, onChange: () => {} }

  it('opts only four-section groups into reflow and keeps a single checked radio', () => {
    expect(renderToStaticMarkup(<Segmented {...props} />)).not.toContain('stride-sections')
    expect(renderToStaticMarkup(<Segmented {...props} options={options.slice(1)} wrapAtLarge />)).not.toContain('stride-sections')
    const html = renderToStaticMarkup(<Segmented {...props} wrapAtLarge />)
    expect(html).toContain('stride-sections')
    expect(html).not.toContain('break-words')
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1)
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Привычки"/)
    for (const label of labels) expect(html).toContain(`>${label}</span>`)
  })
})
