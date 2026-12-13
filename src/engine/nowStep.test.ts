import { describe, expect, it } from 'vitest'
import { nowStepReason, selectNowStep, type NowStepInput } from './nowStep'

const empty: NowStepInput = { hour: 12, habits: [], tasks: [], practice: [], reflectionDone: false }
const habit = (id: string, time: string | null, done = false) => ({ id, title: id, time, done })

describe('selectNowStep', () => {
  it('берёт самое раннее дело, время которого подошло', () => {
    const step = selectNowStep({ ...empty, habits: [habit('late', '18:00'), habit('early', '09:00')], tasks: [{ id: 't', title: 't', time: '08:30' }] })
    expect(step).toMatchObject({ kind: 'task', id: 't', at: '08:30', due: true })
  })

  it('дело без времени важнее того, чьё время не подошло', () => {
    expect(selectNowStep({ ...empty, habits: [habit('late', '18:00'), habit('any', null)] })).toMatchObject({ id: 'any', due: true })
  })

  it('если всё впереди — показывает следующий шаг', () => {
    expect(selectNowStep({ ...empty, habits: [habit('late', '18:00')] })).toMatchObject({ id: 'late', due: false })
  })

  it('неверное время считает отсутствующим', () => {
    expect(selectNowStep({ ...empty, habits: [habit('x', '25:00')] })).toMatchObject({ id: 'x', at: null, due: true })
  })

  it('вечером предлагает рефлексию, потом отдых; без планов молчит', () => {
    const done = { ...empty, hour: 20, habits: [habit('h', null, true)] }
    expect(selectNowStep(done)?.kind).toBe('reflection')
    expect(selectNowStep({ ...done, reflectionDone: true })?.kind).toBe('rest')
    expect(selectNowStep(empty)).toBeNull()
  })
})

describe('nowStepReason', () => {
  const step = { kind: 'habit' as const, id: 'h1', title: 'h1', at: null, due: true }

  it('совет показывает только у той же привычки', () => {
    expect(nowStepReason(step, ' text ', { kind: 'miniHabit', habitId: 'h1' })).toBe('text')
    expect(nowStepReason(step, 'text', { kind: 'miniHabit', habitId: 'h2' })).toBeNull()
    expect(nowStepReason(step, 'text', { kind: 'other', habitId: 'h1' })).toBeNull()
    expect(nowStepReason(step, null, { kind: 'miniHabit', habitId: 'h1' })).toBeNull()
  })
})
