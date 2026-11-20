import { describe, expect, it } from 'vitest'
import { burnoutRisk, checkGoal } from './goal'

describe('чек-лист цели навыка', () => {
  it('полная цель проходит все проверки', () => {
    expect(checkGoal('сыграть 3 песни целиком под метроном')).toEqual({ action: true, measure: true, detail: true })
  })

  it('без действия и меры', () => {
    const r = checkGoal('гитара')
    expect(r.action).toBe(false)
    expect(r.measure).toBe(false)
    expect(r.detail).toBe(false)
  })

  it('мера словами', () => {
    expect(checkGoal('говорить десять минут без пауз').measure).toBe(true)
  })

  it('возвратный глагол считается действием', () => {
    expect(checkGoal('объясниться на английском').action).toBe(true)
  })

  it('выгорание: 7 часов в неделю и больше', () => {
    expect(burnoutRisk(60, 7)).toBe(true)
    expect(burnoutRisk(30, 5)).toBe(false)
  })
})
