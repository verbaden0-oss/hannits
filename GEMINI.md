# GEMINI.md — Stride для Gemini

**Полные правила проекта — в [CLAUDE.md](CLAUDE.md); они обязательны и для Gemini.** Здесь — короткая выжимка.

## Протокол
1. Прочитать `PLAN.md`, `TASKS.md`, верх `NOTES.md`; взять задачу `[ ]` или продолжить `[~]`, перевести в `[~]`.
2. Не ломать решения с пометкой `[решение]` в `PLAN.md` и `NOTES.md`.
3. Перед сдачей: `bun scripts/dev_tools/audit_stride.ts` (0 ошибок), `bun run test`, `bun run build`; общий гейт — `bun scripts/dev_tools/eval_gate.ts`; интерфейс — проверка на 375 px в светлой и тёмной темах.
4. Коммит `#№ описание`, статус в `TASKS.md` (`[?]`/`[x]`), запись сверху `## Журнал` в `NOTES.md`:
   `### ГГГГ-ММ-ДД · Gemini · <задача> — <суть>` + «Сделано / Проверено / [решение] / Осталось».

## Границы
- Слои: `src/screens` → `src/state` → `src/engine` → `src/db`. Экраны не считают и не ходят в базу; движок — чистые функции (дата и `rng` аргументами).
- TypeScript `strict`, без `any` и `@ts-ignore`.
- Тексты — только `src/content/ru.ts`; цвета/размеры — токены `src/design/tokens.css`; анимации — `src/design/motion.ts`; касание ≥ 44 px; ширина 375 px; светлая и тёмная темы.
- Сервер: соседний проект «Стоп-Протокол» (`:8000`, `ccpptt.duckdns.org`) не трогать. Деплой — `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1`, только по просьбе владельца.
