import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'

describe('DeepSeek Coach AI Server Bridge (#100)', () => {
  it('passes all server checks: SQLite storage, limits, circuit breaker, scrubbing, validation and logging', () => {
    const output = execFileSync('bun', ['server/coach/check-coach.js'], { encoding: 'utf8', timeout: 30_000 })
    expect(output).toContain('PASS: Все серверные тесты Наставника успешно пройдены!')
  })
})
