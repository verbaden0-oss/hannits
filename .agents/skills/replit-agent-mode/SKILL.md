---
name: replit-agent-mode
description: >-
  Use this skill for end-to-end autonomous full-stack development in the Replit Agent format: autonomous scoping, project scaffolding, background dev-server management, automatic UI/console verification via Playwright, and self-healing error resolution without asking trivial questions.
---

# Replit Agent Mode: Autonomous Full-Stack Development

This skill governs end-to-end autonomous software development in the exact pattern used by the Replit AI Agent. 

## Core Philosophy
1. **Never ask the user to do what the agent can do itself:** Never say "now open your browser", "run npm install", or "check if there are errors". Run the server, open the page with Playwright, read the logs, and verify visually.
2. **Self-Healing Loop:** If a dev server fails to start, a build fails, or the browser shows a white screen or console errors, automatically diagnose the stack trace, patch the code, and re-verify until it works cleanly.
3. **Evidence Over Assumptions:** A feature is only considered done when the live app has been loaded, console errors checked (0 errors), and a visual screenshot or network confirmation captured.

---

## The 6-Stage Autonomous Loop

### Phase 1: Scoping & Architecture
- When given a prompt to build an app or feature:
  - Formulate a clean technical specification (Stack, State, DB/Storage, UI components).
  - Decompose into actionable milestones.
  - Announce the architecture plan concisely to the user.

### Phase 2: Scaffolding & Dependencies
- Create directory structure and configuration files (`package.json`, `tsconfig.json`, `vite.config.ts`, etc.).
- Install required dependencies automatically using project package manager (`bun install` or `npm install`).
- Initialize environment variables (`.env`) with safe defaults.

### Phase 3: Background Dev Server Execution
- Start the development server using PowerShell non-blocking background jobs or `IsDaemon: true`:
  ```powershell
  # Example background dev server startup:
  Start-Process -FilePath "bun" -ArgumentList "run", "dev" -WindowStyle Hidden
  ```
- Wait for the port to become active and verify with HTTP ping (`curl -s -o /dev/null http://localhost:<port>`).

### Phase 4: Autonomous Verification (Playwright MCP)
- Open the live application in the headless browser using Playwright MCP:
  - `playwright__browser_navigate` to `http://localhost:<port>`
  - `playwright__browser_console_messages` to check for uncaught exceptions, React hydration errors, or missing assets.
  - `playwright__browser_take_screenshot` to confirm that the UI rendered properly and is not a blank screen.

### Phase 5: Self-Healing Loop
- **If build / runtime errors occur:**
  1. Inspect the stack trace from terminal output or browser console.
  2. Call `sequential-thinking` to locate root cause.
  3. Apply targeted patches with `edit_file`.
  4. Re-check the browser URL and console.
  5. Repeat until 0 uncaught errors remain.

### Phase 6: Final Presentation
- Present the final result to the user:
  - Direct local URL (e.g. `http://localhost:3000` or `5173`).
  - Summary of implemented components and features.
  - Embed the captured screenshot from the artifacts folder.
