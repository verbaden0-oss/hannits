import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Cloud } from 'lucide-react'
import { ListRow } from './ListRow'

describe('ListRow', () => {
  it('сокращает длинное значение, а не название строки', () => {
    const html = renderToStaticMarkup(
      <ListRow icon={Cloud} iconTone="bg-fill" title="Аккаунт" value="Синхронизировано · 16:35" onPress={() => {}} />,
    )
    const classOf = (text: string) => html.match(new RegExp(`<span class="([^"]*)">${text}</span>`))?.[1] ?? ''
    expect(classOf('Аккаунт')).toContain('shrink-0')
    expect(classOf('Синхронизировано · 16:35')).toContain('flex-1')
    expect(classOf('Синхронизировано · 16:35')).toContain('truncate')
  })
})
