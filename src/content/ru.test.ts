import { describe, expect, it } from 'vitest'
import { formatDate, formatDecimal, ru } from './ru'

describe('тексты интерфейса', () => {
  it('контракт без идентичности не подставляет подсказку поля', () => {
    const text = ru.onboarding.contractText(null, 'Растяжка — 2 минуты', null)
    expect(text).toBe('Я обещаю себе: растяжка — 2 минуты. Даже в плохой день — хотя бы мини-версию.')
    expect(text).not.toContain('…')
  })

  it('контракт с идентичностью и якорем, без двойной точки', () => {
    const text = ru.onboarding.contractText('Я человек, который читает.', 'Прочитать 1 страницу', 'После утреннего кофе')
    expect(text).toBe(
      'Я человек, который читает. Я обещаю себе: после утреннего кофе — прочитать 1 страницу. Даже в плохой день — хотя бы мини-версию.',
    )
  })

  it('дата по-русски, год — только если не текущий', () => {
    expect(formatDate('2026-11-16', 2026)).toBe('16 ноября')
    expect(formatDate('2025-01-03', 2026)).toBe('3 января 2025')
  })

  it('дробь с запятой', () => {
    expect(formatDecimal(7)).toBe('7,0')
    expect(formatDecimal(7.25)).toMatch(/^7,[23]$/)
  })

  it('склонения', () => {
    expect(ru.common.minutes(1)).toBe('1 минута')
    expect(ru.common.minutes(3)).toBe('3 минуты')
    expect(ru.common.minutes(11)).toBe('11 минут')
    expect(ru.common.minutes(21)).toBe('21 минута')
    expect(ru.skill.xp(50)).toBe('50 XP')
    // Напоминание говорит языком плана из конструктора (аудит 2, Y1).
    expect(ru.reminders.habitBody('5 минут', 'После утреннего кофе', 'подкаст')).toBe('5 минут — после утреннего кофе. Разрешаю себе: подкаст')
    expect(ru.reminders.habitBody('5 минут', null, null)).toBe('5 минут')
    expect(ru.reminders.dailyBody(2, 1, 5)).toBe('Сегодня ждут: 2 привычки, 1 практика, 5 карточек. Хватит и мини-версии.')
    expect(ru.reminders.dailyBody(0, 0, 3)).toBe('Сегодня ждут: 3 карточки.')
    expect(ru.progress.votes(21)).toBe('21 голос')
    expect(ru.progress.moodInsight('0,8', true)).toContain('выше на 0,8')
    expect(ru.progress.achievementToast('Первый шаг')).toBe('Достижение: Первый шаг')
  })
})
