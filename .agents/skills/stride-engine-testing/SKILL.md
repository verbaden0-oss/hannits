---
name: stride-engine-testing
description: >-
  Use this skill when writing, modifying, or debugging Stride engine logic or unit tests with Vitest and Bun.
---

# Stride Engine Testing Skill

The Stride engine (`src/engine/`) houses all business and behavioral psychology rules (streaks, freezes, level progressions, SRS intervals, ring closures, and random reward scheduling). All engine functions are strictly pure and deterministic.

## Engine Principles

1. **Pure Functions Only**:
   - Never call `Date.now()`, `new Date()`, or `Math.random()` inside `src/engine/`.
   - Pass `today: string` (in `YYYY-MM-DD` format) explicitly.
   - Pass pseudo-random generators `rng: () => number` explicitly.
2. **Date Semantics**:
   - Local date format `YYYY-MM-DD`.
   - Weeks start on Monday (`1` = Monday, ..., `7` = Sunday).
   - Date difference must be DST-safe (use UTC noon components or date string splitting).

## Running Tests

```powershell
# Run all tests
bun run test

# Run a single test file
bun run vitest run src/engine/streak.test.ts

# Run with coverage/watch
bun run vitest --watch
```

## Adding New Tests

Always place unit tests alongside the code under test (`<module>.test.ts`).
Example template:
```typescript
import { describe, it, expect } from 'vitest';
import { calculateStreak } from './streak';

describe('calculateStreak', () => {
  it('freezes once per week without resetting streak', () => {
    const history = [
      { date: '2026-11-10', status: 'done' },
      { date: '2026-11-11', status: 'freeze' },
      { date: '2026-11-12', status: 'done' },
    ];
    const result = calculateStreak(history, '2026-11-12');
    expect(result.currentStreak).toBe(2);
    expect(result.freezesUsedThisWeek).toBe(1);
  });
});
```
