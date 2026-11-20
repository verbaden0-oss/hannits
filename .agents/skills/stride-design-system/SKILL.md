---
name: stride-design-system
description: >-
  Use this skill when developing or reviewing UI screens, design tokens, animations, touch targets, and iOS 26 HIG components in Stride.
---

# Stride Design System Skill

Stride UI reflects native Apple iOS design aesthetics (iOS 26 HIG) with glassmorphism, spring physics, and large typography.

## Design Token Reference

- **CSS Tokens Location**: `src/design/tokens.css`
- **Tailwind Integration**: Tailwind v4 maps variables to classes.
- **Color Theming**: Uses CSS `light-dark()` driven by `color-scheme` attribute on `<html>`.
- **Rings**:
  - Habit Ring: Coral/Red (`--ring-habit`)
  - Skill Practice Ring: Emerald/Green (`--ring-skill`)
  - Reflection Ring: Sky/Cyan (`--ring-reflect`)

## Component Usage Guidelines

1. **Buttons & Tap Targets**:
   - Every interactive element MUST have a minimum tap target of **44×44 px**.
   - Use `src/design/components/Button.tsx` or apply `motion.ts` tap preset.
2. **Screens (`src/design/components/LargeTitle.tsx` / `Screen`)**:
   - Screen headers start with a large title that collapses gracefully on scroll.
3. **Sheets (`src/design/components/Sheet.tsx`)**:
   - Bottom sheets drag down to dismiss, backdrop scales down in the background.
4. **Animations (`src/design/motion.ts`)**:
   - Always import springs and transition variants from `motion.ts`:
     - `springDefault` (damping 30, stiffness 400)
     - `tapScale` (scale 0.96)
     - `sheetVariants`
5. **Localization (`src/content/ru.ts`)**:
   - No hardcoded strings in JSX. Always import Russian UI text from `src/content/ru.ts`.
6. **Mobile Viewport Testing**:
   - Standard testing width is **375 px**.
   - Check `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
