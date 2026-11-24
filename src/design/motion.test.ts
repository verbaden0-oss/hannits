import { describe, expect, it } from 'vitest'
import { backdropScale, pressScale, resolveMotion, spring } from './motion'

describe('пресеты анимаций', () => {
  it('пружина по умолчанию 400/30', () => {
    expect(spring).toEqual({ type: 'spring', stiffness: 400, damping: 30 })
  })

  it('нажатие сжимает до 0.96', () => {
    expect(pressScale).toBe(0.96)
    expect(resolveMotion(false).press.whileTap).toEqual({ scale: 0.96 })
  })

  it('шторка и переход экрана — сдвиги', () => {
    expect(resolveMotion(false).sheet.initial).toEqual({ y: '100%' })
    expect(resolveMotion(false).screen.initial).toEqual({ opacity: 0, x: 32 })
    expect(resolveMotion(false).backdrop.initial).toEqual({ opacity: 0 })
  })

  it('фон за шторкой уменьшается до 0.96', () => {
    expect(backdropScale).toBe(0.96)
  })

  it('при prefers-reduced-motion всё заменяется плавным появлением', () => {
    const m = resolveMotion(true)
    expect(m.press.whileTap).toEqual({})
    expect(m.screen).toEqual({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
    expect(m.sheet).toEqual(m.fade)
    expect(m.backdrop).toEqual(m.fade)
    expect(m.stageSlide).toEqual(m.fade)
    expect(m.cardReveal).toEqual(m.fade)
    expect(m.checkPop).toEqual(m.fade)
  })
})
