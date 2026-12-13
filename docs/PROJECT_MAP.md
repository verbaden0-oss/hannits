# Карта проекта Stride

Актуально на 23 ноября 2026 года. Это краткий указатель по существующей
кодовой базе; правила и первоначальные архитектурные решения остаются в
`PLAN.md`; актуальная передача и список задач — в `NOTES.md` и `TASKS.md`.
Полные исторические журналы сохранены в
`docs/archive/agent-context/`.
Компактная машинно-сгенерированная опись крупных модулей и маршрутов:
[`AGENT_INDEX.md`](AGENT_INDEX.md); обновление — `bun scripts/dev_tools/gen_agent_map.ts --write`.
Для краткого списка файлов одной области используй, например,
`bun scripts/dev_tools/gen_agent_map.ts --area src/screens/today` — общий индекс
при этом не перезаписывается.

## С чего начать

| Что нужно изменить | Где искать |
| --- | --- |
| Запуск приложения и маршруты | `src/main.tsx`, затем `src/App.tsx` |
| Экран или сценарий | `src/screens/<область>/` |
| Состояние, загрузка и действия интерфейса | `src/state/` |
| Расчёт без React, базы и DOM | `src/engine/`; ИИ-логика — `src/engine/coach/` |
| Таблицы, типы, миграции и локальная база | `src/db/schema.ts`, `types.ts`, `migrations.ts` |
| Синхронизация с PocketBase | `src/db/changeTracking.ts`, `src/db/sync/`, `src/state/sync.ts` |
| Резервная копия | `src/db/backup.ts`, `src/state/backup.ts` |
| Цвета, анимации, общие компоненты | `src/design/tokens.css`, `src/design/motion.ts`, `src/design/components/` |
| Русские подписи и тексты | Фасад `src/content/ru.ts`, словари разделов `src/content/ru/` |
| PWA и service worker | `src/pwa.ts`, `vite.config.ts`, `public/` |
| Telegram и серверный вход API | `server/telegram/index.js`, HTTP-фасад `server/telegram/service.js`, обработчики `polling.js` и `reminders.js` |
| Текстовый Наставник в Telegram и безопасные команды | `server/telegram/linked-message.js`, `assistant-actions.js`, `callback-handler.js` |
| ИИ-Наставник на сервере | Фасад `server/coach/routes.js`; сценарии в `routes-line.js`, `routes-thought.js`, `routes-insights.js`, `routesP4-*.js`; провайдер и промпты — `deepseek.js`, `prompts.js` |
| Тесты и проверки | тесты рядом с модулями; браузерные/проектные проверки — `scripts/dev_tools/` |
| Canvas-макеты и прототипы | `artifacts/mockup-sandbox/` — не production-экраны приложения |

## Схема приложения

```mermaid
flowchart TD
  Browser["PWA в браузере"]
  Main["src/main.tsx"]
  App["src/App.tsx<br/>роуты, оболочка, переходы"]
  Screen["src/screens/<br/>экраны и сценарии"]
  State["src/state/<br/>Zustand: загрузка, состояние, команды"]
  Engine["src/engine/<br/>правила и вычисления"]
  DB["src/db/<br/>Dexie, типы, миграции"]
  Sync["src/db/sync/<br/>обмен с PocketBase"]
  PB["PocketBase на сервере"]
  Design["src/design/<br/>общий UI и токены"]
  Text["src/content/ru.ts + src/content/ru/<br/>тексты по разделам"]
  Coach["src/engine/coach/<br/>контекст, подсказки, мосты и проверки"]
  Client["src/db/coach.ts<br/>защищённые запросы Наставника"]
  Service["server/telegram/<br/>HTTP-сервис и авторизация"]
  Routes["server/coach/<br/>маршруты, ограничения, промпты"]
  LLM["DeepSeek API"]

  Browser --> Main --> App --> Screen
  Screen --> State
  Screen --> Engine
  Screen --> Design
  Screen --> Text
  State --> Engine
  State --> DB
  DB --> Sync --> PB
  State --> Coach --> Client --> Service --> Routes --> LLM
```

Основное правило: экран собирает интерфейс и вызывает действия состояния;
правила, которые можно проверить без React, размещаются в `engine`;
изменения записей и синхронизация идут через существующие хранилища и слой
`db`. Экраны уже используют отдельные чистые функции движка для простых
операций вроде текущей даты или фазы дыхания; не переносить в экран сложные
расчёты и не подключать его напрямую к Dexie, PocketBase или DeepSeek.

## Маршруты и вкладки

Маршруты определены в `src/App.tsx`, список нижних вкладок — в
`src/design/components/TabBar.tsx`.

