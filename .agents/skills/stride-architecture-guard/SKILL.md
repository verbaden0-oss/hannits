---
name: stride-architecture-guard
description: >-
  Use this skill when adding new features, state stores, or DB schemas in Stride to ensure layer isolation and architectural consistency.
---

# Stride Architecture Guard Skill

This skill enforces architectural boundaries and guarantees that future features do not introduce coupling or violate project constraints.

## Architecture Checklist

When inspecting or creating PRs/commits:

- [ ] **No Direct DB Access in UI**:
  - `grep -r "db\." src/screens` must return 0 results.
  - Screens must only dispatch methods via Zustand stores in `src/state/`.
- [ ] **Engine Isolation**:
  - No `import` from `react`, `react-dom`, `dexie`, or `src/state` inside `src/engine/`.
  - No calls to `Date.now()`, `Math.random()`, or `window` in `src/engine/`.
- [ ] **TypeScript Strictness**:
  - No `any` type definitions.
  - No `@ts-ignore` or `@ts-nocheck` comments.
- [ ] **Design Token Compliance**:
  - No inline hex color strings (`#...`) in `src/screens/`.
  - All colors reference design tokens.
- [ ] **No Inline Text**:
  - All user-facing Russian text must be defined in `src/content/ru.ts`.
- [ ] **Test Coverage**:
  - Any new engine calculation must have a corresponding `*.test.ts` file.
  - `bun run test` must execute and pass completely.
