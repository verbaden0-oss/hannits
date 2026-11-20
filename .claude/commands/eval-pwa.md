# /eval-pwa — гейт качества и проверка интерфейса

1. Автоматическая часть:
   ```powershell
   bun scripts/dev_tools/eval_gate.ts $ARGUMENTS
   ```
   Ступени: `audit` → `unit` → `build` → `pwa` (манифест, размеры иконок, мета-теги, precache service worker) → `live` (маршруты, заголовки, соседний сервис, совпадение сборки с сайтом). Отчёт — `scripts/dev_tools/.out/eval-report.json`. Флаги: `--no-live`, `--skip-build`, `--only=…`, `--strict`.
2. Интерфейс — **во встроенной панели браузера** по скиллу `ios-pwa-verification`: 375×812, светлая и тёмная темы, `dom-audit.js` на каждом экране (горизонтальный скролл, касания ≥ 44, таб-бар), консоль без ошибок, service worker и precache на `preview`.
   Headless-браузеры (Playwright, Lighthouse) на этом ПК не запускать — падают с системным окном.
3. Итог: таблица ступеней ✓/✗ + список нарушений интерфейса `экран · что · файл:строка` + что не проверено (iPhone, настоящий офлайн).
