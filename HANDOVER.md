# HANDOVER.md — перенос Stride на другой компьютер

Правила агентов — в [AGENTS.md](AGENTS.md); архитектура — в
[docs/PROJECT_MAP.md](docs/PROJECT_MAP.md). Здесь — только перенос проекта.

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
Текущий запуск, зависимости и ограничения среды описаны в `replit.md`.
Исторические заметки и задачи сохранены в `docs/archive/agent-context/`;
актуальные назначенные задачи находятся в панели задач проекта.
Публикация выполняется только по прямому запросу владельца и по актуальной
инструкции проекта, не по старым командам из архивных журналов.
