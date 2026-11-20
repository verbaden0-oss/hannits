# HANDOVER.md — перенос Stride на другой компьютер

Правила работы и команды — в [CLAUDE.md](CLAUDE.md). Здесь — только как поднять проект с нуля.

## 1. Что нужно
- **Bun** 1.4+ (`powershell -c "irm bun.sh/install.ps1 | iex"`).
- **Git** (на текущем ПК — портативный MinGit в `%LOCALAPPDATA%\Programs\MinGit`).
- **Python 3** — для `scripts/verify_live.py`.
- Для деплоя: SSH-ключ `~/.ssh/stop_protocol_deploy`.

## 2. Перенос
Проще всего — скопировать папку проекта целиком без `node_modules` и `dist` (или клонировать репозиторий, если появится удалённый). История изменений — в Git (`git log`).

## 3. Запуск
```powershell
bun install
bun run test                          # все тесты зелёные (сейчас 100)
bun run build
bun scripts/dev_tools/audit_stride.ts # архитектурный аудит
bun run dev                           # http://localhost:5173
```

## 4. Состояние
Этапы 1–4 готовы, идёт этап 5 (полировка по аудиту `docs/audit/2026-11-17.md`). Актуальные задачи — `TASKS.md`, последние события — верх `NOTES.md`.
Деплой: `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1` → `https://hannits.duckdns.org`.
