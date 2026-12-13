import { expect, it } from 'vitest'
import { createSerialQueue } from './serialQueue'

it('выполняет действия по очереди и не застревает после ошибки', async () => {
  const run = createSerialQueue()
  const log: string[] = []
  const first = run(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
    log.push('first')
    throw new Error('boom')
  })
  const second = run(async () => {
    log.push('second')
    return 2
  })
  await expect(first).rejects.toThrow('boom')
  expect(await second).toBe(2)
  expect(log).toEqual(['first', 'second'])
})
