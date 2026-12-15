import iosScript from '../../scripts/prepare_ios_assets.mjs?raw'
import codemagic from '../../codemagic.yaml?raw'
import workflow from '../../.github/workflows/ios-ipa.yml?raw'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ru } from '../content/ru'
import { computeViewportMetrics } from '../design/visualViewport'
import { useAppLockStore } from '../state/appLock'
import { AccountForm } from './shell/AccountForm'
import { AppLockGate } from './shell/AppLockGate'

// SSR Zustand читает неизменяемый начальный снимок. Для сценариев берём состояние теста.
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
  useAppLockStore.setState({
    supported: false,
    locked: false,
    emergencySosOpen: false,
  })
})

describe('Этап 2 аудита: адаптация к клавиатуре iOS, форма входа и экстренный SOS', () => {
  it('вычисляет высоту видимой области и сдвиг клавиатуры без двойного вычитания', () => {
    // WKWebView с contentInset: never (window.innerHeight остаётся 812, visualViewport сжимается до 512)
    expect(computeViewportMetrics(812, 512, 0)).toEqual({
      vvhPx: 512,
      keyboardOffsetPx: 300,
      keyboardOpen: true,
    })

    // Браузер, где innerHeight уже сжался вместе с visualViewport
    expect(computeViewportMetrics(512, 512, 0)).toEqual({
      vvhPx: 512,
      keyboardOffsetPx: 0,
      keyboardOpen: false,
    })
  })

  it('показывает доступную кнопку переключения видимости пароля 44×44 в AccountForm', () => {
    const html = renderToStaticMarkup(<AccountForm allowRegistration />)
    expect(html).toContain(`aria-label="${ru.sync.showPassword}"`)
    expect(html).toContain('type="password"')
  })

  it('показывает кнопку «Экстренная пауза SOS» на заблокированном экране и запускает дыхание без разблокировки', () => {
    useAppLockStore.setState({ locked: true, emergencySosOpen: false })
    const lockedHtml = renderToStaticMarkup(<AppLockGate />)
    expect(lockedHtml).toContain(ru.profile.biometrics.lockedTitle)
    expect(lockedHtml).toContain(ru.profile.biometrics.emergencySosAction)

    useAppLockStore.setState({ locked: true, emergencySosOpen: true })
    const sosHtml = renderToStaticMarkup(<AppLockGate />)
    expect(sosHtml).toContain(ru.sos.waitTitle)
    expect(sosHtml).toContain('role="timer"')
    expect(sosHtml).toContain(ru.profile.biometrics.emergencySosBack)
    expect(useAppLockStore.getState().locked).toBe(true)
  })

  it('содержит обновлённые настройки iOS IPA, ярлыки, плотное размытие и артефакт OpenEyes-ios-unsigned.ipa', () => {
    expect(iosScript).toContain('SOS · Пауза и дыхание')
    expect(iosScript).not.toContain('SOS · Серфинг тяги')
    expect(iosScript).toContain('/journal?new=1')
    expect(iosScript).toContain('.systemThickMaterial')
    expect(iosScript).toContain('openAppSettings')
    expect(iosScript).toContain('stride.theme')

    expect(codemagic).toContain('OpenEyes-ios-unsigned.ipa')
    expect(codemagic).not.toContain('Stride-ios-unsigned.ipa')

    expect(workflow).toContain('OpenEyes-ios-unsigned.ipa')
    expect(workflow).not.toContain('Stride-ios-unsigned.ipa')
  })
})
