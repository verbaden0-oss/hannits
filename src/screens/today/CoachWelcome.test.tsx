import { createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ru } from '../../content/ru'
import { CoachComposer } from './CoachComposer'
import { CoachOrbit, CoachWelcome } from './CoachWelcome'

const noop = () => undefined

describe('CoachWelcome & CoachOrbit', () => {
  it('renders the luminous orbit and three editable starters when AI is enabled', () => {
    const html = renderToStaticMarkup(
      <CoachWelcome canUseAi draft="" previous="В прошлый раз обсуждали сон" onChoose={noop} />,
    )
    expect(html).toContain('data-state="welcome"')
    expect(html).toContain('mentor-orbit-sky')
    expect(html).toContain(ru.coachAi.chat.welcome)
    expect(html).toContain(ru.coachAi.chat.starterHint)
    expect(html).toContain('В прошлый раз обсуждали сон')
    for (const starter of ru.coachAi.chat.starters) {
      expect(html).toContain(starter.label)
    }
    expect(html).not.toContain('disabled=""')
  })

  it('marks active starter as pressed and protects custom user drafts from accidental overwrite', () => {
    const first = ru.coachAi.chat.starters[0]
    const activeHtml = renderToStaticMarkup(<CoachWelcome canUseAi draft={first.draft} onChoose={noop} />)
    expect(activeHtml).toContain('aria-pressed="true"')
    expect(activeHtml).not.toContain('disabled=""')

    const customHtml = renderToStaticMarkup(<CoachWelcome canUseAi draft="Мой личный текст" onChoose={noop} />)
    expect(customHtml.match(/disabled=""/g)).toHaveLength(ru.coachAi.chat.starters.length)
  })

  it('shows setup greeting without starter chips when AI is off', () => {
    const html = renderToStaticMarkup(<CoachWelcome canUseAi={false} draft="" onChoose={noop} />)
    expect(html).toContain(ru.coachAi.chat.setupTitle)
    expect(html).toContain(ru.coachAi.chat.setupHint)
    expect(html).not.toContain(ru.coachAi.chat.starters[0].label)
  })

  it('uses compact core without wide orbit sky in thinking, writing and still states', () => {
    for (const state of ['thinking', 'writing', 'still'] as const) {
      const html = renderToStaticMarkup(<CoachOrbit state={state} />)
      expect(html).toContain(`data-state="${state}"`)
      expect(html).not.toContain('mentor-orbit-sky')
    }
  })
})

describe('CoachComposer', () => {
  it('disables submit for short drafts and enables for valid drafts', () => {
    const ref = createRef<HTMLTextAreaElement>()
    const emptyHtml = renderToStaticMarkup(
      <CoachComposer limitReached={false} sending={false} draft=" " textareaRef={ref} onDraftChange={noop} onSend={noop} onStartNewSession={noop} />,
    )
    expect(emptyHtml).toContain(`aria-label="${ru.coachAi.chat.send}"`)
    expect(emptyHtml).toContain('disabled=""')

    const readyHtml = renderToStaticMarkup(
      <CoachComposer limitReached={false} sending={false} draft="Привет" textareaRef={ref} onDraftChange={noop} onSend={noop} onStartNewSession={noop} />,
    )
    expect(readyHtml).not.toContain('disabled=""')
  })

  it('replaces input with a new-session button when the session limit is reached', () => {
    const ref = createRef<HTMLTextAreaElement>()
    const html = renderToStaticMarkup(
      <CoachComposer limitReached sending={false} draft="" textareaRef={ref} onDraftChange={noop} onSend={noop} onStartNewSession={noop} />,
    )
    expect(html).toContain(ru.coachAi.chat.therapy.sessionLimitReached)
    expect(html).toContain(ru.coachAi.chat.therapy.newSession)
    expect(html).not.toContain('<textarea')
  })
})