```text
/today       Сегодня
/plan        План: задачи, цели, привычки, навыки (?tab=goals|habits|skills)
/chat        Чат с Наставником (средняя кнопка, открывается поверх вкладок)
/journal     Дневник
/recovery    Опора

/profile     Профиль и настройки
/progress    Прогресс, открывается из «Плана»
/habit/new   Создание привычки
/skill/new   Создание навыка
/skill/:id   Навык
/skill/:id/session  Сессия навыка
/sos         Быстрая помощь из Опоры
/onboarding  Первичная настройка
```

`/path` перенаправляет в «План»: с `?goal=` или `?habit=` открывает эту запись,
иначе раздел «Цели». `/skills` ведёт на `/plan?tab=skills`, `/plan/recovery` — на
`/recovery`.
Служебный компонент `Shell` показывает нижние вкладки и общие шторки
создания/чата. Экраны в `Stacked` работают как вложенные страницы с возвратом.

## Где искать функции

### Экранные области

- `screens/today/` — день, привычки, ближайшие действия и ежедневные подсказки.
- `screens/plan/` — вкладка «План»: лента дней (`DayStrip.tsx`), задачи и
  переключатель разделов. Раздел определяет `planSectionFromRoute` в
  `engine/agenda.ts` по адресу; редакторы и шторки — в соседних файлах.
- `screens/path/` — разделы «Цели», «Привычки», «Навыки» (`PathSections`), которые
  показывает «План». Отдельного экрана «Путь» больше нет.
- `screens/progress/` — показатели, наблюдения и история прогресса.
- `screens/journal/` — вкладка «Дневник» (`/journal`): записи, заготовки, поиск по
  тегам, настроение за две недели. Расчёты — `engine/journal.ts`, состояние и кэш
  последних 50 записей текущего аккаунта — `state/journal.ts`, запросы —
  `db/journal.ts`. Записи хранит сервер (`/coach/journal`), в `SYNCED_TABLES` их нет;
  в чат запись уходит только по кнопке «Обсудить с наставником».
- `screens/recovery/` — вкладка «Опора» (`/recovery`), кризисная карточка,
  практики, история и связанные шторки. `RecoveryScreen.tsx` остаётся владельцем
  состояния и действий; `RecoverySetupView.tsx` и секции `Recovery*Section.tsx`
  отвечают только за представление.
- `RecoveryScreenSheets.tsx` собирает модальные окна; `RecoveryTiles.tsx` —
  совместимый публичный вход для плиток, реализации разбиты на Core, Practice,
  History и Coping. `ThoughtRecordSheet.tsx` владеет шагами и действиями дневника,
  а `ThoughtRecordSteps.tsx` отображает содержимое шагов.
- `MotivationInterviewSheet.tsx` ведёт добровольный разбор в стиле MI; прогресс
  считает чистая функция `engine/motivationInterview.ts`. Сессии хранятся в
  `recoveryPlan` и синхронизируются вместе с ним.
- Состояние и личные данные «Опоры» — в модулях `state/` и `db/`.
- `screens/today/NowCard.tsx` — карточка «Сейчас»: один следующий шаг, выбирает
  `engine/nowStep.ts`. `AgentDeskCard.tsx` показывает вопросы и предложения
  Наставника: правила — `engine/coach/agentDesk.ts`, состояние — `state/coachAgent.ts`.
- `screens/chat/`, `screens/today/CoachChatSheet.tsx` — вход в чат и оболочка
  диалога с Наставником. Ответ дописывает `state/chatRun.ts`, даже если чат закрыт.
  Память и карта КПТ открываются только по `/chat?open=formulation` и источникам.
- `screens/profile/`, `screens/builder-habit/`, `screens/builder-skill/`,
  `screens/skills/`, `screens/session/` — настройки, конструкторы, карточка
  навыка и его сессия.
- `screens/recovery/MoodTracker.tsx` — отметки настроения, энергии и стресса с недельным обзором; данные находятся в синхронизируемой таблице `reflections`.

### Данные и синхронизация

`src/db/schema.ts` — единственное место регистрации таблиц и версий схемы.
Изменения синхронизации отслеживает `src/db/changeTracking.ts`; список
`SYNCED_TABLES` в нём — фактический allowlist того, что отправляется на сервер.
Клиент синхронизации и слияние находятся в `src/db/sync/`.
Записи `reflections` синхронизируют настроение, энергию, стресс и заметку.

Личные записи (`PRIVATE_TABLES`: `recoveryPlan`, `lapseReviews`, `thoughtRecords`,
`urgesLog`, `caseFormulation`, `therapySessions`) входят в `SYNCED_TABLES`, как и в
рабочей версии: после входа в аккаунт они уходят на сервер. Это расходится с
правилом `.agents/memory/private-recovery-backups.md`, где нужно отдельное согласие
владельца: получить его до выкладки этой сборки. При входе в другой аккаунт личные
записи переносятся только по согласию, при выходе интерфейс предупреждает о
неотправленном. Личная часть JSON-копии остаётся.

