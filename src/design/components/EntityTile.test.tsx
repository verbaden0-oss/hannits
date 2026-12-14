import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EntityTile, type EntityTileProps } from './EntityTile'
import { HABIT_COLORS, habitColor, HabitIcon } from './HabitIcon'

function renderTile(color: string | undefined, size: EntityTileProps['size'], muted = false) {
  return renderToStaticMarkup(
    <EntityTile
      flipped muted={muted} size={size} label="Habit" title="Habit" meta="Daily" doneMeta="Done"
      leading={<HabitIcon name="Circle" color="yellow" />} color={color}
    />,
  )
}

describe('EntityTile completion', () => {
  it.each(['default', 'compact', 'mini'] as const)('keeps checks on bright fills dark and opaque, including muted %s tiles', (size) => {
    for (const fill of [...HABIT_COLORS.map(habitColor), 'var(--color-ring-green)', 'var(--color-ring-blue)', 'var(--color-ring-red)']) {
      const html = renderTile(fill, size, true)
      expect(html).toContain('text-check-on')
      expect(html).toContain(`background-color:${fill}`)
      expect(html).not.toContain('opacity-60')
      expect(html).toContain('saturate-50')
    }
  })

  it('uses a theme-dependent check for accent, warning and unknown habit colors', () => {
    for (const fill of [undefined, 'var(--color-accent)', 'var(--color-warning)', habitColor('unknown')]) {
      const html = renderTile(fill, 'default')
      expect(html).toContain('text-on-accent')
      expect(html).not.toContain('text-check-on')
    }
  })
})
