import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GoalRing } from './GoalRing'
import { SkillStages } from './SkillStages'

describe('GoalRing', () => {
  it('shows the percentage and names it for a screen reader', () => {
    const html = renderToStaticMarkup(<GoalRing progress={{ done: 1, total: 2, ratio: 0.5, hasPlan: true }} color="var(--color-accent)" />)
    expect(html).toContain('>50%<')
    expect(html).toContain('aria-label="Готово 50%: 1 из 2"')
  })

  it('does not claim 0% when the goal has no plan yet', () => {
    const html = renderToStaticMarkup(<GoalRing progress={{ done: 0, total: 0, ratio: 0, hasPlan: false }} color="var(--color-accent)" />)
    expect(html).not.toContain('%<')
    expect(html).toContain('lucide-target')
    expect(html).toContain('aria-label="Добавь этапы или задачи"')
  })
})

describe('SkillStages', () => {
  const fills = (html: string) => [...html.matchAll(/translateX\((-?[\d.]+)%\)|transform:none/g)].map((m) => Number(m[1] ?? 0))

  it('draws one segment per stage: finished, current by sessions, future', () => {
    const html = renderToStaticMarkup(<SkillStages total={4} current={1} ratio={0.25} label="Этап 2 из 4" />)
    expect(fills(html)).toEqual([0, -75, -100, -100])
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Этап 2 из 4"')
  })

  it('fills every segment when the plan is finished and never overflows the current one', () => {
    expect(fills(renderToStaticMarkup(<SkillStages total={2} current={2} ratio={1} label="x" />))).toEqual([0, 0])
    expect(fills(renderToStaticMarkup(<SkillStages total={1} current={0} ratio={1.4} label="x" />))).toEqual([0])
  })
})