### ИИ-Наставник

- `src/engine/coach/chatContext.ts` — ограниченная структурированная сводка.
- `src/engine/coach/bridges.ts` — совместимый фасад прежнего API.
  `src/engine/coach/bridges/` разделяет типы, выбор чипов/действий и проверку
  предложений/заметок памяти.
- `src/state/coach.ts`, `coachAi.ts`, `coachMemory.ts`,
  `coachTileAdvice.ts`, `bridgeExecutor.ts` — состояние, настройки, память,
  запрос совета для плитки и безопасное применение предложений.
- `src/db/coach.ts` — сетевой клиент.
- MI включается только для явного сообщения `[МИ-сессия`; текущие ответы
  отправляются чату после отдельного нажатия пользователя.
- `server/telegram/service.js` — HTTP-фасад Telegram API и сборка сервиса.
  `linked-message.js` обрабатывает текстовые команды и обращения к Наставнику,
  `callback-handler.js` — кнопки и Undo, `polling.js` — получение обновлений,
  `reminders.js` — доставку Telegram/Web Push, `errors.js` — публичный список
  кодов ошибок. Фабрика по-прежнему возвращает `handle`, `pollUpdates` и
  `runNotifications`.
- `server/telegram/service.js` проверяет вход и передаёт `/coach/*` в
  `server/coach/routes.js`. Этот фасад сохраняет dispatch и старые URL;
  `routes-conversation.js` собирает `routes-line.js` и `routes-thought.js`,
  `routes-insights.js` — аналитику/события, а `routesP4.js` агрегирует
  `routesP4-chat.js`, `routesP4-support.js` и `routesP4-monthly.js`.
  Промпты и провайдер — `prompts.js` и `deepseek.js`.
- `server/telegram/assistant.js` собирает ограниченный контекст без личных
  записей восстановления и обслуживает `/today`, `/help` и команды действий.
  `assistant-actions.js` применяет только явные разрешённые команды задач/привычек
  с проверкой актуальности и кнопкой отмены; чат приложения Telegram не
  перенаправляет, голосовые команды не включены.
- В приложении изменения через ИИ сохраняют подтверждение пользователя.
  В Telegram немедленно исполняются только ясные прямые команды из личного
  чата, с allowlist-проверкой и Undo; свободный дневник не добавлять в контекст.

## Структура и следующие кандидаты на разделение

Уже разделены движок мостов Наставника, русские словари, экранная область
«Опора», а также серверные семейства маршрутов Наставника и Telegram.
`src/content/ru.ts` остаётся публичным фасадом: прежние импорты
`ru`, `formatDate` и `formatDecimal` продолжают работать; новые тексты лежат
в `src/content/ru/`. Проверка размера помогает найти кандидатов, но сама по
себе не является причиной переписывать модуль.

| Приоритет | Текущий узел | Возможное разделение | Что важно сохранить |
| --- | --- | --- | --- |
| 1 | `src/screens/today/index.tsx`, `plan/index.tsx`, `path/index.tsx` | Выделить крупные видимые секции в локальные компоненты | Родитель экрана оставляет выбор даты/состояния и команды; извлекать только при ясной границе ответственности |
| 2 | `src/state/coach.ts`, `coachAi.ts` | Выделять чистые сборщики и отдельные сценарии, если появится ясная граница | Не разрывать подписки Zustand, кэш и жизненный цикл запроса; сохранять единый контракт Наставника |
Следующие кандидаты — крупные секции основных экранов. Состояние Zustand
лучше менять отдельными задачами: там важно не нарушить подписки и кэш.
Не создавать `utils/` или `helpers/` как свалку; размещать код рядом с его
областью и владельцем состояния.

## Проверки после будущей декомпозиции

1. Сравнить экспортируемые типы/функции до и после; старые импорты по возможности
   оставить работающими через фасад.
2. Запустить `bun run test`, `bun run build` и
   `bun scripts/dev_tools/audit_stride.ts --summary`.
3. Для экранных извлечений — `bun run test:ui` и проверка светлой/тёмной темы,
   узкой ширины и крупного текста.
4. Для синхронизации, приватной копии и Наставника — соответствующие
   integration/server-тесты; пользовательские данные не использовать.
5. Менять по одной области за раз; не менять одновременно названия API,
   схему базы и расположение модулей.

## Быстрый порядок чтения для агента

1. `NOTES.md` — только последняя передача; архив открывать по конкретной задаче.
2. `TASKS.md` и панель задач — текущие задачи; старый backlog — в архиве.
3. Этот файл — архитектура; `AGENT_INDEX.md` — крупные модули и маршруты.
4. `rg -n "название функции или текста" src server` — найти точную реализацию.
5. Перед правкой пройти по импорту от экрана к `state`, `engine` и `db`;
   проверять `SYNCED_TABLES` для любого изменения границ отправки данных.
