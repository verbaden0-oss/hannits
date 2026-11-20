import { describe, expect, it } from 'vitest'
import { identityVotes, moodInsight } from './insights'

describe('выводы: настроение и голоса', () => {
  it('настроение выше в дни с выполненными привычками', () => {
    const days = [
      { mood: 5, ratio: 1 },
      { mood: 4, ratio: 0.9 },
      { mood: 5, ratio: 0.8 },
      { mood: 3, ratio: 0.2 },
      { mood: 3, ratio: 0.5 },
      { mood: 2, ratio: 0 },
    ]
    expect(moodInsight(days)).toEqual({ good: 14 / 3, rest: 8 / 3, diff: 2 })
  })

  it('мало данных или нет разницы — вывода нет', () => {
    expect(moodInsight([{ mood: 5, ratio: 1 }, { mood: 1, ratio: 0 }])).toBe(null)
    const flat = [1, 1, 1, 0, 0, 0].map((ratio) => ({ mood: 4, ratio }))
    expect(moodInsight(flat)).toBe(null)
  })

  it('голоса считаются по идентичности, пустые не считаются', () => {
    expect(identityVotes([{ identity: 'Я читаю' }, { identity: 'Я бегаю' }, { identity: 'Я читаю' }, { identity: null }, { identity: ' ' }])).toEqual([
      { identity: 'Я читаю', votes: 2 },
      { identity: 'Я бегаю', votes: 1 },
    ])
  })
})
