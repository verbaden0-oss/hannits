import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'

describe('private Telegram delivery history', () => {
  it('isolates real SQLite history by authenticated user and preserves delivery outcomes', () => {
    const output = execFileSync('bun', ['server/telegram/check-history.js'], { encoding: 'utf8', timeout: 20_000 })
    expect(output).toContain('PASS:')
  })
})
