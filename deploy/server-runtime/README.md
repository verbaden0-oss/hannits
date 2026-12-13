# Запуск служб на сервере

Копия скриптов и служб с VPS на 13.12.2026. Нужна, чтобы восстановить сервер. Паролей здесь нет.

| Папка | Куда на сервере |
|---|---|
| `stride-brain/` | `/opt/stride-brain/` (рядом нужны `stride-brain.js` и `bin/bun`) |
| `mcp/` | `/srv/stride/mcp/` (рядом нужен `stride-mcp.js`) |
| `systemd/` | `/etc/systemd/system/` |

Сборка программ: `bun run build:mcp`, `build:brain`, `build:bridge` из `package.json`.

## Отличия от файлов на сервере

- `stride-brain/publish-loop.sh` берёт идентификатор владельца из `COACH_NOTES_OWNER_ID`
  в `/srv/stride/telegram/telegram.env`; на сервере он записан прямо в скрипте.
- В `stride-brain/tasks/rules.md` обобщены личные примеры.

Эти изменённые версии на сервере ещё не запускались. Не заменяйте ими рабочие файлы без проверки.

## Чего здесь нет

Создаются или восстанавливаются отдельно: `telegram.env`, `coach.env`, `bridge.env`,
`/opt/obsidian/.env`, `/etc/stride-brain/deepseek.key`, базы данных, хранилища заметок,
системные пользователи `stride-brain`, `stride-bridge`, `stride-pb`, `stride-telegram`.
