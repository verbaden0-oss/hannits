# ObsidianWeb — Личная база знаний (Web + PWA + VPS 24/7)

Полностью автономный веб-аналог Obsidian (Markdown Live Preview, `[[вики-ссылки]]`, Обратные ссылки, Граф связей, Бесконечный Canvas 1.0, Базы данных `.base`, YAML Properties, Палитра команд `Ctrl+P`, Быстрый переход `Ctrl+O`, Поиск `tag:`/`path:`/`file:`, Daily Notes, Шаблоны, CSS-сниппеты, PWA для телефона и синхронизация в реальном времени по WebSocket).

Все файлы хранятся на диске как стандартные `.md`, `.canvas` и `.base` — их можно в любой момент открыть и обычным десктопным Obsidian!

**[Карта проекта](<PROJECT_MAP.md>)** — куда идти за конкретным изменением, как заметка проходит от редактора до диска, где лежат данные и как проверить результат.

## Локальный запуск (Windows / Linux)

```bash
npm run build
npm start
# Откройте http://localhost:3456
```

## Запуск на вашем VPS 24/7 (за 2 минуты)

1. Скопируйте папку `ObsidianWeb` на ваш Linux VPS (Ubuntu/Debian):
   ```bash
   scp -r D:\ObsidianWeb root@YOUR_VPS_IP:/opt/obsidian-web
   ssh root@YOUR_VPS_IP
   cd /opt/obsidian-web
   ```
2. Запустите скрипт установки:
   ```bash
   chmod +x deploy/install-vps.sh
   ./deploy/install-vps.sh
   ```
   Скрипт установит Docker, сгенерирует `AUTH_SECRET`, спросит пароль доступа (`APP_PASSWORD`) и запустит контейнер в фоне (`restart: unless-stopped`).
3. Для HTTPS по домену (нужно также для установки PWA на iPhone/Android):
   - Укажите свой домен в `deploy/Caddyfile`.
   - Раскомментируйте секцию `caddy:` в `docker-compose.yml` и выполните `docker compose up -d`.
4. **Бэкап данных:** все ваши заметки лежат на VPS в папке `/opt/obsidian-web/vaults`. Также в любой момент можно скачать `.zip` архив прямо из интерфейса: **Настройки → VPS и Бэкап → Скачать весь Vault (.zip)**.
