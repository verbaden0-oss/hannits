# ObsidianWeb — План задач

## Статус: что готово

- [x] Серверная часть (Express, REST API, WebSocket sync)
- [x] Авторизация (JWT, cookie, rate-limit, пароль из ENV или UI)
- [x] CRUD заметок с конфликт-резолюцией (baseMtime)
- [x] Markdown-редактор (CodeMirror 6, Live Preview, виджеты)
- [x] Reading View (рендер Obsidian Markdown)
- [x] `[[Вики-ссылки]]`, обратные ссылки, обновление ссылок при переименовании
- [x] Дерево файлов, поиск (regex, case), глобальная замена
- [x] Граф связей (Canvas 2D, force-simulation, фильтры, color groups)
- [x] Бесконечная Canvas-доска (.canvas формат Obsidian)
- [x] Базы данных (.base YAML — таблицы, карточки, фильтры, формулы, группировка)
- [x] Daily Notes + календарь
- [x] Шаблоны заметок
- [x] Zettelkasten (уникальные заметки)
- [x] Слайды (презентации из заметок)
- [x] Audio Recorder
- [x] Note Composer (merge/extract)
- [x] Tasks Hub (агрегация задач)
- [x] Quick Capture (Web Share Target)
- [x] File Recovery + корзина
- [x] Workspaces (сохранение/загрузка рабочих пространств)
- [x] Мульти-панельный интерфейс (split panes, вкладки, история)
- [x] Properties View (глобальный + inline)
- [x] CSS-сниппеты, кастомные темы
- [x] Настраиваемые хоткеи (.obsidian/hotkeys.json)
- [x] Community plugins (чтение main.js/styles.css)
- [x] Mini-Publish (публичные ссылки с паролем и TTL)
- [x] Offline-first (IndexedDB кэш, очередь сохранений)
- [x] PWA (ServiceWorker, установка на телефон)
- [x] Мобильная версия (drawer, swipe, navbar, toolbar)
- [x] Акцентный цвет через color-mix()
- [x] corePlugins (вкл/выкл фичей в UI)
- [x] iOS PWA fix (viewport после клавиатуры)
- [x] Docker + docker-compose + Caddy
- [x] VPS auto-install скрипт
- [x] ZIP-экспорт vault

---

## Оставшиеся задачи

### Высокий приоритет

- [x] ~~**Применить патч `obsidian-fixes.patch`**~~ — уже применён к исходникам
  - corePlugins фильтрация, акцентный цвет через color-mix(), iOS PWA fix

- [ ] **Тесты**
  - В package.json есть `npm test`, но покрытие минимальное
  - Нужны: unit-тесты vaultService (CRUD, конфликты, переименование), markdown парсер, baseEngine
  - E2E тесты (Playwright): авторизация, создание/редактирование заметки, поиск, граф

- [ ] **Мобильная версия — полировка**
  - Тестирование на реальных устройствах (iPhone Safari, Android Chrome)
  - Canvas/Base на мобильных (сложный touch UI)
  - Свайп между вкладками
  - Улучшить производительность на слабых устройствах

### Средний приоритет

- [ ] **Интернационализация (i18n)**
  - Сейчас все строки hardcoded на русском
  - Вынести в файлы локализации, добавить EN

- [ ] **Поиск: оператор `tag:`, `path:`, `file:`**
  - README упоминает это, но нужно проверить полноту реализации в клиенте

- [ ] **Вложенные теги и наследование**
  - `#тег/подтег` — проверить корректность парсинга и фильтрации в графе/поиске

- [ ] **Drag & Drop между панелями**
  - Перетаскивание вкладок между split panes
  - Перетаскивание файлов из дерева в редактор (вставка ссылки)

- [ ] **Улучшение графа**
  - Кластеризация по папкам
  - Мини-карта
  - Экспорт графа в PNG/SVG

- [x] ~~**Mermaid диаграммы**~~ — рендер через `mermaid` библиотеку в Preview и PublicShareView
- [ ] **Excalidraw поддержка**
  - Базовая поддержка Excalidraw файлов (`.excalidraw.md`)

- [ ] **Obsidian URI (`obsidian://`)**
  - Обработка URL-схемы для интеграции с другими приложениями

- [ ] **Улучшение Canvas**
  - Мини-карта
  - Множественное выделение (rubber-band)
  - Copy-paste узлов
  - Zoom-to-fit

### Низкий приоритет

- [ ] **Версионирование заметок (git-подобное)**
  - Diff между версиями
  - Просмотр истории изменений конкретной заметки

- [ ] **Collaboration (многопользователь)**
  - Курсоры других пользователей в реальном времени
  - Operational Transform или CRDT для совместного редактирования

- [ ] **Plugins API**
  - Сейчас community plugins только читаются (main.js/styles.css)
  - Реализовать sandbox-исполнение плагинов
  - API-прослойка для плагинов (registerCommand, addRibbonIcon и т.д.)

- [ ] **Publish полноценный**
  - Статический сайт из vault (аналог Obsidian Publish)
  - Навигация, поиск, граф на публичном сайте

- [ ] **Импорт из других форматов**
  - Notion export → Obsidian MD
  - Evernote ENEX → MD
  - Logseq → Obsidian

- [ ] **Шифрование vault**
  - End-to-end encryption для заметок на сервере

---

## Баги для расследования

- [ ] Проверить работу WebSocket при нестабильном соединении (reconnect logic)
- [ ] Проверить кириллические имена файлов в загрузках (multer decode)
- [ ] Проверить `conflictCopy` при одновременном редактировании с двух устройств
- [ ] Убедиться что .obsidian/ папка не утекает через публичные ссылки

---

## Деплой

- [ ] CI/CD pipeline (GitHub Actions: build → test → docker push)
- [ ] Автоматические бэкапы vault на S3/B2
- [ ] Мониторинг (health endpoint уже есть, добавить Prometheus метрики)
- [ ] Let's Encrypt через Caddy — проверить на реальном домене
