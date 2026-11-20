---
name: stride-context-sync
description: >-
  Use this skill when starting or finishing any work on the Stride project to synchronize context, inspect active tasks in TASKS.md, check NOTES.md for recent agent handovers, and record a new handover log.
---

# Stride Context Synchronization Skill

This skill guides the agent through reading project history, maintaining continuity across agent shifts (Claude Code, Gemini, DeepSeek), and updating tracking artifacts.

## Starting a Session

1. **Read Core Tracking Artifacts**:
   - `NOTES.md`: Check the topmost entry under `## Журнал`. Identify what the previous agent completed, any pending questions under `## Вопросы к владельцу`, and open tasks.
   - `TASKS.md`: Scan the current development phase (Stage 1 to Stage 5). Locate tasks marked with `[ ]` (pending) or `[~]` (in progress).
   - `PLAN.md`: Review architectural decisions marked with `[решение]`.

2. **Select & Claim Task**:
   - Update `TASKS.md` from `[ ]` to `[~]` for the task being worked on.

## During Execution

- Follow strict layer isolation defined in `PLAN.md`:
  `src/screens/` -> `src/state/` -> `src/engine/` -> `src/db/`
- All text strings must come from `src/content/ru.ts`.
- Design tokens must come from `src/design/tokens.css` with `src/design/motion.ts` for animations.

## Ending a Session (Handover)

1. **Verify Code Quality**:
   - Run `bun run test` (must pass 100%).
   - Run `bun run build` (must compile clean with Vite and TypeScript).

2. **Update TASKS.md**:
   - Change task status to `[?]` (delivered, awaiting mobile/owner verification) or `[x]` (accepted).

3. **Append Journal Entry to NOTES.md**:
   - Insert at the top of `## Журнал`:
     ```markdown
     ### YYYY-MM-DD · <Agent Name> · <Task Number> — <Summary>
     - Сделано: <List of completed items>
     - [решение]: <Any architectural or product assumptions made>
     - Проверено: bun run test (X/X passing), bun run build clean
     - Осталось: <Actionable next steps for the next agent>
     ```
