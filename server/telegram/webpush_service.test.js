import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'

describe('Stage 0 (#98) webpush and service checks', () => {
  it('passes health check, endpoint validation, 404/410 handling and env merging', () => {
    const output = execFileSync('bun', ['server/telegram/check-webpush.js'], { encoding: 'utf8', timeout: 20_000 })
    expect(output).toContain('PASS: webpush service checks passed')
  })
})
