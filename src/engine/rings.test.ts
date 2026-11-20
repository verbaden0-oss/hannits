import { describe, expect, it } from 'vitest'
import { dayRings, ring, RING_START } from './rings'

describe('кольца дня (PLAN §5)', () => {
  it('пустой день: кольца серые и считаются закрытыми', () => {
    const r = ring(0, 0)
    expect(r.hasPlan).toBe(false)
    expect(r.complete).toBe(true)
  })

  it('эффект прогресса: старт с 8%', () => {
    const r = ring(3, 0)
    expect(r.ratio).toBe(RING_START)
    expect(r.complete).toBe(false)
    expect(r.hasPlan).toBe(true)
  })

  it('доля выполнения не меньше 8% и не больше 100%', () => {
    expect(ring(2, 1).ratio).toBe(0.5)
    expect(ring(2, 2).ratio).toBe(1)
    expect(ring(10, 2).ratio).toBe(0.2)
  })

  it('три кольца дня', () => {
    const day = dayRings({
      plannedHabits: 3,
      doneHabits: 1,
      plannedMinutes: 20,
      doneMinutes: 15,
      reflectionDone: false,
    })
    expect(day.red.ratio).toBeCloseTo(1 / 3)
    expect(day.green.ratio).toBe(0.75)
    expect(day.blue.complete).toBe(false)
    expect(day.blue.ratio).toBe(RING_START)
  })

  it('рефлексия вечером закрывает голубое кольцо', () => {
    const day = dayRings({
      plannedHabits: 0,
      doneHabits: 0,
      plannedMinutes: 0,
      doneMinutes: 0,
      reflectionDone: true,
    })
    expect(day.blue.complete).toBe(true)
    expect(day.blue.ratio).toBe(1)
    expect(day.red.hasPlan).toBe(false)
    expect(day.red.complete).toBe(true)
  })
})
