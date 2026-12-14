import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ru } from '../../content/ru'
import { useSkillView, type SkillView } from '../../state/skillViews'
import { SkillScreen } from './SkillScreen'

vi.mock('../../state/skillViews', () => ({ useSkillView: vi.fn() }))
vi.mock('../../state/skills', () => ({ useSkillStore: vi.fn() }))
vi.mock('../shell/ChatButton', () => ({ ChatButton: () => null }))
vi.mock('../../design/components/Sheet', () => ({ Sheet: () => null }))

const stage = { key: 'basics', minutes: 20, targetSessions: 9, weeks: 3 } as const
const skill: SkillView['skill'] = {
  id: 'practice', kind: 'skill', title: 'Гитара', goal: 'Сыграть песню под метроном',
  startLevel: 2, minutesPerSession: 40, days: [1, 3, 5], stageWeeks: 3, stages: [stage], currentStage: 0,
  stageStartedAt: null, xp: 0, createdAt: '2026-12-01',
}

function renderSkill(done: number, finished = false) {
  const history = Array.from({ length: done }, (_, i) => ({
    id: String(i), skillId: skill.id, date: '2026-12-02', minutes: 10, focus: null, rating: 8,
  }))
  vi.mocked(useSkillView).mockReturnValue({
    skill: { ...skill, currentStage: finished ? 1 : 0 }, stage: finished ? null : stage,
    stageSessions: done, stageAvg: done ? 8 : 0, xp: done * 10, history, due: [], cards: [],
  })
  return renderToStaticMarkup(<MemoryRouter><SkillScreen /></MemoryRouter>)
}

describe('skill training', () => {
  it.each([0, 2])('shows the action, progress and stage duration before the collapsed guide after %i sessions', (done) => {
    const html = renderSkill(done)
    const summary = `Основы · ${done} из 9 сессий · 20 минут`
    expect(html).toContain(`aria-label="${ru.skills.startSession} · ${summary}"`)
    expect(html).toContain(`>${summary}<`)
    expect(html).toContain(`aria-label="${ru.skill.goal}: ${skill.goal}"`)
    expect(html.indexOf(`>${summary}<`)).toBeLessThan(html.indexOf(ru.skills.coachGuide.title))
    expect(html).toContain('aria-expanded="false"')
    const id = html.match(/aria-controls="([^"]+)"/)?.[1]
    expect(html).toContain(`id="${id}" hidden=""`)
    expect(html).toContain(`«${ru.skills.startSession}»`)
    expect(html).toContain(ru.skills.coachGuide.askCoach)
  })

  it('keeps the coach available without a misleading start prompt after the plan is finished', () => {
    const html = renderSkill(9, true)
    expect(html).toContain(ru.skills.finished)
    expect(html).not.toContain(ru.skills.startSession)
    expect(html).not.toContain(ru.skills.coachGuide.title)
    expect(html).toContain(ru.skills.coachGuide.askCoach)
  })
})
