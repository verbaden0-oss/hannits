import iosScript from '../../scripts/prepare_ios_assets.mjs?raw'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sun } from 'lucide-react'
import { ru } from '../content/ru'
import { EntityTile, ListRow, SignaturePad, TabBar, mainTabs } from '../design/components'
import { useAppLockStore } from '../state/appLock'
import { AppLockGate } from './shell/AppLockGate'
import { AuthGate } from './shell/AuthGate'
import { Splash } from './splash'

vi.mock('../state/appLock', async (load) => {
  const { useAppLockStore: store } = await load<typeof import('../state/appLock')>()
  type State = ReturnType<typeof store.getState>
  return { useAppLockStore: Object.assign((select: (state: State) => unknown) => select(store.getState()), store) }
})

beforeEach(() => {
  useAppLockStore.setState({
    supported: true,
    biometryKind: 'faceId',
    biometryDenied: false,
    enabled: true,
    locked: false,
    authenticating: false,
    backgroundedAt: null,
    emergencySosOpen: false,
  })
})

afterEach(() => {
  useAppLockStore.setState({ locked: false, emergencySosOpen: false })
})

describe('Этап 3 аудита — интерфейс, бренд OpenEyes и доступность', () => {
  it('P2-1: EntityTile и ListRow поддерживают двухстрочные заголовки без однострочной обрезки', () => {
    const longTitle = 'Выпить стакан воды перед завтраком и размяться'
    const html = renderToStaticMarkup(
      <>
        <EntityTile
          flipped={false}
          label={longTitle}
          leading={<span />}
          title={longTitle}
          meta="Каждый день"
        />
        <ListRow
          icon={Sun}
          iconTone="bg-accent/15 text-accent"
          title={longTitle}
          value="Очень длинное значение настройки"
          onPress={() => undefined}
        />
      </>,
    )

    expect(html).toContain('line-clamp-2')
    expect(html).not.toMatch(/truncate[^>]*>Выпить стакан воды/)
  })

  it('P2-2: центральная сфера TabBar показывает индикатор новых предложений Наставника', () => {
    const idleHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/today']}>
        <TabBar tabs={mainTabs} hasCoachInbox={false} />
      </MemoryRouter>,
    )
    expect(idleHtml).not.toContain('tabbar-coach-badge')
    expect(idleHtml).toContain(ru.tabs.chatLabel)

    const inboxHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/today']}>
        <TabBar tabs={mainTabs} hasCoachInbox={true} />
      </MemoryRouter>,
    )
    expect(inboxHtml).toContain('tabbar-coach-badge')
    expect(inboxHtml).toContain(ru.tabs.chatInboxLabel)
  })

  it('P2-3: AuthGate, AppLockGate и Splash используют фирменный знак OpenEyes и орбиту', () => {
    const authHtml = renderToStaticMarkup(<AuthGate />)
    expect(authHtml).toContain('viewBox="0 0 32 32"')
    expect(authHtml).toContain('var(--color-ring-habits)')

    useAppLockStore.setState({ locked: true, emergencySosOpen: false })
    const lockHtml = renderToStaticMarkup(<AppLockGate />)
    expect(lockHtml).toContain('viewBox="0 0 32 32"')

    const splashHtml = renderToStaticMarkup(<Splash onDone={() => undefined} />)
    expect(splashHtml).toContain('splash-orbit-ring')
    expect(splashHtml).toContain(ru.common.skipSplash)
    expect(splashHtml).toContain(ru.common.skip)
  })

  it('P2-3: скрипт сборки iOS генерирует набор AppIcon для iOS 18 (Light / Dark / Tinted)', () => {
    expect(iosScript).toContain('AppIcon-Light.png')
    expect(iosScript).toContain('AppIcon-Dark.png')
    expect(iosScript).toContain('AppIcon-Tinted.png')
    expect(iosScript).toContain("value: 'dark'")
    expect(iosScript).toContain("value: 'tinted'")
  })

  it('P2-6: SignaturePad содержит доступную кнопку «Подписать одним касанием»', () => {
    const html = renderToStaticMarkup(<SignaturePad label="Подпись" onChange={() => undefined} />)
    expect(html).toContain(ru.common.signOneTap)
  })
})
