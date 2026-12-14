import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Reflection } from '../../db/types'
import { today } from '../../engine/dates'
import type { RecoveryView } from '../../state/planView'
import { RecoveryHero, type RecoveryHeroProps } from './RecoveryHero'

const mockedReflections = vi.hoisted(() => ({ current: [] as Reflection[] }))
vi.mock('../../state/profile', () => ({
  useProfileStore: (selector: (s: { reflections: Reflection[]; recordReflection: () => Promise<void> }) => unknown) =>
    selector({ reflections: mockedReflections.current, recordReflection: async () => undefined }),
}))
vi.mock('../../design/components/Sheet', () => ({ Sheet: () => null }))

const noop = () => undefined
const resilience = (cleanDays: number, totalDays: number, ratioPct: number): RecoveryView['resilience'] => ({
  cleanDays,
  totalDays,
  ratioPct,
  cumulativeSaved: null,
  hasLapseHistory: cleanDays < totalDays,
})
const render = (props: Partial<RecoveryHeroProps>) =>
  renderToStaticMarkup(
    <RecoveryHero resilience={null} onOpenSos={noop} onRecordUrge={noop} {...props} />,
  )

describe('RecoveryHero', () => {
  it('shows the days and the share of resilience on the ring', () => {
    const html = render({ resilience: resilience(45, 47, 95.7) })
    expect(html).toContain('aria-label="Устойчивость: 45 из 47 дн. (95.7%)"')
    expect(html).toContain('из 47 дн.')
    expect(html).toContain('95,7%')
    expect(html).toContain('data-marker')
  })

  it('never prints a zero result: without a start date it explains how to begin', () => {
    const html = render({ resilience: resilience(0, 0, 100) })
    expect(html).toContain('Здесь будут твои дни')
    expect(html).toContain('дату отказа от игры')
    expect(html).not.toMatch(/\d%<|NaN|из 0/)
  })

  it('stays calm on a first day with a lapse', () => {
    const html = render({ resilience: resilience(0, 1, 0) })
    expect(html).toContain('Начало пути')
    expect(html).not.toMatch(/>0<|0%</)
  })

  it('keeps every action of the old SOS tile', () => {
    const html = render({ supportName: 'Анна', supportPhone: '+380000000000', onOpenSettings: noop })
    expect(html).toContain('aria-label="SOS · Серфинг тяги.')
    expect(html).toContain('Записать тягу')
    expect(html).toContain('Позвонить · Анна')
    expect(html).toContain('Настроить')
  })

  it.each([null, resilience(0, 0, 100), resilience(45, 47, 95.7)])('puts help, the call and a compact check-in before the log with %j', (value) => {
    const html = render({ resilience: value, supportName: 'Анна', supportPhone: '+380000000000' })
    expect(html).toMatch(/SOS · Серфинг тяги.*Позвонить · Анна.*Самочувствие.*Как ты сегодня\?.*Отметить.*Записать тягу/s)
    expect(html).not.toContain('Последние 7 дней')
    expect(html).not.toContain('recovery-mood-history')
    if (value) expect(html.indexOf('Как ты сегодня?')).toBeLessThan(html.indexOf('role="img"'))
  })

  it('keeps today visible and folds history behind its named disclosure', () => {
    mockedReflections.current = [{ date: today(), mood: 4, energy: 3, stress: 2, note: null }]
    try {
      const html = render({ supportPhone: '+380000000000' })
      expect(html).toContain('Позвонить · +380000000000')
      expect(html).toContain('Сегодня · Хорошо')
      expect(html).toContain('Изменить')
      expect(html).toContain('aria-label="Показать записи (1)"')
      expect(html).toContain('aria-expanded="false"')
      expect(html).not.toContain('Последние 7 дней')
    } finally {
      mockedReflections.current = []
    }
  })

  it('offers no call without a contact and no ring while the plan is off', () => {
    const html = render({ supportName: 'Анна' })
    expect(html).not.toContain('Позвонить')
    expect(html).not.toContain('role="img"')
  })
})
