---
name: stride-ui-polish
description: >-
  Use this skill when auditing, redesigning, or polishing ugly UI screens, components, layouts, or transitions in Stride to match Apple iOS 26 HIG aesthetics.
---

# Stride UI Polish & Aesthetics Skill

This skill turns generic or rough web UI into an Apple iOS-grade native mobile experience.

## The iOS 26 HIG Aesthetics Checklist

Whenever asked to fix an "ugly", "clunky", or "unpolished" screen:

### 1. Typography & Hierarchy
- [ ] **Large Title (`LargeTitle.tsx`)**: The screen starts with a bold headline (34pt equivalent) that collapses into the navigation bar on scroll.
- [ ] **Subtitle / Caption Contrast**: Secondary text uses `var(--color-text-secondary)` — never pure gray `#888`.
- [ ] **No Wall of Text**: Split long instructions into chips, step wizard cards, or tooltips with the `ⓘ` icon.

### 2. Glassmorphism & Depth
- [ ] **Surface Tokens**: Cards use `var(--color-card)` with subtle border `var(--color-separator)`.
- [ ] **Blur Effects**: Floating bars (TabBar, Sticky Headers, Sheets) must use `backdrop-blur-md` / `backdrop-blur-xl`.
- [ ] **Rounded Corners**: 
  - Standard cards: `rounded-2xl` (16px) or `rounded-3xl` (24px).
  - Chips & pills: `rounded-full`.
  - Buttons: `rounded-xl` or `rounded-2xl`.

### 3. Tactile Feedback & Micro-interactions
- [ ] **Tap Scaling**: Every clickable card or button uses `tapScale` (`whileTap={{ scale: 0.96 }}`) from `src/design/motion.ts`.
- [ ] **Haptics**: Important actions (completing a habit, closing a ring, switching tabs) trigger `hapticFeedback()` from `src/design/haptics.ts`.
- [ ] **Spring Dynamics**: Use spring physics (`damping: 30, stiffness: 400`) instead of flat `ease-in-out` transitions.

### 4. Layout & Mobile Ergonomics
- [ ] **Screen Width**: Must look perfectly balanced at **375 px** width without awkward line wraps or overflow.
- [ ] **Safe Areas**: Top and bottom padding respects `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- [ ] **Touch Target**: Hitbox >= 44×44 px even if the visual icon is smaller (use padding).
- [ ] **Thumb Zone**: Primary actions (e.g. "Далее", "Сохранить") pinned to the bottom thumb-friendly zone.

### 5. Color Harmony & Dark Mode
- [ ] Always test both light and dark themes. Text must never vanish or become unreadable against dark backgrounds.
- [ ] Use ring accent colors strictly:
  - Habit: Coral/Red
  - Skill practice: Emerald/Green
  - Reflection: Sky/Cyan
