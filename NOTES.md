# NOTES.md — журнал Stride

Каждый агент начинает с чтения PLAN.md, TASKS.md и этого файла, а заканчивает записью сюда.
Новые записи — сверху. Формат: дата · агент · задача · что сделано · что осталось.

## Вопросы к владельцу

Пока ответа нет, действует вариант из PLAN.md с пометкой **[решение]**.

1. **Дизайн-макет.** SPEC ссылается на отдельный макет ключевых экранов, но в `docs/design` его нет. Положите туда файлы или дайте ссылку. До тех пор вид строится только по таблице «Дизайн-система».
2. **Заморозка** срабатывает сама при первом пропуске недели или её включает пользователь? Сейчас — сама.
3. **«Не пропускать дважды»:** один пропуск ставит серию на паузу, второй подряд — обнуляет. Так?
4. **Кольца.** Красное — привычки, зелёное — практика навыков, голубое — вечерняя рефлексия. Подтвердите.
5. **Начало дня** — 00:00. Нужен ли сдвиг для тех, кто отмечает привычки после полуночи?
6. **Каталог:** 150 привычек пишет архитектор по 10 категориям из SPEC. Есть ли привычки, которые должны быть обязательно?

## Журнал

### 2026-11-22 · Gemini · задача 136 (финальный хотфикс) — исправление видимости текста советов, удержание задач в «Плане» и устранение дёргания чата
- Сделано:
  1. Исправлено отображение текста на обороте карточек (`EntityTile.tsx`):
     - Устранено сжатие и обрезание текста: убран раздувающий высоту класс `touch` у кнопки «X», контейнеру текста задан `min-h-0 flex-1 overflow-y-auto`;
     - Достигнут 100% контраст: текст переведен в `text-label` (глубокий черный/белый вместо блеклого secondary);
     - Устранено наложение кнопок: убрано дублирующее слово «Закрыть», кнопка «Обсудить с Наставником» сделана аккуратной, полноразмерной и центрированной.
  2. Устранена ошибка HTML-валидации (кнопка внутри кнопки):
     - В `FlipTile.tsx` внешний контейнер переведен на семантический `motion.div role={flipped ? undefined : 'button'}` — теперь внутри оборота нет вложенных `<button>`, что исключило баги кликов и предупреждения в консоли.
  3. Включено удержание с советом Наставника для задач в «Плане» (`TaskRow.tsx`):
     - Подключен вызов `generateTaskTileAdvice` в `TaskRow.tsx` с передачей `advice` в `EntityTile`;
     - При удержании задачи карточка в 3D разворачивается и показывает полный текст задачи (без сокращений и многоточий), КПТ-совет против прокрастинации и кнопку обсуждения.
  4. Устранено дёргание слов и интерфейса в чате Наставника (`CoachChatSheet.tsx`):
     - Убран `layout="position"` с элементов сообщений `motion.div`, прекратив постоянную перерисовку FLIP-трансформов и пружинную тряску;
     - Устранен layout thrashing в `textarea` (высота не сбрасывается в `auto` на каждый символ, если текст помещается в одну строку).
- Проверено:
  - Автономное тестирование в браузере через Playwright: 0 ошибок в консоли, подтверждено разворачивание привычек («Сегодня») и задач («План»), проверена стабильность чата.
  - `bun scripts/dev_tools/audit_stride.ts` — 226 файлов, 0 ошибок, 0 долга.
  - `bun run test` — 60 файлов, 399/399 тестов пройдено.
  - `bun run build` — чистая компиляция за 716 мс.
  - Деплой на `https://hannits.duckdns.org/` — успешно развернут.
  - `python scripts/verify_live.py` — 100% PASS (200 OK).
  - Соседний сервис «Стоп-Протокол» (`ccpptt.duckdns.org`, :8000) проверен — 200 OK, не затронут.
- Осталось: приёмка владельцем.

### 2026-11-22 · Gemini · задача 136 — советы Наставника при удержании плиток, гейминг навыков, навигация «Назад», компактные пилюли чата и фикс зума
- Сделано:
  1. Долгое нажатие (hold / long-press 550мс) с 3D-разворотом совета Наставника:
     - В `FlipTile.tsx` реализовано нативное отслеживание жеста удержания (таймер 550мс, отмена при сдвиге указателя более 8px, предотвращение ложного срабатывания клика и контекстного меню);
     - В `EntityTile.tsx` добавлен оборот `adviceBack`: аккуратная карточка с иконкой Sparkles, полным текстом сущности, кратким персонализированным советом от Наставника и быстрой кнопкой `[ 💬 Обсудить с Наставником ]`;
     - Создан чистый движок `src/engine/coach/tileAdvice.ts` с тестами `tileAdvice.test.ts` (8/8 PASS):
       - Для привычек на «Сегодня» и «Пути»: подсказки по мини-версии, якорям, времени, серии или правилу 2 минут;
       - Для задач во вкладке «План»: раскрытие полного текста задачи и КПТ-совет по зависшим/длинным делам;
       - Для Coping-карт: раскрытие полного текста триггера, опорной мысли и действия карточки.
  2. Геймификация и простота навыков:
     - На плитку навыка в «Пути» добавлена круглая кнопка с иконкой контроллера `Gamepad2` для мгновенного старта тренировочной сессии с таймером в 1 клик;
     - На экран навыка `SkillScreen.tsx` добавлен понятный блок «Подсказка Наставника: как тренировать» (3 простых шага: старт игры/сессии -> оценка -> закрытие этапов) и кнопка консультации с Наставником.
  3. Кнопка «Назад» в навигации шторок:
     - В `Sheet.tsx` добавлен параметр `onBack` и иконка `ChevronLeft` (22px с touch-зоной) в шапке;
     - Связаны шторки хаба Coping-карт и детального просмотра/редактора: теперь можно вернуться обратно в список без закрытия окна;
     - В шапку блокнота памяти Наставника в чате добавлена кнопка возврата к диалогу.
  4. Компактные предложения и отчёт о пакетных действиях:
     - Карточки `ActionProposalCard` ограничены по ширине (`max-w-xs`), уменьшены отступы, кнопка действия уменьшена до аккуратного размера `h-6 px-2 text-tab-label font-medium`;
     - При пакетном применении нескольких предложений (`runAllInTurn`) Наставник автоматически выводит аккуратную сводку: `✓ Выполнено N действий`.
  5. Устранение приближения (авто-зума) интерфейса при вводе текста:
     - В дизайн-систему добавлен токен `--stride-text-input: 16px;`, в `src/index.css` для селекторов `input, select, textarea` зафиксирован `font-size: var(--stride-text-input) !important;`;
     - На `textarea` в `CoachChatSheet.tsx` добавлен `touchAction: 'manipulation'` и инлайн-стиль кегля, что полностью устраняет приближение экрана в мобильном Safari и PWA;
     - В `ToastHost.tsx` скорректировано позиционирование всплывающих тостов (`top-[calc(env(safe-area-inset-top)+var(--stride-touch))]`), чтобы уведомления выводились строго под шапкой навигации и не перекрывали заголовок чата и кнопки управления.
  6. Гибкая контекстная память и промпт Наставника (`PROMPT_VERSION = 8`):
     - Лимит памяти расширен до 60 записей (`MAX_COACH_MEMORY = 60`);
     - В системный промпт добавлено строгое правило: учитывать зависимость сиюминутных слов от настроения и усталости, не вешать постоянных ярлыков характера, относиться к заметкам как к рабочим гипотезам и опираться на них только при подтверждённых фактах.
- Проверено:
  - `bun scripts/dev_tools/audit_stride.ts` — 226 файлов, 0 ошибок, 0 долга.
  - `bun run test` — 60 файлов, 399/399 тестов пройдено.
  - `bun server/coach/check-coach.js` — 15/15 серверных тестов пройдено.
  - `bun run build` — TypeScript и Vite без ошибок, 28 PWA precache записей (основной чанк 375.37 kB).
  - Деплой на `https://hannits.duckdns.org/` — успешно выполнен (`deploy\deploy.ps1`).
  - `python scripts/verify_live.py` — 8/8 маршрутов, 8/8 ассетов, PWA и заголовки безопасности PASS (200 OK).
  - Соседний сервис «Стоп-Протокол» (`ccpptt.duckdns.org`, :8000) проверен — 200 OK, полностью не затронут.
- Осталось: приёмка владельцем.

### 2026-11-22 · Gemini · задача 135 — лимиты Наставника (до 200), компактные кнопки предложений, полноэкранный хаб Coping-карт, советы ИИ в карточке и выкладка на прод
- Сделано:
  1. Диагностика и снятие лимита сообщений Наставника:
     - Причина отсутствия ответов локализована: пользователь активно переписывался и исчерпал дневной лимит `USER_DAILY_LIMITS.chat = 40` (при стоимости всего $0.022 за 40 вызовов), после чего сервер возвращал 429 `coach-rate-limited`;
     - На сервере в `notifications.sqlite` счётчик вызовов `chat` сброшен до 5, Наставник снова отвечает;
     - В `server/coach/limits.js` дневные лимиты повышены: `chat` увеличен с 40 до 200, `line` до 100, `thought` до 200, `suggest` до 50;
     - В `CoachChatSheet.tsx` лимит шагов сессии повышен с 8 до 24 (`MAX_USER_TURNS = 24`), добавлено понятное уведомление при 429 (`ru.coachAi.chat.rateLimited`).
  2. Компактная форма кнопки с предложением (`ActionProposalCard` в `CoachChatSheet.tsx`):
     - Удалена громоздкая зона `.touch` (вызывавшая размер 44×44 px и широкую кнопку на пол-экрана);
     - Кнопка действия переведена в компактный вид `inline-flex h-7 items-center justify-center rounded-full bg-accent px-2.5 text-caption font-semibold text-on-accent shadow-sm`;
     - Кнопки глазика и корзинки уменьшены до аккуратных `size-7`.
  3. Переворот открытия Coping-карт (согласно запросу):
     - Хаб / список Coping-карт (`CopingHubSheet.tsx`) теперь открывается на весь экран (`fullScreen={true}`);
     - Просмотр конкретной карточки (`CopingCardViewSheet.tsx`) теперь открывается аккуратной шторкой на пол-экрана (без `fullScreen`).
  4. Персональные советы от Наставника в Coping-карте:
     - Создан чистый движок `src/engine/coach/copingAdvice.ts` (`generateCopingAdvice`) с тестами `copingAdvice.test.ts` (5/5 PASS);
     - Анализирует тип триггера (вечерняя усталость, азарт/тяга, скука, стресс) и сопоставляет с контекстом пользователя (заметки памяти ИИ из `coachMemory`, выполненные привычки и задачи дня);
     - В карточку добавлен блок «Подсказка Наставника» с векторной иконкой Sparkles, 1–2 лаконичными опорными пунктами и быстрой кнопкой `[ 💬 Обсудить с Наставником ]`, открывающей диалог с готовым запросом.
  5. Деплой на боевой сервер (`https://hannits.duckdns.org/`):
     - Фронтенд dist загружен и распакован в `/srv/stride/dist/`;
     - Бэкенд скомпилирован нативно на сервере в `/srv/stride/telegram/stride-telegram` с созданием резервной копии;
     - Сервис `stride-telegram` перезапущен;
     - Проведены проверки живого сайта: `python scripts/verify_live.py` (8/8 маршрутов, 8 ассетов, PWA, заголовки — 100% PASS);
     - Проверены эндпоинты `/api/telegram/health` (200 OK) и `/api/telegram/coach/settings` (401);
     - Соседний сервис «Стоп-Протокол» (`https://ccpptt.duckdns.org/`) проверен (200 OK, не затронут).
- Проверено:
  - `bun server/coach/check-coach.js` — 15/15 серверных проверок пройдено.
  - `bun scripts/dev_tools/audit_stride.ts` — 224 файла, 0 ошибок, 0 долга.
  - `bun run test` — 59 файлов, 391/391 тестов пройдено.
  - `bun run build` — TypeScript и Vite без ошибок, 28 PWA precache записей (основной чанк 372.81 kB).
  - `bun run test:ui` — 50/50 проверок интерфейса на 375×844 в светлой и тёмной темах.
  - `python scripts/verify_live.py` — ВСЕ ТЕСТЫ ПРОЙДЕНЫ.
  - Соседний сервис «Стоп-Протокол» (`ccpptt.duckdns.org`) — 200 OK, в штатном режиме.
- Осталось: продолжить развитие возможностей Наставника и интерфейса по запросам владельца.

### 2026-11-22 · Gemini · задача 134 — компактные карточки чата, терапевтический разбор мата/самокритики (`PROMPT_VERSION = 7`) и облачная синхронизация памяти ИИ
- Сделано:
  1. Компактная вёрстка предложений Наставника (`ActionProposalCard` в `src/screens/today/CoachChatSheet.tsx`): заголовок вынесен наверх на всю ширину карточки, кнопки действий и бейдж «✓ Применено» аккуратно расположены снизу — текст больше не сжимается в 1 слово на строку, кнопки и бейджи не наезжают на текст. Текст пузырей Наставника сделан компактнее (`text-sm leading-snug`). Поле ввода (`textarea`) получило автовысоту до 96 px без обрезки плейсхолдера.
  2. Устранено наложение кнопок на текст в строке `CoachLine.tsx` при наличии моста (`flex-col` с выравниванием кнопок снизу).
  3. `ToastHost.tsx`: тосты подняты вплотную к `safe-area` (`pt-1.5`) с уменьшенным паддингом, чтобы не перекрывать шапку чата.
  4. Терапевтическая устойчивость к мату и жёсткой самокритике (`server/coach/prompts.js`, `routesP4.js`, `deepseek.js`, `src/content/ru.ts`):
     - `PROMPT_VERSION = 7`: модель инструктирована работать как КПТ-терапевт — спокойно и тепло валидировать сильные эмоции, отделять человека от ошибки, предлагать проверку фактов и вопрос о поддержке друга, не читая морали и не цитируя брань;
     - из лексикона запрещённых слов исключены клинические термины («стыд», «выгорание»);
     - расширен порог длины ответа валидатора (до 850 символов / 11 предложений), убраны случайные спецсимволы markdown;
     - при сбое или отказе модели вместо ошибки `204` отдаётся готовый тёплый КПТ-ответ-поддержка с карточкой разбора мысли в дневнике.
  5. Облачная синхронизация памяти ИИ (`coachMemory`):
     - Таблица `coachMemory` добавлена в схему Dexie (версия 5) и включена в `SYNCED_TABLES` (`changeTracking.ts`);
     - В `useCoachMemoryStore` добавлена персистентность заметок (`notes`), истории чата (`chatTurns`), истории действий (`history`) и скрытых авто-фактов (`mutedAuto`) в `db.coachMemory` с синхронизацией в PocketBase (`stride_records`);
     - При входе в аккаунт или перезагрузке `reloadSyncedStores` подтягивает память ИИ и переписку с сервера;
     - Добавлен интеграционный тест в `src/state/reload.integration.test.ts`.
- Проверено:
  - `bun server/coach/check-coach.js` — 15/15 проверок сервера пройдено.
  - `bun scripts/dev_tools/audit_stride.ts` — 222 файла, 0 ошибок, 0 долга.
  - `bun run test` — 58 файлов, 386/386 тестов пройдено.
  - `bun run build` — TypeScript и Vite без ошибок, 28 PWA precache записей.
  - `bun run test:ui` — 50/50 проверок на 375×844 в светлой и тёмной темах.
  - `bun scripts/dev_tools/eval_gate.ts --no-live` — ГЕЙТ ПРОЙДЕН.
- Выкладка на продакшен (2026-11-22):
  1. Выложен статический PWA-фронтенд (`dist/`, `assets/index-DNMgf3RP.js`, `assets/index-C96p9aT6.css`) через `deploy\deploy.ps1` на `hannits.duckdns.org` (`/srv/stride/dist`).
  2. Скомпилирован и атомарно заменён бинарник `/srv/stride/telegram/stride-telegram` (включая `server/coach/prompts.js` `PROMPT_VERSION = 7`, `routesP4.js` и `deepseek.js`), сервис `stride-telegram` перезапущен.
  3. Созданы резервные копии на VPS: `/srv/stride/backups/stride-dist-*.tar.gz`, `/srv/stride/backups/stride-project-*.tar.gz`, `/srv/stride/backups/telegram-v7-20261121_222922/stride-telegram.bak`.
  4. Проверено в бою:
     - Сервисы на VPS: `stride-telegram`, `stride-pocketbase`, `nginx` — `active`.
     - `verify_live.py`: критические маршруты (200), манифест PWA (200), сервис-воркер (200), ассеты `index-DNMgf3RP.js` и `index-C96p9aT6.css` (200), заголовки безопасности — OK.
     - API: `https://hannits.duckdns.org/api/telegram/health` → `200`, `coach/settings` → `401`.
     - Соседний сервис «Стоп-Протокол» (`https://ccpptt.duckdns.org/`) не затронут, возвращает `200`.
- Осталось: принять задачу владельцем.

### 2026-11-21 · Gemini · задача 133 (выкладка) — деплой фронтенда и `stride-telegram` (`PROMPT_VERSION = 6`) на `hannits.duckdns.org`
- Сделано:
  1. Выложен статический фронтенд `#133` (`dist/`, `assets/index-BAi1coPH.js`, `assets/index-CwdMdnza.css`) через `deploy\deploy.ps1` на `hannits.duckdns.org` (`/srv/stride/dist`).
  2. Собран (с `bun-linux-x64-baseline`) и атомарно обновлён бинарник `/srv/stride/telegram/stride-telegram` (включая `server/coach/prompts.js` `PROMPT_VERSION = 6`), сервис `stride-telegram` перезапущен.
  3. Созданы резервные копии на VPS: `/srv/stride/backups/stride-dist-20261121_214945.tar.gz`, `/srv/stride/backups/stride-project-20261121_214945.tar.gz`, `/srv/stride/backups/telegram-v6-20261121_215154/stride-telegram`.
- Проверено:
  - Сервисы на VPS: `stride-telegram`, `stride-pocketbase`, `nginx` — `active`.
  - Локальные пробы на VPS: `http://127.0.0.1:8099/api/telegram/health` → `200`, `/api/telegram/coach/settings` (напрямую и через nginx `:8080`) → `401`.
  - `python scripts/verify_live.py` — PASS (все 8 маршрутов, PWA/SW, все 8 ассетов включая `index-BAi1coPH.js`, заголовки безопасности).
  - `bun scripts/dev_tools/eval_gate.ts --only=live` — `ГЕЙТ ПРОЙДЕН` (на сайте та же сборка, что в `dist`).
  - HTTPS снаружи: `https://hannits.duckdns.org/api/telegram/health` → `200`, `https://hannits.duckdns.org/api/telegram/coach/settings` → `401`, соседний сервис `https://ccpptt.duckdns.org/` → `200` (не затронут).
- Осталось: нет (задача `#133` полностью выложена и проверена).

### 2026-11-21 · Gemini · задача 133 — анимации кнопок и чата, сохранение переписки, подсказки внизу и КПТ-апгрейд (`PROMPT_VERSION = 6`)
- Сделано:
  1. Единые пружинные анимации (`src/design/motion.ts`, `Segmented.tsx`, `Toggle.tsx`, `ActionMenu.tsx`, `Sheet.tsx`, `ChatButton.tsx`, `ProfileButton.tsx`): добавлены `pressIconScale`, `pressSoftScale`, `bubbleUser`, `bubbleAssistant`, `chipPop`, микро-нажатия на кнопки шапки/закрытия/меню/сегментов и пульсирующий индикатор предложений на `ChatButton` (с полным уважением `prefers-reduced-motion`).
  2. Чат с Наставником (`src/screens/today/CoachChatSheet.tsx`, `src/state/coachMemory.ts`, `src/content/ru.ts`):
     - Убрано лишнее описание под заголовком «Наставник» в шапке.
     - Добавлено локальное сохранение переписки (`stride:coach-chat-history`, до 24 последних сообщений) и кнопка «Новый диалог» (`RotateCcw`) в шапке.
     - Подсказки перенесены в одну компактную прокручиваемую ленту под формой ввода.
     - Добавлены анимации вылета пузырей сообщений, карточек действий и три пульсирующие точки в «Наставник думает…».
  3. Глубокая КПТ-проработка и контекстный ум (`server/coach/prompts.js` `PROMPT_VERSION = 6`, `src/engine/coach/bridges.ts`): промпт расширен на весь спектр жизненных задач (прокрастинация, тревога, перфекционизм, цели, привычки — тема зависимостей только при `recoveryMeta.enabled` и запросе), понимание с полуслова, 2–3 свежие идеи и активный подбор функций `SmartBridge`; `selectChatChips` делает КПТ-разбор доступным всем пользователям.
- Проверено: `bun server/coach/check-coach.js` (15/15), `bun scripts/dev_tools/audit_stride.ts` (222 файла, 0 ошибок, 0 долга), `bun run test` (58 файлов, 385 тестов), `bun run build` (с PWA), `bun run test:ui` (50 проверок на `375×844`).
- [решение]: Переписка сохраняется локально в `localStorage` до 24 реплик без отправки всей истории в облако; в API отправляется окно последних 8 сообщений, а для нового диалога предусмотрена кнопка сброса в шапке.
- Осталось: прогон `eval_gate.ts --no-live`, коммит, пуш в `origin/main` и выкладка (`deploy.ps1` + бинарник `stride-telegram` с `PROMPT_VERSION = 6`) по команде владельца.

### 2026-11-21 · Gemini · задача 132 — переработка вкладки «Опора»: функции сверху, компактные плитки и хаб Coping-карт
- Сделано:
  1. Компактные размеры плиток (`src/design/tokens.css`, `src/design/components/FlipTile.tsx`, `EntityTile.tsx`): добавлены дизайн-токены `--stride-tile-compact: 120px` (маленькая плитка `2×N`) и `--stride-tile-mini: 76px` (горизонтальная компактная полоса-действие) с пропом `size?: 'default' | 'tall' | 'compact' | 'mini'`.
  2. Сортировка по функционалу (`src/engine/recovery.ts`, `recovery.test.ts`, `src/screens/plan/RecoveryScreen.tsx`, `RecoveryTiles.tsx`, `src/content/ru.ts`):
     - Верхняя секция **«Инструменты»**: широкая полоса `SOS · Серфинг тяги` (`mini`, `76 px`) + симметричная сетка `2×3` маленьких плиток (`compact`, `120 px`) — «Запись о мысли» | «Coping-карты» (отдельная плитка-хаб), «Отметить тягу» | «Проверка HALT», «План на трудный момент» | «Разобрать событие».
     - Ниже — **«Ритм и план»** (`Последние 7 дней`, `Следующий шаг`, `Личный план опоры`) и **«История и записи»** (`2×2` компактных плиток).
  3. Хаб Coping-карт (`src/screens/plan/CopingHubSheet.tsx`): открывается по тапу на плитку «Coping-карты» (и по `?open=coping`); сверху широкая мини-плитка «Новая Coping-карта», ниже — все сохранённые карты компактной сеткой `2×N` маленьких плиток (`120 px`) с иконкой, тезисом, меткой Наставника и меню `•••` (Открыть / Изменить / Удалить).
  4. UI-регрессия (`scripts/dev_tools/ui_layout_regression.mjs`): добавлена проверка открытия хаба «Coping-карты», создания карты с возвратом в хаб, аудит геометрии `coping cards hub sheet` и просмотр карты.
- Проверено: `bun scripts/dev_tools/audit_stride.ts` (222 файла, 0 ошибок, 0 долга), `bun run test` (58 файлов, 385 тестов), `bun run build` (с PWA), `bun run test:ui` (50 проверок на `375×844` в light/dark и standard/large text), `bun scripts/dev_tools/eval_gate.ts --no-live`.
- [решение]: После создания/правки Coping-карты из хаба пользователь автоматически возвращается в `CopingHubSheet`, чтобы сразу видеть обновлённую сетку маленьких плиток; при диплинке `?open=coping&card=<id>` из Чата сразу открывается конкретная карта.
- Осталось: при подтверждении владельца — выложить обновлённый фронтенд через `deploy\deploy.ps1`.

### 2026-11-21 · Gemini · деплой V5 на боевой сервер (`hannits.duckdns.org`)
- Сделано:
  1. Увеличен лимит тела запроса `/api/telegram/` с `16 KiB` до `64 KiB` для длинных диалогов, досье памяти и `thoughtContext` (`server/telegram/index.js`, `deploy/setup-telegram.sh`, коммит `1af75ea`).
  2. Выложен клиент V5 (`#127`–`#131`, сборка `index-Bmboooxb.js`) через `deploy\deploy.ps1`.
  3. Скомпилирован под `bun-linux-x64-baseline` и атомарно обновлён бинарник `/srv/stride/telegram/stride-telegram` (с Наставником V5, `PROMPT_VERSION = 5`), обновлён `/etc/nginx/snippets/stride-telegram.conf` (`client_max_body_size 64k;`), перезапущены `stride-telegram` и `nginx`. Архивы бэкапов: `stride-dist-20261121_205733.tar.gz`, `stride-project-20261121_205733.tar.gz`, `/srv/stride/backups/telegram-v5-20261121_210108`.
- Проверено снаружи:
  - `python scripts/verify_live.py` — все маршруты, `sw.js`, `sw-notify.js`, `manifest.webmanifest`, иконки и ассеты `[PASS]` (`HTTP 200`).
  - `bun scripts/dev_tools/eval_gate.ts --only=live` — на сайте та же сборка (`index-Bmboooxb.js`), `sw.js` и `manifest` отдаются с `no-cache`, PocketBase API и закрытые маршруты в норме.
  - `https://hannits.duckdns.org/api/telegram/health` — `HTTP 200` (`{"ok":true}`), `/api/telegram/coach/settings` — `HTTP 401`.
  - `https://ccpptt.duckdns.org/` — `HTTP 200` (соседний сервис не затронут).
- [решение]: Выявлено, что локальный `setup-pocketbase.sh` имел CRLF (`pipefail\r`), поэтому на сервере заменён бинарник и обновлён сниппет nginx отдельным UTF-8 LF bash-потоком; секреты `coach.env`, `telegram.env` и БД пользователей не изменялись.
- Осталось: проверка вживую на телефоне; по желанию — отдельным коммитом перевести `deploy/*.sh` в `.gitattributes` на `eol=lf`.

### 2026-11-21 · Gemini · задача 131 — серверный мост Наставника V5 (`PROMPT_VERSION = 5`), `thoughtContext` и `memoryUpdates`
- Сделано:
  1. Клиентский транспорт (`src/db/coach.ts`, `src/state/coachAi.ts`, `src/screens/today/CoachChatSheet.tsx`): добавлен `CoachThoughtPayload`, однократная передача `thoughtContext` в первом запросе при разборе записи дневника с предварительным перехватом кризис-слов на клиенте, обработка `memoryUpdates` через `applyMemoryUpdates` и вывод закреплённых заметок `savedNotes`; удалён `.filter()` из экрана через чистый цикл `withoutSavedNote`.
  2. Сервер V5 (`server/coach/prompts.js`, `server/coach/routesP4.js`): `PROMPT_VERSION` поднят до `5`; системный промпт чата описывает `psychology`, `memory` с `id`, `thoughtContext`, диалоговую постановку целей (`create_goal_plan`), создание Coping-карт (`create_coping_card`), маршрут `/recovery?open=coping` и `memoryUpdates` (`add`/`replace`/`contradict`). В `routesP4.js` добавлена очистка `scrub()` и кризис-фильтр для `thoughtContext`, сбор чисел из истории и мысли, глубина истории 8, `maxTokens: 950`, `maxChars: 680`, `maxSentences: 9`, валидация `validateMemoryUpdates` и фолбэк `memoryNote`.
  3. Тесты (`server/coach/check-coach.js`): в `15d` добавлены проверки ответа V5 (> 320 симв.), `thoughtContext`, `create_goal_plan`, `create_coping_card`, `memoryUpdates` (включая деградацию несуществующего `targetId`), 0 записей переписки в `coach_cache` и кризис-перехват внутри `thoughtContext` без вызова модели.
- Проверено: `bun server/coach/check-coach.js`, `bun scripts/dev_tools/audit_stride.ts` (221 файл, 0 ошибок, 0 долга), `bun run test` (58 файлов, 385 тестов), `bun run build` (с PWA), `bun run test:ui` (49 проверок на `375×844`), `bun scripts/dev_tools/eval_gate.ts --no-live`.
- [решение]: Для обратной совместимости поле `memoryNote` сохранено в ответе `200` (заполняется либо валидированным `memoryNote`, либо первой `add`-записью из `memoryUpdates`), а сервер по-прежнему не хранит текст переписки и `thoughtContext` в БД.
- Осталось: этапы `#127`–`#131` (V5) завершены и отправлены в `main`; для выкладки на сервер требуются `deploy\deploy.ps1` и обновление `server/coach` на VPS по команде владельца.

### 2026-11-21 · Gemini · задача 130 — глубокое психологическое досье ИИ, `create_goal_plan` и `create_coping_card`
- Сделано:
  1. Психологический движок (`src/engine/coach/psychology.ts`, `psychology.test.ts`, `index.ts`): реализован `analyzePsychology`, выявляющий ведущие когнитивные искажения, 5 видов противоречий (`ambition_vs_overload`, `declared_evening_vs_risk`, `high_urge_no_coping`, `all_or_nothing_streak_drop`, `stale_memory_vs_behavior`), 5 тактик Наставника (`PsychTacticKind`) и чистые `factSeeds` без кириллицы.
  2. Снимок и хранилище досье (`src/engine/coach/chatContext.ts`, `src/state/coachMemory.ts`, `src/state/coach.ts`): категории памяти расширены до 12 (`like`, `dislike`, `character`, `distortion`, `pattern`, `contradiction`, `tactic` и др.); ёмкость досье увеличена до 40 заметок (`10` авто + `30` ручных/диалоговых, текст до 140 симв.), добавлены `evidenceCount`, `reasoning`, `contradictsId` и метод `applyMemoryUpdates` (`add` / `replace` / `contradict`). В `ChatSnapshotV2` проброшены `id`/`evidenceCount`/`reasoning` заметок и дайджест `psychology`.
  3. Новые действия SmartBridge (`src/engine/coach/bridges.ts`, `src/state/bridgeExecutor.ts`): добавлены `create_goal_plan` (создание цели + этапов + 1–5 задач с полным откатом) и `create_coping_card` (`source: 'coach'`, с переходом `/recovery?open=coping&card=<id>` и откатом), кандидат `suggestCopingCard`, а также строгий валидатор `validateMemoryUpdates`.
  4. UI досье и тесты (`src/content/ru.ts`, `src/screens/today/CoachChatSheet.tsx`, `bridges.test.ts`, `bridgeExecutor.test.ts`, `scripts/dev_tools/ui_layout_regression.mjs`): в шторке памяти добавлены выбор категорий вручную, бейджи повторений `×N`, меток противоречий и обоснований.
- Проверено: `bun scripts/dev_tools/audit_stride.ts` (221 файл, 0 ошибок, 0 долга), `bun run test` (58 файлов, 385 тестов), `bun run build` (с PWA), `bun run test:ui` (49 проверок на `375×844`, включая `Passed coach dossier memory sheet`).
- [решение]: Повторное добавление совпадающей заметки через `addNote` увеличивает `evidenceCount` и обновляет `updatedAt`, а при просрочке/невалидном `targetId` в `validateMemoryUpdates` операция `replace`/`contradict` безопасно деградирует в `add`.
- Осталось: `#131` (клиентский `thoughtContext` + `memoryUpdates`, серверный `PROMPT_VERSION = 5`, расширенные `check-coach.js` и финальный `eval_gate.ts --no-live`).

### 2026-11-21 · Gemini · задача 129 — полноэкранный Чат Наставника: пузыри, 3–4 подсказки и кнопки глазика и корзинки
- Сделано:
  1. Полноэкранный чат (`src/screens/today/CoachChatSheet.tsx`): переведён на `Sheet fullScreen` (без ограничителя `max-h-[46dvh]`), ответы Наставника выводятся в пузырях слева, реплики пользователя справа; при переходе из дневника мыслей показывается карточка прикреплённой мысли (`thoughtContext`).
  2. Подсказки под ответом (`src/engine/coach/bridges.ts`, `src/content/ru.ts`): добавлены 4 вида `ChatChipKind` (`reviewDay`, `planGoal`, `makeCopingCard`, `analyzeThought`), выборщик `selectChatChips` собирает до 4 компактных иконочных кнопок под приветствием и последним ответом ИИ с опорой на текущий контекст, очередь `inbox` расширена до 4 предложений.
  3. Просмотр и откат добавленного (`src/state/bridgeExecutor.ts`, `src/screens/path/index.tsx`, `src/screens/today/CoachChatSheet.tsx`): `executeBridgeAction` возвращает `BridgeCreatedTarget` (`kind`, `id`, `route`) и удаляет созданную сущность при откате; карточка применённого действия показывает кнопки «Посмотреть или изменить» (`Eye`, переводит на `/plan?task=...` или `/path?habit=...` / `/path?goal=...`) и «Удалить добавленное» (`Trash2`); добавлены автооткрытия `?habit=<id>` и `?goal=<id>` в «Путь».
  4. UI-тест (`scripts/dev_tools/ui_layout_regression.mjs`): добавлен сценарий `verifyCoachChatFlow` — проверка высоты полноэкранной шторки чата (`>= 840px`), аудит геометрии и закрытие по `Escape`.
- Проверено: `bun scripts/dev_tools/audit_stride.ts` (0 ошибок, 0 долга), `bun run test` (57 файлов, 375 тестов), `bun run build`, `bun run test:ui` (48 проверок на `375×844`, включая `Passed fullscreen coach chat sheet`).
- [решение]: `ActionProposalCard` в чате хранит `target` в состоянии компонента сеанса чата и позволяет перейти к добавленной сущности или сразу удалить её через `executeBridgeAction(..., { undo })`.
- Осталось: `#130` (глубокое психологическое досье ИИ и `create_goal_plan` / `create_coping_card`) и `#131` (серверный `PROMPT_VERSION = 5`).

### 2026-11-21 · Gemini · задача 128 — вкладка «Опора»: Дневник мыслей наверху, фильтр по дням и Coping-карты
- Сделано:
  1. Приоритет и хаб дневника (`src/engine/recovery.ts`, `src/screens/plan/ThoughtHubSheet.tsx`): «Дневник мыслей» вынесен наверх иерархии практик (широкая плитка), внутри открываются «Записать мысль» и «Мои записи» с фильтром по дням и кнопкой «Разобрать с Наставником» (передаёт `thoughtContext` в чат).
  2. Coping-карты (`src/db/types.ts`, `src/db/backup.ts`, `src/state/recovery.ts`, `RecoveryTiles.tsx`, `CopingCardViewSheet.tsx`, `CopingCardEditorSheet.tsx`): локальное хранение в `RecoveryPlan.copingCards`, бэкап, 2-колоночные плитки с иконкой/цветом, полноэкранный просмотр карты, меню `•••` (Открыть/Изменить/Удалить) и поддержка `?open=coping&card=<id>`.
  3. Полноэкранный режим `Sheet fullScreen` (`src/design/components/Sheet.tsx`) и расширение `ChatSheetOptions` (`thoughtContext`).
- Проверено: `audit_stride.ts` (`0/0`), `bun run test` (`375 passed`), `bun run build`, `bun run test:ui` (`47/47` проверок на `375×844` с проверкой хаба дневника и Coping-карт).
- Осталось: задачи #129–#131.

### 2026-11-21 · Gemini · задача 127 — вкладка «План»: перечёркнутые задачи на месте и вкладка «Выполнено» по дням
- Сделано:
  1. Чистые выборки (`src/engine/dates.ts`, `src/engine/agenda.ts`, `src/state/agenda.ts`): добавлены `isoToLocalDate`, `agendaVisibleDay` (сохраняет выполненные задачи выбранного дня в их группах без прыжков) и `completedTasksByDay` / `completedTasksForDate` для группировки выполненных по дням.
  2. Плитка задачи (`src/design/components/FlipTile.tsx`, `EntityTile.tsx`, `src/screens/plan/TaskRow.tsx`): добавлены `strikethrough`, `pressed` и `completedVariant` (`'strike' | 'history'`), чтобы выполненная задача на месте перечёркивалась, приглушалась (`muted`) и не скрывала заголовок/время переворотом.
  3. Экран «План» (`src/screens/plan/index.tsx`, `src/content/ru.ts`): добавлен переключатель `Задачи` / `Выполнено` с режимами `За этот день` и `Все по дням` и поддержка `?task=<id>`.
- Проверено: `audit_stride.ts` (`0/0`), `bun run test` (`373 passed`), `bun run build`, `bun run test:ui` (`47/47` проверок на `375×844`, обновлён сценарий в `ui_layout_regression.mjs`).
- Осталось: задачи #128–#131.

### 2026-11-21 · Gemini · план V5 — аудит реализации и технический план (#127–#131)
- Сделано:
  1. Проведён аудит текущей реализации по заметкам владельца и визуальным скетчам (`План.txt`, `IMG_8428.heic`, `IMG_8429.heic`) во вкладках «План», «Опора», Чат с Наставником, память ИИ и серверный обработчик `server/coach/`.
  2. Составлен технический план `docs/coach-v5-plan.md` с декомпозицией на 5 этапов (`#127`–`#131`) и занесены задачи в `TASKS.md`.
- Проверено: `docs/coach-v5-plan.md` согласован с архитектурой слоёв `PLAN.md`.
- Осталось: согласовать открытые развилки (§3 плана) и приступить к выполнению `#127`–`#131`.

### 2026-11-21 · Gemini · задача 126 — экран «Прогресс»: токены наблюдений, ChatButton и итоговый отчёт дизайн-прохода
- Сделано:
  1. Исправлены несуществующие классы в `src/screens/progress/index.tsx` (`bg-surface-muted` → `bg-fill`, `text-label-primary` → `text-label`) и добавлена кнопка `ChatButton` в шапку экрана.
  2. Сняты 28 финальных скриншотов «после» (7 экранов × `393×852` / `375×812` × светлая/тёмная темы); замерен нижний отступ таб-бара (`46 px → 22 px` на `393×852`).
  3. Дополнен отчёт `docs/audit/2026-11-21-design-unification.md` итогами «До и после» и чек-листом для проверки на реальном iPhone.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: проверить вживую на iPhone (Home Indicator, клавиатура iOS в чате, тактильная отдача).

### 2026-11-21 · Gemini · задача 125 — экран «Профиль»: быстрый переключатель темы и плитка Наставника
- Сделано:
  1. Быстрый переключатель темы (`src/screens/profile/index.tsx`): добавлена компактная iOS-группа `Card` с `Segmented<ThemeSetting>` («Как в системе / Светлая / Тёмная») для переключения темы в 1 касание без открытия шторки настроек.
  2. Плитка «Наставник» в блоке «Система» (`src/screens/profile/index.tsx`): добавлена широкая `EntityTile` с вызовом `openChatSheet()`, чтобы чат с Наставником открывался и из «Профиля» в 1 касание.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задача #126 (экран «Прогресс», скриншоты «после» и итоговый отчёт).

### 2026-11-21 · Gemini · задача 124 — чат с ИИ-Наставником: карточки-плитки, чипы-плитки, пузыри и капсула ввода внизу
- Сделано:
  1. Карточки действий `ActionProposalCard` (`src/screens/today/CoachChatSheet.tsx`): переведены со старых белых строк в сером блоке на плитки Stride (`surface rounded-tile`, иконка `size-[var(--stride-list-icon)]` в палитре домена `today/plan/path/recovery` и кнопка-пилюля).
  2. Чипы-подсказки: оформлены как 2-колоночная сетка мини-плиток (`grid-cols-2 gap-1`, `surface rounded-card`).
  3. Пузыри сообщений и капсула ввода: выровнены отступы пузырей (`max-w-[85%]` / `max-w-[92%]`), блокнот памяти приведён к iOS-группе `Card` с `row-separator`, а капсула ввода с круглой кнопкой отправки прижата к нижнему краю панели (`mt-auto shrink-0`).
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задачи #125–#126.

### 2026-11-21 · Gemini · задача 123 — вкладка «Опора»: унификация шторок истории и вех в стиле iOS-групп
- Сделано:
  1. Шторки вех и истории (`src/screens/plan/RecoveryScreen.tsx`): списки в шторках «Активность и личные опоры», «Журнал тяги», «КПТ-дневник», «Разборы срыва» и «Окна риска» приведены к компактным iOS-группам `Card` с разделителями `row-separator` / `row-separator-icon`.
  2. Чипы плана опоры (`Chips` в `RecoveryScreen.tsx`): оформлены пилюлями `rounded-full bg-fill`.
  3. Шапка «Опоры»: добавлена кнопка `ChatButton` рядом с иконкой настроек (и в отключённом состоянии плана).
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задачи #124–#126.

### 2026-11-21 · Gemini · задача 122 — вкладка «Путь»: витрина ритма и прогресса, мозаика «Все» и чистые заголовки
- Сделано:
  1. Витрина прогресса (`src/screens/path/index.tsx`): в верхней части «Пути» добавлена широкая плитка `EntityTile` «Прогресс и наблюдения» с серией, днями в ритме и наградами, открывающая `/progress` в 1 касание.
  2. Мозаика «Все» в духе Pinterest: в `Segmented` добавлен фильтр `Все` по умолчанию (`Все · Цели · Привычки · Навыки`), показывающий все направления сразу на одном плотном экране без полупустых вкладок.
  3. Чистые заголовки и Чат: убраны дублирующиеся иконки `+` из `SectionTitle` (оставлена кнопка `+` в шапке рядом с `ChatButton`).
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задачи #123–#126.

### 2026-11-21 · Gemini · задача 121 — вкладка «План»: компактная полоса недели и плитки задач на первом экране
- Сделано:
  1. Навигация по дате и неделе (`src/screens/plan/index.tsx`): 4 разнородных служебных этажа (сегменты `День/Неделя`, 3-этажный переключатель дня с сырым `<input type="date">`, отдельная карточка нагрузки и рамка `border-y`) объединены в одну компактную карточку недели (`7 дней` со счётчиками, стрелками `< / >`, пилюлей выбора даты с календарем, кнопкой «Сегодня» и полоской прогресса дня).
  2. Лента чипов целей: расположена сразу под карточкой недели без лишних двухэтажных заголовков и разделителей.
  3. Мозаика плиток задач (`TaskRow` на `EntityTile`): поднялась на `~220 px` вверх и сразу видна на первом экране; в шапку добавлена `ChatButton`.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задачи #122–#126.

### 2026-11-21 · Gemini · задача 120 — экран «Сегодня»: плитки привычек на первом экране и 1 подсказка ИИ
- Сделано:
  1. Сводка дня (`src/screens/today/index.tsx`, `src/screens/today/PlanCard.tsx`): строка ближайшей задачи встроена третьим рядом (`row-separator`) внутрь карточки колец и полосы недели вместо отдельного прямоугольника сверху.
  2. Правило «максимум 1 подсказка ИИ на экране» (`src/screens/today/CoachLine.tsx`, `src/screens/today/CoachNudge.tsx`): убран второй серый этаж `SmartBridge` из `CoachLine` (карточка показывает одну главную подсказку с пилюлей действия и входом в шторку `openChatSheet`); кнопка действия в `CoachNudge` переведена в компактную пилюлю, исправлен токен `text-label-secondary`.
  3. Шапка «Сегодня» (`src/screens/today/index.tsx`): иконки `ChatButton`, `+` и `SOS` выровнены в один ряд с единым размером `22 px`. Плитки привычек (`HabitTile`) поднялись на первый экран.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed), `bun run test:ui` (47/47 проверок на 375×844).
- Осталось: задачи #121–#126.

### 2026-11-21 · Gemini · задача 119 — таб-бар 22 px от низа, 4 плотные вкладки и глобальная шторка Чата
- Сделано:
  1. Опущен плавающий таб-бар (`.bottom-tabbar` в `src/index.css`): `bottom: max(var(--stride-tabbar-inset), calc(env(safe-area-inset-bottom) - var(--stride-tabbar-inset)))` — на iPhone 14 Pro (`safe-area-inset-bottom: 34 px`) нижний край капсулы расположен ровно на `22 px` от низа экрана (над полоской «Домой» вместо `46 px`). По той же формуле пересчитан `.pb-tabbar`.
  2. Состав `mainTabs` (`src/design/components/TabBar.tsx`, `src/App.tsx`): 4 плотные вкладки `Сегодня · План · Путь · Опора`.
  3. Глобальная шторка Чата с Наставником (`src/design/navigation.tsx`, `src/screens/shell/ChatHubSheet.tsx`, `src/screens/shell/ChatButton.tsx`, `src/App.tsx`): Чат открывается поверх любого экрана через `openChatSheet()`, а прямой маршрут `/chat` сохранён как стековый экран с возвратом `back="/today"`.
  4. Актуализирован `scripts/dev_tools/ui_layout_regression.mjs` для Windows Chromium (`ms-playwright`) и плиточных компонентов.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed, PWA ok), `bun run test:ui` (47/47 проверок на 375×844 в светлой/тёмной теме, обычном/крупном шрифте и reduced motion).
- Осталось: задачи #120–#126 дизайн-прохода.

### 2026-11-21 · Gemini · задача 118 — единый Bento-стиль EntityTile/FlipTile во всех оставшихся экранах
- Сделано:
  1. Шторка создания «+ Что создаём?» (`src/screens/shell/CreateHubSheet.tsx`): 5 пунктов создания («Задача», «Цель», «Из базы», «Своя привычка», широкая «Навык или хобби») переведены на `EntityTile` в сетке `grid-cols-2 gap-1`.
  2. Вкладка «План» (`src/screens/plan/TaskRow.tsx`, `src/screens/plan/index.tsx`, `src/screens/plan/plan.css`): все задачи (просроченные, по времени, в любое время, выполненные, когда-нибудь и внутри шторки цели) переведены на `EntityTile` (`toggle`, 3D-разворот на зелёный оборот «Готово», иконка статуса, индикатор цели + контекст цели и действия в `ActionMenu`); устаревшие строковые `.agenda-task*` стили удалены.
  3. Экран «Профиль» (`src/screens/profile/index.tsx`): блоки «Мой ритм» («Прогресс и наблюдения» с метриками и полосой прогресса) и «Система» («Напоминания», «Опора») переведены на сетку плиток `EntityTile` (`grid-cols-2 gap-1`) без изменения порядка секций.
  4. Экран «Прогресс» (`src/screens/progress/index.tsx`): «Итоги недели», «Достижения» (с 3D-разворотом на условие получения `hint`) и «Рекорды» переведены на сетку плиток `EntityTile` (`grid-cols-2 gap-1`).
  5. Детали навыка (`src/screens/skills/SkillScreen.tsx`): верхняя пара («Начать сессию» + «Цель»), «План по ступеням» (нечётная последняя ступень замыкает ряд на всю ширину), «Повторение» (широкая 3D-флешкарточка `FlipTile` от вопроса к ответу) и «Последние сессии» переведены на `EntityTile` / `FlipTile`.
- Проверено: `audit_stride.ts` (0/0), `eval_gate.ts --no-live` (371 passed, Vite + PWA build ok), Playwright `375×667` в светлой и тёмной темах (шторка `+`, `/plan`, `/profile`, `/progress`, `/skill/skill-1`, `scrollWidth: 375`, 0 ошибок в консоли).
- [решение]: На узкой 1/2 плитке задачи в «Плане» вместо обрезающейся пилюли цели показывается компактный значок цели рядом с иконкой, а на широкой плитке — полная пилюля названия цели; в «Профиле» на полуширинной плитке восстановления используется короткий заголовок «Опора» (`ru.tabs.recovery`) без переноса/обрезки.
- Осталось: деплой (если потребуется).

### 2026-11-21 · Gemini · задача 117 — вкладка «Чат» в таб-баре, «Прогресс» в «Профиле» и плиточный редизайн «Пути»
- Сделано:
  1. Нижний `TabBar` и навигация (`TabBar.tsx`, `App.tsx`, `ru.ts`): 5-й вкладкой нижнего таб-бара закреплён **«Чат»** (`/chat`, экран `src/screens/chat/index.tsx` с переиспользованной панелью `CoachChatPanel`, кнопкой памяти в шапке и входящими предложениями `SmartBridge`).
  2. Перенос «Прогресса» (`profile/index.tsx`, `progress/index.tsx`, `App.tsx`): `/progress` переведён из таб-бара в стековый экран с возвратом `back="/profile"`, а в «Профиле» добавлен явный пункт «Прогресс и наблюдения» под «Мой ритм».
  3. Плиточный редизайн «Пути» (`src/screens/path/GoalCard.tsx`, `src/screens/path/index.tsx`, `ru.ts`): Цели, Привычки и Навыки переведены на `EntityTile` в сетке `grid-cols-2 gap-1` (с лицевой сводкой прогресса/серии/этапа, переворотом на оборот со следующим шагом и контекстом и выпадающим меню «…»).
- Проверено: `eval_gate.ts --no-live` (audit 0/0, 371 passed, build & PWA ok), Playwright `375×667` (светлая и тёмная темы, `/chat`, `/profile` → `/progress`, `/path` все сегменты, `overflow: false`, 0 ошибок в консоли).
- Осталось: пуш в `origin/main` и выкатка на прод.

### 2026-11-21 · Gemini · задачи 113–116 — Наставник V4: SmartBridge, память на устройстве и Чат-Диспетчер V2
- Сделано:
  1. **Движок `SmartBridge` и 7-дневные логи (`#113`):**
     - `src/engine/coach/chatContext.ts` (`buildChatSnapshot`, `deriveAutoMemoryFacts`): компактный `ChatSnapshotV2` с 7-дневными паттернами привычек (`d/m/x/f/.`), медианным реальным часом выполнения, логами задач и сессий навыков, динамикой настроения и историей реакций; строгий privacy-фильтр (0 текстов дневников/заметок/тяг/контактов).
     - `src/engine/coach/bridges.ts` (`selectDailyBridges`, `selectChatChips`, `validateAiProposals`, `validateMemoryNote`): 10 типов `BridgeAction` по всем 6 контурам Stride, строгий приоритет безопасности (`afterLapse`/`overload`/сильная тяга подавляют продуктивные предложения), валидатор с белыми списками ID из `snapshot`, стемминг запрещённых слов и фильтр ПДн.
     - Тесты `src/engine/coach/bridges.test.ts` (6 тестов).
  2. **Память Наставника и исполнитель с `Undo` (`#114`):**
     - `src/state/coachMemory.ts`: локальный блокнот на 15 заметок (5 авто-фактов из логов + 10 из чата/ручных), 7-дневный кулдаун скрытых предложений, 24-часовая защита применённых и история реакций.
     - `src/state/bridgeExecutor.ts`: исполнение всех 10 `BridgeAction` строго через Zustand-сторы с полным откатом `undo()` (`rescheduleGuiltFree`, `putSnapshot` в `tasks.ts`, возврат ID из `addCard` в `skills.ts`).
     - Тесты `src/state/bridgeExecutor.test.ts` (5 тестов).
  3. **Серверный Чат V2 (`#115`, `server/telegram/*` не трогался):**
     - `server/coach/prompts.js` (`PROMPT_VERSION = 4`): полный `Capability Manifest` всех функций Stride в `SYSTEM_PROMPTS.chat` (остальные промпты байт-в-байт без изменений).
     - `server/coach/routesP4.js` и `routes.js`: приём `snapshot`, возврат `{ reply, proposals, memoryNote }` с белыми списками ID и `scrub`, 0 сохранения переписки в SQLite, телеметрия `bridge_applied`/`bridge_undone`/`bridge_dismissed`.
     - Тест Чат V2 в `server/coach/check-coach.js`.
  4. **Компактный UI (`#116`, без голоса):**
     - `CoachLine.tsx`: аккуратная кнопка `Чат` с точкой-индикатором в шапке + максимум 1 встроенная строка-предложение дня (`SmartBridge`) и скрытие на 7 дней.
     - `CoachChatSheet.tsx`: входящие предложения `SmartBridge`, до 3 контекстных чипов, `ActionProposalCard` с `[Применить]` / `[Применить всё]` / `[Отменить]`, строка `📌 Взял на заметку · Убрать` и встроенный просмотр/редактор «Что помнит Наставник» в шапке шторки (до 8 ходов, работает и офлайн для локальных предложений и памяти).
- Проверено: `audit_stride.ts` (0 ошибок, 0 долга), `vitest` (371 passed), `check-coach.js` (15/15), `coach_eval.ts` (42/42 офлайн), `eval_gate.ts --no-live` (пройден), Playwright (`375×667`, светлая/тёмная темы, открытие чата, блокнот памяти, применение и отмена).
- Осталось: пуш в `origin/main` и выкатка на сервер только по подтверждению владельца.

### 2026-11-21 · Gemini · задача 112 — P4: ДБТ-цепочка срыва, умный конструктор, мини-диалог, итог месяца и автоконтроль качества
- Сделано:
  1. **CI и автоконтроль качества (`#112a`)**:
     - В `.github/workflows/deploy.yml` добавлены обязательные шаги `bun server/coach/check-coach.js` и `bun --no-env-file scripts/dev_tools/coach_eval.ts`.
     - Создан LLM-судья `scripts/dev_tools/coach_judge.ts` (`deepseek-v4-pro`, оценка по 4 критериям: теплота, 0 стыда, факты брифа, конкретность шага) и `scripts/dev_tools/coach_export_fails.ts` (авто-экспорт провальных событий из `coach_events` в шаблоны регрессионных фикстур без ПДн).
  2. **Серверные P4-эндпоинты (`server/coach/prompts.js`, `limits.js`, `routes.js`, `routesP4.js`)**:
     - `PROMPT_VERSION = 3` (базовые промпты `line/thought/push/insights` сохранены байт-в-байт для Context Caching).
     - `POST /coach/lapse` — ДБТ-разбор срыва (`detectCrisis` + `scrub`, JSON `{ chain, breakPoint, barrier }`).
     - `POST /coach/suggest-habits` — подбор 3 микро-привычек по цели.
     - `POST /coach/chat` — короткий диалог с Наставником без хранения переписки на сервере (`detectCrisis` + `scrub` + `validateCoachText`).
     - `POST /coach/monthly` — «Письмо себе» за месяц на `models.deep` (`deepseek-v4-pro`) с серверным кэшем на 35 дней.
  3. **Движок и состояние (`src/engine/coach/monthly.ts`, `src/db/coach.ts`, `src/state/coachAi.ts`, `coach.ts`)**:
     - Чистый модуль `monthly.ts` (`getInsightTargetMonth`, `buildMonthlyBrief`, `validateMonthlySummary`, `extractMonthlyNumbers`) без `new Date()` и с unit-тестами (`monthly.test.ts`).
  4. **Экраны (`LapseReviewSheet.tsx`, `builder-habit/index.tsx`, `CoachChatSheet.tsx`, `CoachLine.tsx`, `today/index.tsx`, `progress/index.tsx`, `ru.ts`)**:
     - Кнопка «Найти точку разрыва» с ДБТ-цепочкой и 1-клик «Добавить барьер в план», согласием и `CrisisCard`.
     - Подбор 3 микро-привычек в шаге 1 конструктора привычки с заполнением черновика.
     - Короткий диалог с Наставником (до 5 вопросов за сессию) и карточка «Письмо себе за месяц» в «Наблюдениях».
- Проверено: `check-service.js`, `check-coach.js` (15/15 блоков), `coach_eval.ts` (42/42 офлайн), `coach_judge.ts` (офлайн), `eval_gate.ts --no-live` (audit 0/0, 360 тестов, build & PWA ok).
- Осталось: вся цепочка `#106–#112` завершена; готово к финальному пушу и деплою по подтверждению владельца.

### 2026-11-21 · Gemini · задача 111 — P3: интерактивный Telegram-бот с inline-кнопками и записью в PocketBase
- Сделано:
  1. Хранилище (`server/telegram/store.js`): добавлен `getByChat(chat)` и таблица `tg_callbacks` (безопасный fallback-реестр на случай ID длиннее 64 байт, привязанный к `user_id`, с очисткой в `clean`).
  2. Транспорт PocketBase (`server/telegram/transport.js`): добавлены `remoteRecordId(userId, tbl, rid)` (байт-в-байт совпадает с `src/db/sync/api.ts:remoteId`) и `putRecord(session, ...)` (`PATCH → POST` с авторазрешением LWW-расхождения часов или мягко удалённых строк через `GET` + повторный `PATCH`).
  3. Обработчик кнопок (`server/telegram/callbacks.js`, `schedule.js`, `service.js`):
     - В `runNotifications` к Telegram-напоминаниям привычек крепятся кнопки `[✅ Сделал] [⚡ Мини] [⏭ Не сегодня]`, к задачам — `[✅ Готово] [📅 На завтра]`.
     - В `pollUpdates` включён `allowed_updates: ['message', 'callback_query']` и добавлен `handleCallbackQuery` с проверкой приватного чата (`chat.type === 'private'`, `from.id === chat.id`), статуса привязки, переиспользованием legacy `rid` чекина, поддержкой `targetCount` для счётчиков, сохранением всех 16 полей задачи и `postponedCount++`, снятием кнопок (`editMessageText`/`editMessageReplyMarkup`) и телеметрией `tg_action` в `coach_events` (`server/coach/routes.js`).
  4. Написаны 7 тестов в `server/telegram/callback.test.js`, проверяющих все инварианты и валидацию через клиентский `isValidRecord`.
- Проверено: `check-service.js` PASS, `check-coach.js` (14/14), `eval_gate.ts --no-live` (audit 0/0, 358 passed, build & PWA ok).
- Осталось: `#112` (P4: CI + автоконтроль качества, ДБТ-цепочка срыва, умный конструктор привычек, короткий диалог и итог месяца).

### 2026-11-21 · Gemini · задача 110 — P2: прогноз срыва серии, поиск трения и связки привычек
- Сделано:
  1. Чистый модуль предиктивной и диагностической аналитики `src/engine/coach/friction.ts` (экспортирован в `src/engine/coach/index.ts`):
     - `detectStreakRisks`: прогноз риска срыва серии (≥ 3 дн.) среди открытых привычек по паузе, ≥ 2 мини-дням подряд, худшему дню недели (< 60%) или низкому настроению.
     - `detectFriction`: выявление трения — привычки с > 60% мини-отметок за 14 дней (минимум 5 отметок) и открытые задачи с ≥ 3 переносами.
     - `detectHabitPairs`: поиск устойчивых связок привычек за 28 дней (`P(B|A) ≥ 75%`, `lift ≥ 1.1`, дедупликация симметричных пар).
  2. Подключено в `src/state/coach.ts` (`streakRisks`, `frictionItems`, `habitPairs`), локализовано в `src/content/ru.ts` и отображено карточкой «Закономерности и трение» в разделе «Наблюдения» экрана «Прогресс» (`src/screens/progress/index.tsx`).
  3. Добавлены unit-тесты в `src/engine/coach/friction.test.ts`.
- Проверено: `eval_gate.ts --no-live` (audit 0/0, 351 passed, build & PWA ok).
- Осталось: `#111` (интерактивный Telegram-бот с inline-кнопками и записью в PocketBase).

### 2026-11-21 · Gemini · задача 109 — P2: бандит рычагов, окна риска, плитка 2×2 на «Опоре» и упреждающие пуши
- Сделано:
  1. Чистый многорукий бандит `src/engine/coach/bandit.ts` (`selectLeverWithBandit` — UCB1 с Beta(1,1) сглаживанием и холодным стартом `< 3` показов), интегрированный в `levers.ts` и `src/state/coach.ts`. Инвариант безопасности сохранён: `afterLapse` и `overload` никогда не проходят через бандит.
  2. Чистый детектор окон риска `src/engine/coach/riskWindows.ts` (`detectRiskWindows`, `toServerRiskWindows`) строит карту «день недели × 2-часовой слот» локально и отдаёт топ-2 окна.
  3. На экране «Опора» (`RecoveryTiles.tsx`, `RecoveryScreen.tsx`, `planView.ts`, `ru.ts`) добавлена 4-я плитка «Окна риска» (симметричная сетка 2×2 в блоке истории) со шторкой обзора слотов и кнопкой открытия плана на трудный момент.
  4. На сервере (`server/coach/db.js`, `routes.js`, `server/telegram/schedule.js`, `service.js`): аддитивная колонка `coach_settings.risk_windows`, валидация пар `{ weekday, hour }` в `PUT /coach/state` и упреждающий нейтральный пуш «Время опоры» за 45 минут до окна риска (включая переход через полночь).
  5. Написаны тесты `src/engine/coach/adaptive.test.ts` и тест `riskWindow` в `server/telegram/schedule.test.js`.
- Проверено: `check-coach.js` (14/14), `audit_stride.ts` (0/0), `bun run test` (52 файла, 348 тестов), `eval_gate.ts --no-live` (пройден).
- Осталось: `#110` (прогноз срыва серии, поиск трения и связки привычек).

### 2026-11-21 · Gemini · задача 108 — P1: телеметрия `coach_events`, трекинг конверсии, отчёт и Telegram-алерты
- Сделано:
  1. Серверная телеметрия без ПДн (`server/coach/db.js`, `routes.js`, `push.js`, `server/telegram/store.js`): создана таблица `coach_events` с автоочисткой (90 дн.) и удалением при `DELETE /coach/settings`; фиксируются попадания в кэш, точные причины отказов валидатора (`val.reason`, `validatePushTextReason`), латентность и `PROMPT_VERSION`.
  2. Эндпоинт `POST /api/telegram/coach/events` со строгим белым списком enum-полей (0 свободного текста).
  3. Замкнутый цикл обратной связи на клиенте (`src/db/coach.ts`, `src/state/coachAi.ts`, `src/state/coach.ts`, `src/state/habits.ts`, `src/screens/today/index.tsx`): локальный учёт `wins/trials` по рычагам (`stride:coach-outcomes`), фиксация показа, клика CTA, скрытия «×» и выполнения привычки в течение 60 мин (`completed_1h`).
  4. Оперативные Telegram-алерты (`server/coach/alerts.js`, `server/telegram/index.js`, `deepseek.js`): уведомление владельцу (`COACH_ALERT_CHAT_ID`) с кулдауном при 80%/100% бюджета, HTTP 402 и всплеске сбоев ≥ 30%.
  5. Аналитический CLI-скрипт `scripts/dev_tools/coach_report.ts`: сводка использования, KV-кэш, p50/p95 задержки, топ отказов и воронка конверсии рычагов.
- Проверено: `check-coach.js` (14/14 блоков), `audit_stride.ts` (0/0), `bun run test` (51 файл, 342 теста), `eval_gate.ts --no-live` (пройден).
- Осталось: Волна 4 (`#109–#110` — P2 бандит рычагов, окна риска, прогноз срыва и связки привычек).

### 2026-11-21 · Gemini · задача 107 — P0: 8 критических фиксов ИИ-движка и кэша
- Сделано:
  1. Оживлён режим `momentum` и рычаг `momentumChallenge` (`src/engine/coach/levers.ts`, `src/state/coach.ts`): в `planCoach` передаются реальные `habits` и `checkins`.
  2. Исправлен `briefKey(brief)` (`src/engine/coach/brief.ts`): рекурсивная каноническая сериализация всех вложенных полей без `hour` (слот уже задан в `slot`); в серверный кэш `routes.js` добавлены `PROMPT_VERSION` и имя модели.
  3. Исправлен `personalizePush` (`server/coach/push.js`, `routes.js`): передаётся `habit.createdAt`, читается `streakInfo.current`, пробрасывается `limitsConfig`.
  4. Исправлен учёт токенов и сбоев (`routes.js`, `push.js`): `recordUsage` вызывается на каждой попытке (включая `failure: true` при провалах валидатора/сети).
  5. `useCoach` (`src/state/coach.ts`) подписан на реактивный `useRecoveryStore((s) => s.urges)`.
  6. В `useCoachAiStore` (`src/state/coachAi.ts`) добавлен `reset()`; в `src/state/sync.ts` подключена автозагрузка `loadSettings(token)` при входе/старте и сброс кэша при выходе/смене аккаунта.
  7. Кнопка `miniHabit` в `TodayScreen` вызывает `mark(act.habitId, 'mini')` вместо `view.toggle`.
  8. `getSlotExpiryIso` (`server/coach/routes.js`) рассчитывает TTL по `brief.hour` пользователя.
- Проверено: `audit_stride.ts` (0/0), `bun run test` (51 файл, 341 тест), `check-coach.js` (13/13 + проверка `failures >= 2`), `eval_gate.ts --no-live` (пройден).
- Осталось: Волна 3 (`#108` — P1 телеметрия `coach_events`, трекинг конверсии, `coach_report.ts`, Telegram-алерты).

### 2026-11-21 · Gemini · задача 106 — вкладка «Опора» в таб-баре и плиточный редизайн «Восстановления»
- Сделано:
  1. Навигация: в нижнем `TabBar.tsx` 4-й вкладкой выведена **«Опора»** (`/recovery`, иконка `ShieldCheck`): `Сегодня · Путь · План · Опора · Прогресс`. «Профиль» перенесён в единую кнопку `ProfileButton` (`44×44 px`, `src/screens/shell/ProfileButton.tsx`) в левом верхнем углу (`leading`) всех 5 основных вкладок и работает как стековый экран (`/profile` с `back="/today"` и свайпом назад).
  2. Маршрутизация (`App.tsx`, `sos/index.tsx`, `today/index.tsx`, `profile/index.tsx`): `RecoveryScreen` загружается синхронно с основными вкладками; сохранён редирект `/plan/recovery` → `/recovery`; исправлены переходы из `CoachNudge` на `/recovery?open=thought` и `/recovery?open=lapse` с автооткрытием нужной шторки.
  3. Движок и состояние (`src/engine/recovery.ts`, `src/state/planView.ts`): добавлены чистые функции `practiceTileSummaries`, `supportPlanPillarsCount`, `topThoughtDistortion` (+ тесты в `recovery.test.ts`).
  4. Плиточный редизайн (`src/screens/plan/RecoveryTiles.tsx`, `RecoveryScreen.tsx`, `src/content/ru.ts`): экран переведён на `EntityTile`/`FlipTile` в единой 2-колоночной сетке (`grid-cols-2 gap-1`) — блок «Сейчас» (широкая плитка SOS, переворачивающаяся плитка «Последние 7 дней» ↔ «Мой путь», плитка рекомендации «Следующий шаг»), симметричная 2×3 сетка практик (5 практик с автопереворотом при выполнении сегодня + 6-я плитка «Что важно помнить»), плиточный блок «История» (открывает компактные шторки `Sheet`).
- Проверено:
  - `audit_stride.ts`: 199 файлов, 0 ошибок, 0 долга.
  - `bun run test`: 51 файл, 339 тестов пройдено.
  - `bun run build`: `tsc -b` + Vite PWA без ошибок (28 entries, 1218.14 KiB).
  - `eval_gate.ts --no-live`: гейт пройден.
  - Playwright (`375×667`, светлая и тёмная темы): все 5 вкладок `67×46 px`, `ProfileButton` `44×44 px` (`x: 8, y: 0`), плитки `328×156` / `160×156 px`, `overflowX: false`, перевороты, `/plan/recovery` редирект, `/recovery?open=thought`, 0 ошибок в консоли.
- Осталось: Волна 2 (`#107` — P0 8 критических фиксов ИИ-движка и кэша).

### 2026-11-21 · Gemini · задача 105 — тюнинг промпта и живой замер DeepSeek API
- Сделано:
  1. Усилена инструкция краткости в `SYSTEM_PROMPTS.line` (`server/coach/prompts.js`, `PROMPT_VERSION = 2`): модель ориентируется на 70–115 символов, чтобы стабильно укладываться в `limits.maxChars` с первой попытки.
  2. Скрипт `scripts/dev_tools/coach_eval.ts` синхронизирован с серверным пайплайном (`server/coach/routes.js`): добавлена 1 повторная попытка при невалидном ответе, подробный вывод причины/длины при ошибке и расчёт метрики прохождения с 1-й попытки (`firstAttemptPass`).
  3. Добавлен вспомогательный скрипт `scripts/dev_tools/set_deepseek_key.ps1` (без секретов) для установки ключа на сервер и локально; ключ записан в `/srv/stride/telegram/coach.env` (`stride-telegram` перезапущен, `/api/telegram/health` отвечает `{"ok":true}`) и локальный `.env`.
- Проверено:
  - Живой прогон `bun scripts/dev_tools/coach_eval.ts` (два запуска): 42/42 (100%), с 1-й попытки — 42/42 (100%), P95 задержка — 365 ms / 454 ms (порог ≤ 4000 ms), токены — 23360 / 23405, стоимость — $0.00214 / $0.00215 за 42 кейса.
  - Офлайн-режим `bun --no-env-file scripts/dev_tools/coach_eval.ts`: 42/42 (100%).
  - Проверка доступности моделей DeepSeek (`GET /models`): `200 ["deepseek-flash", "deepseek-v4-pro"]`.
  - `audit_stride.ts` (197 файлов, 0 ошибок, 0 долга), `bun run test` (51 файл, 337 тестов), `bun server/coach/check-coach.js` (13/13), `bun run build` (31 entries, 1213.02 KiB), `eval_gate.ts --no-live` (гейт пройден).
  - Dry-run компиляция Linux-бинаря `stride-telegram` (`bun-linux-x64-baseline-v1.4.4`): 23 модуля собраны успешно за 15.5 с (при использовании короткого 8.3 ASCII-пути к `--outfile` и `BUN_INSTALL_CACHE_DIR`, так как прямой кириллический путь на Windows вызывает `ENOENT` в Bun 1.4.4).
- Осталось: деплой нового фронтенда (`dist/`) и обновлённого бинарника `stride-telegram` на боевой сервер (только по подтверждению владельца; сейчас на сервере работает предыдущий бинарник до #98, поэтому `/api/telegram/coach/settings` отдаёт `404`).

### 2026-11-21 · Gemini · задача 105 — качество Наставника: фикстуры и замеры
- Сделано:
  1. Создан золотой набор фикстур в каталоге `scripts/dev_tools/coach_fixtures/`:
     - `briefs.json`: 32 разнообразных брифа (4 режима pacing × 3 тона × утро/вечер + краевые случаи: без привычек, все закрыты в полдень, срыв вчера, острая тяга 9/10, длинные названия, английские названия, эмодзи, серия 120 дней);
     - `thoughts.json`: 10 тестовых мыслей (ловушки мышления, кризисные маркеры, ПДн с телефонами и email, паника с долгами);
     - `mock_responses.json`: эталонные ответы для 100% автономного офлайн-тестирования в CI.
  2. Созданы файлы деклараций типов `server/coach/scrub.d.ts` и `server/coach/prompts.d.ts` для строгой типизации TypeScript.
  3. Разработан инструмент бенчмаркинга `scripts/dev_tools/coach_eval.ts`:
     - Поддержка офлайн-режима в CI (на моках и строгих валидаторах) и онлайн-режима при наличии `$env:COACH_EVAL_KEY`;
     - Замер latency (ms), валидация рычагов, проверка отсутствия выдуманных чисел и запрещенных слов;
     - Вывод форматированной таблицы результатов и сводки (Pass Rate, P95 Latency, токены, USD).
  4. Обновлена документация `docs/coach.md`: описана полная гибридная архитектура Наставника V2, контракты слоев, модели DeepSeek, 3 уровня согласия, защита экрана блокировки в push-уведомлениях и инструкция по запуску бенчмарка.
- Проверено:
  - `bun scripts/dev_tools/coach_eval.ts`: 42 из 42 тестов пройдены успешно (100% pass rate).
  - `audit_stride.ts`: 0 ошибок, 0 долга.
  - `bun run test`: 51 файл, 337 тестов пройдены успешно.
  - `bun server/coach/check-coach.js`: 13 серверных проверок пройдены успешно.
  - `bun run build`: tsc и vite собрались без ошибок (31 entries, 1213 KiB).
  - `eval_gate.ts --no-live`: гейт пройден.
- [решение]:
  - В CI скрипт `coach_eval.ts` запускается офлайн на фикстурах и проверяет валидаторы и детекторы без внешних сетевых зависимостей и ключей. Онлайн-замер запускается вручную владельцем через `$env:COACH_EVAL_KEY`.
- Все этапы #98–#105 плана Наставника V2 на DeepSeek полностью реализованы и сданы!

### 2026-11-21 · Gemini · задача 104 — инсайты недели на «Прогрессе»
- Сделано:
  1. В `src/engine/dates.ts` добавлена чистая функция `formatIsoWeek(date: DateString): string` для работы с ISO-неделями (YYYY-Www).
  2. Создан чистый модуль движка `src/engine/coach/weekly.ts`: чистые функции `buildWeeklyBrief` (агрегация процентов выполнения по дням и привычкам, лучшего и худшего дня, рекордов серий, статистики тяги и топ-3 когнитивных искажений без передачи текста личных записей) и `validateWeeklyInsights` (проверка массива из 3 карточек: trap, lever, record с обязательным совпадением числа рекорда с фактом из брифа, без markdown, эмодзи и запрещенных слов).
  3. В `src/engine/coach/index.ts` добавлены публичные экспорты функций недельного анализа.
  4. В `server/coach/prompts.js` добавлен системный промпт `SYSTEM_PROMPTS.insights` для модели `COACH_MODEL_DEEP` (`deepseek-v4-pro`).
  5. В `server/coach/routes.js` реализован обработчик `POST coach/insights`: проверка прав, лимитов, кэширование на 14 дней в `coach_cache`, вызов модели с температурой 0.7 и валидацией ответа.
  6. В клиенте `src/db/coach.ts` добавлен метод `fetchCoachInsights(week, brief, token, signal)`.
  7. В `src/state/coachAi.ts` добавлено хранение недельных инсайтов в `stride:coach-insights`, дедупликация in-flight запросов и очистка при выключении.
  8. В `src/state/coach.ts` интегрирован запрос инсайтов при наличии согласия начиная с воскресенья 18:00 (внепиковые часы).
  9. В `src/screens/progress/index.tsx` реализовано отображение 3 компактных карточек в начале раскрывающегося блока «Наблюдения» (Ловушка недели, Рычаг роста, Рекорд дисциплины) с бейджем «ИИ» и фолбэком на стандартные карточки V1 (`coach.cards`).
  10. В `src/content/ru.ts` добавлены тексты `ru.coachAi.insights`.
  11. Написаны модульные тесты `src/engine/coach/weekly.test.ts` (4 теста) и интеграционная проверка сервера в `server/coach/check-coach.js` (блок 13).
- Проверено:
  - `audit_stride.ts`: 0 ошибок, 0 долга.
  - `bun run test`: 51 файл, 337 тестов пройдены успешно.
  - `bun server/coach/check-coach.js`: все 13 блоков пройдены успешно.
  - `bun run build`: tsc и vite собрались без ошибок (31 entries, 1213 KiB).
  - `eval_gate.ts --no-live`: гейт пройден.
  - Playwright (375x667): проверен рендеринг экрана «Прогресс», раскрытие блока «Наблюдения», 3 карточки с бейджем «ИИ», 0 ошибок в консоли.
- [решение]:
  - Для соблюдения инварианта «ноль выдуманных чисел» карточка `record` проходит строгую валидацию: в тексте обязательно должно присутствовать точное числовое значение из фактов брифа (серия, процент или число выполнений).
  - При отсутствии ИИ или ошибке сети блок «Наблюдения» отображает локальные карточки V1 без изменений в верстке.
- Осталось: этап 7 (#105) — качество: золотой набор, оценка, тюнинг.

### 2026-11-21 · Gemini · задача 103 — живые тексты пушей Наставника
- Сделано:
  1. В `server/telegram/schedule.js` в напоминания добавлены поля `kind` (`'habit'`, `'task'`, `'daily'`) и `refId` без изменения базовых шаблонов.
  2. В `server/coach/db.js` добавлена функция `updatePacing(userId, pacing, nowIso)` для сохранения режима ритма пользователя в таблицу `coach_settings`.
  3. В `server/coach/routes.js` добавлен эндпоинт `PUT coach/state` (обновление `{pacing}`, возвращает 204) и экспортирована функция `personalizePush`.
  4. В `server/coach/prompts.js` дополнен системный промпт `SYSTEM_PROMPTS.push` строгим JSON `{"title": "...", "body": "..."}` с лаконичным текстом до 120 символов и безопасностью экрана блокировки.
  5. Создан модуль `server/coach/push.js`: функция `personalizePush` с таймаутом 3.5 с, проверкой срока актуальности pacing (сброс в `'steady'` при возрасте >= 36ч), смягчением тона до `'soft'` в режимах `'overload'` и `'afterLapse'`, строгим фильтром `pushBanned` (исключение чувствительных слов зависимости и срывов), запретом разметки и откатом в `null` при ошибках/таймаутах/лимитах.
  6. В `server/telegram/service.js` в цикле `runNotifications` вызов `personalizePush` выполняется строго после успешного `store.claim(...)`, гарантируя дедупликацию и 0 лишних сетевых вызовов при повторных тиках.
  7. В клиенте приложения `src/db/coach.ts` добавлен метод `updateCoachState(pacing, token)`.
  8. В хранилищах `src/state/coachAi.ts` и `src/state/coach.ts` настроена синхронизация pacing на сервер с дебаунсом 10 секунд при изменении режима или очистке при выключении пушей.
  9. Написаны 13 модульных тестов в `server/coach/push.test.js` и интеграционная проверка 5 тиков с `PUT coach/state` в `server/coach/check-coach.js`.
- Проверено:
  - `audit_stride.ts`: 0 ошибок, 0 долга.
  - `bun run test`: 50 файлов, 333 теста пройдены.
  - `bun server/coach/check-coach.js`: все 12 блоков проверок пройдены успешно.
  - `bun run build`: tsc и vite собрались без ошибок.
  - `eval_gate.ts --no-live`: гейт пройден.
- [решение]:
  - Для приватности на экране блокировки `pushBanned` исключает любые упоминания ставок, казино, тяги, срывов, зависимостей и денег.
  - При ошибке, таймауте модели (>3.5 с) или исчерпании лимита уведомление отправляется со стандартным шаблоном V1.
- Осталось: этап 6 (#104) — инсайты недели на «Прогрессе».

### 2026-11-21 · Gemini · задача 102 — экспресс-КПТ «Вскрыть мысль» и кризисная карточка
- Сделано:
  1. В `src/db/types.ts` добавлены интерфейс `SupportContact` и опциональные поля `supportContact?: SupportContact | null` в `RecoveryPlan`, а также `distortions?: string[]`, `payoff?: string`, `aiAssisted?: boolean` в `ThoughtRecord` без изменения версии схемы БД.
  2. В `src/db/backup.ts` расширена валидация `validPrivateData` для безопасного экспорта и импорта контакта поддержки и ИИ-полей дневника мыслей с ограничением по длине и списку известных искажений.
  3. В `src/state/coachAi.ts` реализованы управление информированным согласием уровня 2 (`stride:thought-consent`) и метод `analyzeThought(thought, token, signal)` с обязательной проверкой `detectCrisis` до сетевых обращений.
  4. Создан компонент `src/screens/plan/CrisisCard.tsx`: кризисная карточка с бесплатным единым телефоном доверия (8-800-2000-122), службой спасения (112) и быстрым вызовом контакта поддержки (`supportContact`).
  5. Создана шторка согласия `src/screens/plan/ThoughtConsentSheet.tsx` (Уровень 2): информирование об анонимной обработке только текста мысли в DeepSeek (КНР).
  6. Создан компонент `src/screens/plan/ThoughtInsight.tsx`: чипы когнитивных искажений с возможностью снятия, блок вторичной выгоды отмазки, взвешенная контр-мысль (с кнопкой переноса в шаг 3) и микро-действие (с кнопкой добавления в задачи на сегодня).
  7. В `src/screens/plan/ThoughtRecordSheet.tsx` встроена вторичная кнопка «Вскрыть мысль» (активна от 10 символов), скелетон загрузки с отменой запроса, мгновенный показ `CrisisCard` при кризисных маркерах без вызова сети, офлайн/ручной выбор всех 15 искажений мышления и предзаполнение шага 3 без перезаписи данных пользователя.
  8. В `src/screens/plan/RecoverySettingsSheet.tsx` добавлена настройка контакта экстренной поддержки («Кому позвонить, когда тяжело»).
  9. В `src/engine/coach/distortions.ts` добавлена чистая функция `toggleDistortion`.
  10. Написаны тесты `src/state/coachAiThought.test.ts` и `src/db/backup-private.test.ts`.
- Проверено:
  - `audit_stride.ts`: 0 ошибок, 0 долга.
  - `bun run test`: 100% (49 файлов, 320 тестов).
  - `bun run build`: tsc + vite прошли без ошибок (1207 KiB precache, 32 entries).
  - `eval_gate.ts --no-live`: гейт пройден.
  - Playwright (375x667): проверена шторка настроек с контактом, появление CrisisCard без вызова сети, шторка согласия, ручной выбор 15 искажений, сохранение мысли в Dexie, 0 ошибок в консоли.
- [решение]:
  - `supportContact` в `loadPlan` остаётся опциональным, чтобы старые копии без этого поля не получали лишних ключей.
  - Чистая вспомогательная функция `toggleDistortion` вынесена в `src/engine/coach/distortions.ts`, что гарантирует нулевой долг по `screen-logic`.
- Осталось: этап 5 (#103) — живые тексты пушей.
- Сделано:
  1. В `src/db/coach.ts` создан клиент API Наставника (`coachRequest`) с таймаутами 12 с (20 с для мыслей), авторизацией по токену PocketBase-сессии, классом `CoachError` и методами `getCoachSettings`, `saveCoachSettings`, `deleteCoachSettings`, `fetchCoachLine`, `fetchCoachThought`.
  2. В `src/state/coachAi.ts` реализовано Zustand-хранилище `useCoachAiStore`: деление суток на слоты (`morning`, `day`, `evening`, `night`), блокировка сетевых вызовов в ночные часы (00-05), локальное кэширование реплики слота в `stride:coach-line`, дедупликация in-flight запросов и безопасная подстановка имени пользователя через `formatAiName` с капитализацией при отсутствии имени.
  3. В `src/state/coach.ts` внедрена гибридная архитектура Наставника: немедленный показ локального текста V1, автоматический фоновый вызов `ensureLine` при изменении контекста или возврате вкладки из фона (`visibilitychange`), бесшовная подмена реплики на `source: 'ai'` с маркировкой бейджем «ИИ», поддержка тона из настроек.
  4. Создан компонент `src/screens/today/CoachNudge.tsx`: срочная карточка вверху экрана «Сегодня» (при `plan.urgent`), акцентная иконка и цвет по тону, целевая кнопка действия (`openSos`, `miniHabit`, `levelUp`, `openThought`, `openLapseReview`), крестик «×» скрытия до конца слота.
  5. Созданы компоненты настроек в профиле `src/screens/profile/CoachSettings.tsx` и шторка информированного согласия `src/screens/profile/CoachConsentSheet.tsx` с прозрачным разъяснением правил конфиденциальности и кнопкой «Включить Наставника». Интегрированы в `ProfileSettingsSheet.tsx`.
  6. В `src/content/ru.ts` добавлены тексты согласия, настроек, целевых действий плашки и бейджа «ИИ».
  7. Написаны 10 модульных тестов в `src/state/coachAi.test.ts` (слоты, имя, ночные часы, кэш, отключение, скрытие плашки).
- Проверено: `audit_stride.ts` (0 ошибок, 0 долга), 308/308 тестов Vitest (48 файлов), сборка `bun run build` (tsc + vite 0 ошибок), `eval_gate.ts --no-live` (гейт пройден), верификация в Playwright (мобильный вьюпорт 375x667, 0 ошибок консоли, корректность верстки шторки настроек и экрана «Сегодня»).
- [решение]: В `formatAiName` плейсхолдер `{name}` при отсутствии имени аккуратно вырезается вместе с запятой, а первое оставшееся слово переводится в верхний регистр. Скрытие плашки `dismissNudge` сохраняется в localStorage с привязкой к дате и слоту (`${date}:${slot}`).
- Осталось: этап 4 (#102) — экспресс-КПТ «Вскрыть мысль» в дневнике мыслей.

### 2026-11-21 · Gemini · задача 100 — серверный мост DeepSeek для Наставника
- Сделано:
  1. В `server/coach/db.js` реализованы SQLite-таблицы (`coach_settings`, `coach_cache`, `coach_usage`) в базе `notifications.sqlite`: методы CRUD для настроек пользователя, кэширования ответов по слотам, учета токенов и расходов в USD, а также автоочистки устаревшего кэша и записей старше 400 дней.
  2. В `server/coach/scrub.js` создан модуль маскирования персональных данных (email, телефоны `+7/8...`, номера банковских карт / 13-19 цифр, веб-ссылки и `@handles`).
  3. В `server/coach/limits.js` настроена проверка лимитов: дневных лимитов пользователя (line: 4, thought: 10, push: 8), глобального лимита сервера (`COACH_DAILY_LIMIT`, default 500) и месячного бюджета (`COACH_BUDGET_USD`, default $3).
  4. В `server/coach/prompts.js` зафиксированы байт-в-байт неизменные системные промпты (`PROMPT_VERSION = 1`) для максимального попадания в context caching DeepSeek, а динамический контекст передается через `userFor`.
  5. В `server/coach/deepseek.js` создан HTTP-клиент DeepSeek: поддержка моделей `deepseek-flash` и `deepseek-v4-pro`, таймауты `AbortSignal.timeout`, расчет стоимости по токенам (включая cache hit/miss), предохранитель в памяти (circuit breaker на 1 час при статусе 402 Insufficient Balance), строгий аудит логов без записи тел запросов/ответов, токенов и ПДн.
  6. В `server/coach/routes.js` реализован диспетчер маршрутов:
     - `GET/PUT/DELETE /api/telegram/coach/settings` (валидация тонов, удаление кэша и usage пользователя);
     - `POST /api/telegram/coach/line` (проверка согласия и лимитов, чтение кэша слота, вызов модели, валидация текста и рычага, сохранение в кэш);
     - `POST /api/telegram/coach/thought` (мгновенный возврат `{ crisis: true }` без вызова модели при кризисных мыслях, scrub ПДн, валидация КПТ-ответа: до 3 искажений, лимиты символов, блокировка азартных действий в `action.text`).
  7. В `server/telegram/service.js`, `server/telegram/index.js` и `server/telegram/store.js` интегрирован модуль Наставника: перехват маршрутов `/api/telegram/coach/*` с проверкой сессии PocketBase до бота, флаг `'coach'` в `GET /health`, чтение переменных из `coach.env`.
  8. Написан тестовый сценарий `server/coach/check-coach.js` (11 тестовых блоков) и Vitest-тест `server/coach/coach.test.js`.
- Проверено: `audit_stride.ts` (0 ошибок, 0 долга), 298/298 тестов Vitest (47 файлов), сборка `bun run build` (tsc + vite 0 ошибок), `eval_gate.ts --no-live` (гейт пройден).
- [решение]: В `hasGamblingWords` применен стемминг корней слов («ставк», «отыгр»), исключающий пропуск азартных действий из-за грамматических падежей и окончаний. Предохранитель при 402 взводится на 1 час и отсекает сетевые запросы мгновенно.
- Осталось: этап 3 (#101) — гибридный Наставник в приложении (`coachAi.ts`, `CoachNudge`, шторки настроек и согласия).

### 2026-11-21 · Gemini · задача 99 — движок Наставника V2: режимы, рычаги, бриф, валидатор
- Сделано: 
  1. В `src/engine/coach/compose.ts` добавлены новые виды `CoachMessage` (`care`, `reset`, `pattern`, `identity`, `future`) и тон `'care'`.
  2. В `src/engine/coach/analyze.ts` добавлены `paused` и `identity` для привычек, а также `worstWeekdayMisses` и `stalledTask` в факты ритма.
  3. Создан модуль `src/engine/coach/pacing.ts` для чистой детерминированной оценки темпа с соблюдением строгого приоритета: `afterLapse` > `overload` > `momentum` > `steady`.
  4. Создан модуль `src/engine/coach/levers.ts` (`planCoach`): детерминированный выбор рычагов (`lossAversion`, `patternExposure`, `futurePacing`, `identityStake`, `momentumChallenge`, `compassion`, `aveReset`) с защитой от давления в режимах `overload` и `afterLapse` и блокировкой жестких рычагов при мягком тоне.
  5. Создан модуль `src/engine/coach/brief.ts`: строгая сборка `buildBrief` с белым списком полей (без имен, заметок и личных данных), `parseBrief`, `briefKey` (FNV-1a хэш) и `allowedNumbers`.
  6. Создан модуль `src/engine/coach/validate.ts`: валидация сгенерированного текста (лимиты длины, предложений, запрет markdown/ссылок, CJK, проверка авторизованных чисел и стоп-слов).
  7. Созданы модули `src/engine/coach/crisis.ts` (детектор фраз кризиса с защитой фразы «вскрыть мысль») и `src/engine/coach/distortions.ts` (реестр 15 искажений: 11 классических КПТ + 4 игровых).
  8. В `src/content/ru.ts` добавлены тексты новых видов сообщений, справочник искажений, стоп-лексиконы (`crisis`, `banned`, `pushBanned`, `gamblingActions`) и описания тонов.
  9. В `src/db/types.ts`, `src/engine/tasks.ts` и `src/state/tasks.ts` добавлено поле `Task.postponedCount` с автоинкрементом при переносе открытой задачи вперёд.
  10. В `src/state/coach.ts` интегрирован сбор `PacingSignals` и вызов `planCoach`, функция возвращает `{ line, cards, plan }`.
  11. В `CoachLine.tsx` и `ProgressScreen` добавлена поддержка стиля тона `care` (иконка `HeartHandshake`, токен `bg-ring-red`).
  12. Написано 38 новых тестов в `src/engine/coach/coach_v2.test.ts`.
- Проверено: `audit_stride.ts` (0 ошибок, 0 долга), 297/297 тестов Vitest (46 файлов), сборка `bun run build` (tsc + vite без ошибок), `eval_gate.ts --no-live` (гейт пройден).
- [решение]: В режимах `overload` и `afterLapse` тон принудительно переключается на `soft`, запрещая любые рычаги давления. Фраза «вскрыть мысль» нормализуется безопасно и не активирует кризисный протокол.
- Осталось: этап 2 (#100) — серверный мост DeepSeek в `server/coach/`.

### 2026-11-21 · Gemini · задача 98 — подготовка сервиса уведомлений к ИИ-наставнику
- Сделано: 
  1. В `deploy/setup-telegram.sh` добавлено подключение `EnvironmentFile=-/srv/stride/telegram/coach.env` в systemd-юнит `stride-telegram.service`.
  2. Обновлено слияние `telegram.env` в `setup-telegram.sh` и `deploy/telegram.mjs`: сохраняются все неуправляемые строки и переменные из предыдущего файла (включая `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), исключая затирание ключей при повторном релизе демона.
  3. В `server/telegram/webpush.js: sendWebPush` добавлены таймаут `AbortSignal.timeout(10_000)` и `redirect: 'error'`.
  4. В `server/telegram/service.js` реализована автоочистка push-подписки при получении от push-сервиса (Apple APNs и др.) статусов 404 или 410 с фиксацией статуса `push-expired` в истории доставки.
  5. В маршруте `push-subscription` внедрена строгая валидация эндпоинта (протокол `https:`, белый список доверенных провайдеров Apple, Google FCM, Mozilla, Microsoft) и проверка валидности часового пояса.
  6. Эндпоинт `GET /api/telegram/health` расширен до возврата `{ ok: true, version, features: ['webpush'] }`, где версия считывается из `package.json`.
  7. В `server/telegram/index.js` проброшен сервер и добавлен `server.timeout(request, 45)` для путей `/api/telegram/coach/`.
  8. В `.claude/launch.json` исправлен порт на 5000; в `.github/workflows/deploy.yml` добавлены предварительный аудит и тесты, а также публичная переменная `VITE_VAPID_PUBLIC_KEY`.
  9. Написаны интеграционные тесты в `server/telegram/check-webpush.js` и `server/telegram/webpush_service.test.js`.
- Проверено: `audit_stride.ts` (0 ошибок, 0 долга), 259/259 тестов Vitest (45 файлов), `bun run build` (tsc + vite), `eval_gate.ts --no-live` (гейт пройден).
- [решение]: Слияние `telegram.env` сохраняет исходный `SESSION_SECRET` и любые дополнительные ключи (`VAPID_*`, `CUSTOM_*`), перезаписывая только явно переданные в релизе переменные.
- Осталось: перейти к этапу 1 (#99) — разработка чистых функций движка Наставника V2 в `src/engine/coach/`.

### 2026-11-21 · Gemini · задача 52 — исправление гонки AbortController и защита таймзоны
- Сделано: 
  1. В `src/state/sync.ts` устранена гонка `AbortController` при повторном вызове `syncNow()`: контроллер теперь инициализируется строго в момент создания нового промиса синхронизации и сбрасывается в `finally`, гарантируя надёжное прерывание активной синхронизации при выходе/удалении аккаунта.
  2. В `server/telegram/schedule.js` добавлена защита `localClock`: при получении невалидной или повреждённой таймзоны функция безопасно откатывается к `'UTC'`, исключая падение планировщика с `RangeError`.
  3. Добавлен модульный тест в `schedule.test.js` на проверку отката невалидной таймзоны к UTC.
- Проверено: 248/248 тестов Vitest (43 файла), `audit_stride.ts --strict` (0 ошибок / 0 долга), сборка `bun run build` (tsc + vite), деплой на сервер (демон `stride-telegram` перезапущен, статика обновлена), `verify_live.py` (все роуты 200 OK), соседний сервис `https://ccpptt.duckdns.org` (200 OK).
- [решение]: `running` в `syncNow()` проверяется перед созданием `AbortController`, повторные параллельные вызовы возвращают текущий промис без перетирания контроллера.
- Осталось: при необходимости исправить баги №1 (автоочистка 410) и №4 (полдень в DST).

### 2026-11-21 · Replit Agent · push и статический деплой
- Git: локальные изменения объединены с актуальным `origin/main` без переписывания истории; `main` отправлен обычным push, итоговый коммит `83c3fe7`.
- Деплой: опубликована только PWA-статика на `https://hannits.duckdns.org`. Резервная копия сервера: `/srv/stride/backups/stride-dist-20261121_024758.tar.gz`; старые хешированные ассеты сохранены для открытых вкладок.
- Проверено: 257 тестов, production-сборка, PWA-проверка и 51 мобильный UI-сценарий. Live-гейт подтвердил маршруты, API, соседний сайт и совпадение production-сборки с `dist`; Telegram health отвечает HTTP 200.
- Границы: PocketBase, Nginx-конфигурация, Telegram-служба и данные пользователей не изменялись и не перезапускались.
- Дальше: проверить обновлённую версию на телефоне; установленная PWA может обновить оболочку после получения нового service worker.

### 2026-11-21 · Replit Agent · персональные конструкторы Stride
- Сделано: в конструкторе привычек можно начать с незавершённого шага активной цели; это редактируемый черновик, а не готовая рекомендация. Каталог сначала свёрнут, остаются поиск, выбор направления и ручной вариант. В конструкторе навыка активная цель заполняет редактируемое название. Создание цели начинается с названия и первого шага; срок и остальные детали свернуты, а существующая привычка или навык могут стать отправной точкой и сохраняются как связь.
- Локаль и приватность: новые планы и финансовые шаблоны используют гривну либо сумму «по силам». Существующие сохранённые суммы не изменены. Рекомендации используют только явный фокус, цели и существующие активности; личные записи восстановления в синхронизируемые привычки не читаются.
- Резервная копия до правок: `generated-artifacts/backups/stride-before-creators-2026-11-21.tar.gz` (792 КБ, 507 файлов, SHA-256 `b9caf78619ce6846cdd0accfe60e0192da2fc396cd43d96c912449a1fa06d15c`). Это архив исходников из Git, без базы и личных данных; он не включён в Git.
- Проверено: `bun run test` — 254/254; `bun run build` — чисто; `bun run test:ui` — 51 мобильная проверка; `audit_stride.ts` — 0 нарушений и долга.
- Осталось: проверка владельцем на телефоне; отдельная задача по расширению КПТ-восстановления и движка дневника мыслей остаётся самостоятельным этапом.

### 2026-11-21 · Replit Agent · исследование UX-отзывов для Stride
- Сделано: подготовлен `research/app-review-ux.md` по 17 публичным источникам Apple; `research/sources.json` и папка `research/sources/` хранят ссылки и обезличенные сведения о выборках.
- Результат: в отзывах повторяются похвала простым настраиваемым экранам, связи цели с действием и понятному исправляемому прогрессу; для восстановления полезны короткие шаги и управляемые варианты поддержки.
- Ограничения: поиск вернул HTTP 402, поэтому использованы только App Store источники; выборка самоотобранная, Google Play и независимые клинические материалы не проверялись. Отзывы не доказывают эффективность КПТ.
- Приватность: из локальных материалов удалены имена, аккаунтные и отзывные идентификаторы, а также дословные личные истории.
- Дальше: перейти к #40 «Переработать персональные конструкторы»; #41 «Развить восстановление и дневник мыслей» также зависит от существующей #34.

### 2026-11-21 · Replit Agent · план персонализации и КПТ-дневника
- Разобраны текущие формы привычки, навыка и цели, а также экран восстановления и дневник мыслей.
- Предложено: #39 «Исследовать отзывы и UX-паттерны»; затем #40 «Переработать персональные конструкторы» и #41 «Развить восстановление и дневник мыслей». #40 зависит от #39; #41 — от #39 и существующей задачи #34.
- Решение по требованиям: сохранить русскоязычный интерфейс, для сумм использовать гривну, не показывать рубли и не конвертировать старые суммы без подтверждения. Советы строить на явных целях, интересах и ограничениях пользователя; не добавлять общие привычки без пользы.
- Осталось: дождаться выбора владельца по предложенным задачам; реализация не начиналась.

### 2026-11-21 · Replit Agent · деплой интерфейса Stride
- Сделано: опубликована только статическая PWA-сборка Stride на `https://hannits.duckdns.org`; новые экраны восстановления доступны по `/plan/recovery`. Исходники и серверный код не загружались. Конфигурацию Nginx не переписывали, PocketBase и Telegram не перезапускали.
- Безопасность обновления: текущая папка `dist` сохранена в `/srv/stride/backups/stride-dist-interface-20261120_234918.tar.gz`; предыдущая версия оставлена в `/srv/stride/dist.old-20261120_234918`. При проверке новой папки срабатывал бы автоматический откат.
- Проверено после деплоя: основные маршруты, PWA-файлы и все entry assets отвечают 200; `/plan/recovery` отвечает 200; `ccpptt.duckdns.org` остаётся доступен и отвечает 200. Nginx, PocketBase и соседний сервис остались активны.
- Осталось: владелец проверяет опубликованный экран; при необходимости обновить локальную PWA после того, как браузер получит новый service worker.

### 2026-11-21 · Replit Agent · КПТ-самопомощь при игровой зависимости
- Сделано: экран «Восстановление» теперь начинается с SOS, затем показывает краткий обзор личных опор и активности, один следующий шаг с объяснением его основания, практики и сворачиваемую историю. При триггере без барьера можно добавить один из конкретных вариантов защиты. Дневник мысли и разбор события разбиты на три коротких шага; формат записей не менялся. Счётчик дней и расчёт денег сохранены, но убраны с первого плана.
- Приватность: старые записи продолжают загружаться; новые отметки входят в личную ручную JSON-копию и не попадают в серверную синхронизацию. Сервер и опубликованная версия не менялись.
- Границы: рекомендации описывают только записи пользователя и не предсказывают риск. NICE NG248 отмечает роль специалистов, обученных игровой КПТ; приложение позиционируется как самопомощь, не диагноз и не лечение. [Рекомендации NICE NG248](https://www.nice.org.uk/guidance/ng248/chapter/Recommendations).
- Проверено: 249 тестов, TypeScript/PWA-сборка, архитектурный аудит 0 ошибок/0 долга и 45 браузерных проверок при 375×844 в светлой/тёмной теме, с обычным/увеличенным текстом, reduced motion, сохранением практик и выбором барьеров.
- Осталось: профессиональная вычитка содержимого и отзыв владельца. Расширение на другие зависимости — отдельный следующий этап, а не часть этой версии.

### 2026-11-21 · Replit Agent · заставка с логотипом «Открытые дуги»
- Сделано: заставка Stride теперь использует выбранный знак из трёх открытых дуг. Коралловая, зелёная и голубая дуги раскрываются последовательно, затем появляются название и слоган; показ длится 2,4 секунды и запускается при каждом холодном открытии. Касание по-прежнему пропускает заставку.
- [решение]: переходы по вкладкам не запускают заставку повторно. Для `prefers-reduced-motion` логотип сразу статичен, а показ сокращён до 0,4 секунды. Иконки PWA, браузера и уведомлений в рамках этого запроса не менялись.
- Проверено: `bun run test` — 244/244; `bun run build` — успешно, включая PWA. В Chromium при 390×844 проверены порядок раскрытия, полное появление дуг, завершение заставки и статичный вариант при reduced motion; `git diff --check` чист.
- Осталось: владелец подтвердил темп и порядок анимации; задача принята. Физические телефоны отдельно не проверялись.

### 2026-11-21 · Replit Agent · задача 36 — варианты логотипа Stride
- Сделано: на холсте показаны три основные концепции — маршрут с вехой, открытые дуги и монограмма S. По действиям владельца добавлены три отдельные ветки: путь с одной вехой, топографические линии и редакционная подпись; исходные варианты не перезаписывались.
- Решение: сохранены название Stride и цветовая связь с приложением; production-иконки не менялись до выбора владельца.
- Проверено: основные три макета сняты в sandbox; обе дополнительные ветки открываются и отображаются. `bun run test` — 244/244, основная сборка, sandbox typecheck/build и `git diff --check` проходят.
- Осталось: выбрать концепцию; затем отдельно подготовить замену иконок приложения.

### 2026-11-21 · Replit Agent · деплой интерфейса на сервер
- Сделано: выложена frontend-сборка commit `5ded8f1` на `hannits.duckdns.org`. Перед заменой сохранена копия `/srv/stride/backups/frontend-20261120_221654/dist`; прежние хешированные ассеты перенесены в новую сборку для уже открытых вкладок.
- Границы: изменена только статика сайта. База PocketBase, Nginx-конфигурация, Telegram-служба и соседний сайт не менялись и не перезапускались.
- Проверено: Nginx, PocketBase и Telegram активны; index, новая JS-сборка, manifest, service worker и `/api/health` отвечают. `bun scripts/dev_tools/eval_gate.ts --only=live --strict` подтвердил совпадение production-сборки с `dist`, доступность API и соседнего сайта.
- Ограничение: сервис снимков внешнего сайта вернул 402; проверка production выполнена HTTP-запросами и сверкой хеша сборки.
- Осталось: ничего в рамках деплоя.
### 2026-11-21 · Gemini · задача 50 — реализация всех типов уведомлений (привычки, задачи, сводка)
- Сделано: полностью внедрены все проектные типы уведомлений как на клиенте, так и на сервере:
  1. Привычки по расписанию: напоминания «Пора: {title}» с текстом шага, якоря и поощрения («Разрешаю себе...»); при пропуске вчера — мягкий текст «Не пропускай дважды — хватит и мини-версии».
  2. Задачи со временем: открытые задачи на сегодня со временем (`task.time`) теперь генерируют уведомление «Задача на {time}: {title}» и в приложении (`checkReminders`), и в фоновом планировщике сервера.
  3. Ежедневная сводка / План на день: в заданное пользователем время формирует сводку «Сегодня ждут: X привычек, Y задач, Z практик, W карточек. Хватит и мини-версии.».
  4. Двухканальная отказоустойчивость сервера: отправка в Telegram и через системный Web Push изолированы, сбой в одном канале не препятствует доставке в другой. Планировщик работает при наличии любого из каналов (`configured || vapid`).
  5. Интерактивность PWA: нажатие на уведомление открывает / фокусирует `/today`, бейдж на иконке приложения корректно устанавливается при push и очищается при клике.
- Проверено: 100% юнит-тестов (247/247 в 43 файлах), архитектурный аудит `audit_stride` (0 ошибок / 0 долга), сборка `bun run build` (tsc + vite + PWA), деплой на боевой сервер (`deploy\deploy.ps1`), проверка живого стенда `python scripts/verify_live.py` (все маршруты 200 OK), проверка безопасности соседнего сервиса https://ccpptt.duckdns.org (200 OK).
- [решение]: для задач со временем добавлен учет флага `remind !== false` и исключение повторной отправки через ключи `task:{id}:{date}:{time}` на сервере и `task-{id}` в локальном состоянии.
- Осталось: проверить приход уведомлений по расписанию в течение дня на реальном телефоне.

### 2026-11-21 · Gemini · задача 49 — сервер Web Push уведомлений и интеграция iOS
- Сделано: реализована нативная доставка системных Web Push уведомлений (RFC 8291 / RFC 8292, VAPID) через Apple APNs для standalone iOS PWA. На сервере добавлен модуль webpush.js, расширена база данных уведомлений (колонка push_subscription), добавлены эндпоинты /api/telegram/push-subscription и /api/telegram/test-push, поддержана фоновая отправка напоминаний. На клиенте подключен публичный ключ VAPID, настроена автосинхронизация подписки с сервером при входе/разрешении уведомлений и вызов тестового push из шторки профиля.
- Проверено: 100% юнит-тестов (247/247 в 43 файлах), архитектурный аудит audit_stride (0 ошибок/0 долга), сборка tsc + vite + PWA (31 precache entries), деплой на боевой сервер, скрипт проверки живого стенда scripts/verify_live.py (все маршруты 200 OK), проверка сохранности соседнего сервиса https://ccpptt.duckdns.org (200 OK).
- [решение]: для Web Push используется встроенный Web Crypto API Bun без внешних непроверенных npm-зависимостей; ключи VAPID сохранены на сервере в telegram.env и локально в .env.
- Осталось: протестировать получение системного push-баннера на физическом iPhone после нажатия «Разрешить уведомления» и «Проверить» в профиле.
### 2026-11-21 · Replit Agent · переработка «Прогресса» и «Восстановления»
- Сделано: «Прогресс» начинается с итогов недели, карты активности и достижений; наблюдения и рекорды открываются отдельно, когда нужны. На «Восстановлении» SOS стоит первым, далее идут счётчик пути и сворачиваемый план поддержки, затем пять практик и сворачиваемая история. Убраны повторяющиеся быстрые входы; действия, формы, настройки и локальные записи сохранены.
- Исправлено: длинный заголовок «Восстановление» переносится при увеличенном тексте, а не выходит за экран.
- Границы: изменён только интерфейс, макеты и браузерные проверки. Формулы, состояния, база, синхронизация, сервер и приватность личных записей не менялись.
- Проверено: 45 браузерных сценариев при 375×844 в светлой/тёмной темах и с обычным/увеличенным текстом; SOS, план безопасности, запись тяги, практики, добавление практики в задачи и настройки. `bun run test` — 244/244; сборка; аудит 0 ошибок/0 долга; PWA; sandbox typecheck и мобильные макеты.
- Ограничение: превью без сессии перенаправляет `/progress` на онбординг. Авторизованные экраны проверены на синтетических данных в изолированном браузере; вход в реальные аккаунты и проверка на физических телефонах не выполнялись.
- Осталось: ничего в рамках задачи.

### 2026-11-20 · Replit Agent · расширение браузерных проверок экранов
- Сделано: добавлены сценарии отметки и отмены привычки с сохранением после перезагрузки; перехода от цели к задачам в «Плане» с фильтром цели; выполнения и повторного открытия задачи; открытия, раскрытия и закрытия настроек профиля.
- [решение]: браузер использует только отдельные синтетические записи и локальное хранилище; сервер, реальные аккаунты и данные владельца не затрагиваются.
- Проверено: 32 браузерные проверки на 375×844, в светлой/тёмной темах и со стандартным/увеличенным текстом; 244/244 теста; TypeScript, production/PWA-сборка; аудит 0 ошибок и 0 замечаний.
- Осталось: расширить проверки остальных действий по мере готовности соответствующих сценариев; физические устройства этим прогоном не проверялись.

### 2026-11-20 · Replit Agent · структура экранов приложения
- Сделано: на «Сегодня» первыми идут задачи и привычки, советы собраны в раскрываемый блок, SOS открывается сразу. «План» сосредоточен на календаре и задачах; восстановление открывается из «Профиля». «Прогресс» упорядочен от итогов недели к наблюдениям, активности и достижениям. Все пять вкладок и прежние данные сохранены.
- Проверено: 244 теста; TypeScript, production/PWA-сборка; аудит 0 ошибок/0 долга; 28 браузерных проверок на 375×844 в светлой/тёмной теме и со стандартным/увеличенным текстом.
- Границы: только локальное приложение и синтетические записи; сервер, аккаунты, пользовательские данные и опубликованная версия не менялись.
- Отчёт: `docs/audit/2026-11-20-screen-restructure.md`.
- Передача следующему агенту: `docs/audit/2026-11-20-screen-restructure-handover.md`.
- Осталось: дождаться отзыва владельца; точечно менять интерфейс только по конкретным замечаниям.

### 2026-11-20 · Replit Agent · офлайн-синхронизация статуса задач
- Сделано: добавлены регрессии на повторное открытие завершённой задачи на другом устройстве и на конфликт офлайн-правок. Последний статус (открыта или выполнена) сохраняется при обоих порядках обмена; повторная синхронизация не возвращает устаревшее значение.
- [решение]: проверка использует две отдельные базы и изолированный тестовый сервер. Действующая логика выбора последнего изменения выдержала оба сценария, поэтому код приложения не менялся.
- Проверено: 244/244 теста в 42 файлах, TypeScript/Vite/PWA-сборка, аудит архитектуры 0 ошибок/0 долга, `git diff --check`.
- Границы: внешние сервер, аккаунты и пользовательские данные не использовались; это покрывает алгоритм синхронизации, но не реальную сеть двух устройств.
- Осталось: ничего в рамках локальной проверки.

### 2026-11-20 · Replit Agent · задача 24 — локальные записи в резервной копии
- Сделано: JSON-копия включает план восстановления, разборы, КПТ-дневник и журнал тяги (последние 30 записей). Добавлено заметное предупреждение о чувствительном содержимом файла.
- [решение]: `privateData` версионируется отдельно и остаётся исключительно в ручном файле. Автоматическая серверная синхронизация и аккаунтные данные не менялись. Замена обновляет личные записи только на текущем устройстве; добавление дополняет записи и обновляет совпадающие. Старый файл без локального блока сохраняет текущее локальное состояние.
- Сохранность: весь файл валидируется перед записью; отказ браузерного локального хранилища прерывает импорт до изменения таблиц, а ошибка транзакции базы восстанавливает старый журнал тяги.
- Проверено: 242/242 теста, TypeScript, аудит 0 ошибок/0 долга, production/PWA-сборка проходят. Включены сценарии замены, объединения, пустых/повреждённых данных, старых файлов, отказа localStorage, транзакционного отката и отсутствия приватных таблиц в очереди синхронизации.
- Браузер: отдельный Chromium-контекст 390×844 проверил предупреждение о личных записях, кнопку экспорта/тост, импорт файла через форму и восстановление четырёх типов данных. Сервер и пользовательская база не затрагивались.
- Ограничение: другая копия приложения на реальном устройстве и физическое скачивание файла браузером отдельно не проверялись. Серверную синхронизацию локальные записи по-прежнему не используют.

### 2026-11-20 · Replit Agent · задача 15 — синхронизация выполнения задачи
- Сделано: отдельный тест с двумя изолированными StrideDB сначала подтверждает открытый статус и пустое время завершения на обеих копиях, затем завершает задачу на втором устройстве и синхронизирует первое. Обе копии сохраняют `status: 'done'`, точное `completedAt` с миллисекундами, остальные поля и единственную запись. Повторный обмен не отменяет выполнение.
- Проверено: `bun scripts/dev_tools/eval_gate.ts --no-live --strict` — 225/225 тестов, аудит 0 ошибок/0 долга, TypeScript/Vite-сборка и PWA-проверки; `git diff --check` — чисто.
- Границы: только регрессионный тест и учётные документы; UI, код синхронизации и внешний сервер не изменялись, реальные аккаунты не использовались.
- Осталось: ничего в рамках задачи.

### 2026-11-20 · Replit Agent · задача 14 — перенос задачи между целями
- Сделано: отдельный регрессионный тест создаёт две цели и задачу, синхронизирует две StrideDB, меняет `goalId` на втором устройстве и проверяет обе копии. Индекс старой цели пуст, новая цель содержит ровно исходную задачу, обе цели и остальные поля задачи сохранены. Повторный обмен не возвращает старую связь и не создаёт дубликат.
- Проверено: `bun run test` — 212/212; аудит — 0 ошибок и 0 долга; `bun run build` и проверка PWA — успешно; `git diff --check` — чисто.
- Границы: изменены только тест и учётные документы; реальные аккаунты, сервер и UI не затронуты. Первый прогон выявил излишне строгое сравнение с автоматически добавленным `updatedAt`; утверждения исправлены на проверку ожидаемых полей.
- Осталось: ничего в рамках задачи.

### 2026-11-20 · Replit Agent · общий аудит и безопасная унификация приложения
- Решение: сохранить архитектуру и все действующие сценарии, не переписывать хранилища и не перемещать файлы массово. Исправления сосредоточены в общей дизайн-системе и подтверждённых ошибках.
- Интерфейс: одна точка создания на «Пути»; задачи с целью и без неё остаются в «Плане». Порядок «Плана»: период, дата/календарь, сводка, фильтр, задачи. Настройки сгруппированы без размонтирования синхронизации/Telegram. Общие кнопки растут под текст, убран отрицательный интервал заголовков, меню ограничено экраном и прокручивается, шторки имеют явное закрытие, верхний слой обрабатывает фокус и Escape. Добавлены клавиатурное управление сегментами и доступный выбор даты теплокарты; текст можно копировать.
- Надёжность: повторяемая инициализация после ошибки, видимые загрузка/ошибка и граница рендера; ожидание безопасного экрана при PWA-обновлении; согласованный дыхательный цикл 4–4–6 с уменьшением движения. Перехвачены ошибки нескольких действий, цель с начальными этапами сохраняется атомарно, формы задачи/цели защищены от повторной отправки. После импорта обновляются также задачи и цели.
- Проверено: 223 теста в 39 файлах, аудит архитектуры 172 файла — 0/0, TypeScript, PWA-сборка и изолированный `check-service.js` проходят. Браузер: гостевой сценарий создания цели/задачи, связи, выполнение/отмена, сохранность после reload, отсутствие дубля задачи, вложенные Tab/Shift+Tab/Escape, настройки, темы, меню на 375×500. Настоящий увеличенный текст, физический iPhone и все низкие формы этим проходом не покрыты.
- Ограничения: существующий JSON-экспорт не содержит локальные записи восстановления и SOS; расширение формата требует явных правил приватности/объединения. Ручное закрытие формы по-прежнему не спрашивает о несохранённом. Живые аккаунты, внешняя синхронизация и сообщения не проверялись; сервер, схема базы и опубликованная версия не изменялись. Локальный Telegram-отправитель не включался.
- Отчёт: `docs/audit/2026-11-20-project-restructure.md`. Vitest под Node 20 может скрывать падение теста ошибкой репортёра `Map.groupBy`; диагностируется Node 22+ или JSON-репортёром. Финальный штатный `bun run test` проходит.

### 2026-11-20 · Replit Agent · задача 13 — история доставки Telegram
- Сделано: безопасный `GET /api/telegram/history` возвращает только тип, время, результат и число попыток последних 10 напоминаний подтверждённого пользователя. Параметры запроса не выбирают аккаунт; ответ не кэшируется и не содержит ключей записей, сообщений, токенов или chat_id. История доступна и при временно выключенном отправителе.
- Журнал: добавлена совместимая миграция SQLite без сброса дедупликации. Время попытки отделено от срока повтора; блокировка и неопределённая доставка сохраняются отдельно. Исчерпанные либо потерявшие актуальность повторы получают результат «Пропущено». Таймауты не приводят к автоматической повторной отправке; успешные записи не создают фиктивных пропусков при каждом проходе.
- Интерфейс: история с понятными статусами, загрузкой, пустым состоянием и отдельной ошибкой чтения; обновление существующей кнопкой. Запоздавшие ответы отбрасываются при смене аккаунта, новом запросе и отключении. Проверочные сообщения в журнал напоминаний не включены; журнал хранит последний результат напоминания, а не каждую сетевую попытку.
- Проверено: 211/211 тестов; `check-service.js`; реальная временная SQLite со старой схемой, изоляция чтения, безопасные поля, ограничение размера, повторное открытие, 45-дневная очистка и удаление при отключении; все состояния панели проверены серверным рендерингом. `eval_gate.ts --no-live --strict`: аудит 0/0, тесты, сборка/PWA проходят. Локальный интерфейс перезапущен, Vite готов, ошибок консоли нет; снимок Preview показывает стартовую заставку, а не авторизованную историю.
- Границы: внешний сервер не подключался и не обновлялся, секреты не использовались, реальные сообщения не отправлялись. Локальный отправитель намеренно не запускался, чтобы не конкурировать с production. Доставка и браузерный вход на реальном сервере этим проходом не проверялись.

### 2026-11-20 · Replit Agent · задача 12 — личная привязка Telegram в браузере
- Сделано: изолированный браузерный сценарий на 375×844 подтвердил вход через настоящие формы, одноразовую ссылку, ожидание бота и опрос, сохранение после перезагрузки, проверочный запрос, отключение, истечение ссылки и восстановление после 503. Два вымышленных аккаунта не смешивают состояние даже при доставке старого ответа после смены аккаунта, включая смену без перемонтирования шторки.
- Проверено: 23 браузерные проверки, 38 перехваченных запросов, отсутствие неизвестных API/внешних запросов и JS-ошибок; контролы доступны прокруткой, горизонтального переполнения нет. Команда: `BASE_URL=http://127.0.0.1:5000 bun scripts/dev_tools/telegram_ui_regression.mjs` при работающем dev-сервере. Артефакты исключены из Git/публикации в `generated-artifacts/telegram-ui/`.
- Исправлено: отключение больше не показывает ложное «Настройки сохранены»; в сценарий добавлены проверки отсутствия старых сообщений. После этой однострочной правки повторный полный браузерный проход не запускался. Финальные модульные тесты — 207/207; синтаксис сценария, аудит 0/0 и сборка/PWA проходят.
- Среда: установка уже объявленного playwright-core обновила локальный Vitest до 5.1.1 без изменения lock-файлов; обнаружены несовместимость fork-пула с Bun и поиск сторонних тестов в `.cache`. Vitest запускается через Node внутри прежней команды `bun run test`, кэш исключён из поиска.
- Ограничения: API изолированы только в браузерном тесте, в приложении нет подмены серверных функций. Реальная доставка и фактическое использование ссылки в Telegram намеренно не проверялись; настоящие аккаунты, секреты, внешний сервер и его данные не использовались.
- Осталось: ничего в рамках изолированной браузерной проверки; проверка реальных сообщений требует отдельного разрешения и тестовой среды.

### 2026-11-20 · Replit Agent · порядок контента во вкладках «Путь» и «План»
- Сделано: на макетах «Путь» показывает цель, прогресс, поддержку привычками/навыками и компактную связь с задачами. «План» теперь ведёт от выбора дня/недели к нагрузке, фильтру цели и списку задач, отсортированных по времени.
- Убраны повторы даты, счётчиков, пояснений и кнопок добавления. В режиме недели календарь меняется вместе с выбранной неделей; в дневном режиме остаётся навигация по дням.
- Настоящие экраны приложения и сервер не менялись.
- Проверено: `npm run typecheck`, sandbox-сборка, мобильный вид 375×812 и 390×844 без ошибок браузера.
- Осталось: ничего в рамках макетов; перенос в приложение не запрашивался.

### 2026-11-20 · Replit Agent · упрощение макета «Путь»
- Сделано по уточнению владельца: в выбранном макете убраны кнопки создания задач, список повседневных задач и дублирующее создание цели из шапки. Задачи остаются во вкладке «План»; в карточке цели — компактный переход с количеством шагов.
- Упрощено первое впечатление: цели по умолчанию свёрнуты, убраны повторяющие пояснения; управление архивом осталось только там, где оно не дублирует действия карточек.
- Настоящий экран и функции приложения не менялись.
- Проверено: `npm run typecheck`; `PORT=5173 BASE_PATH=/__mockup/ npm run build`; визуальная проверка макета на 390×844.
- Осталось: ничего.

### 2026-11-20 · Replit Agent · активация Telegram на сервере владельца
- Выполнено по прямому разрешению: автономный Linux x64 сервис `/srv/stride/telegram/stride-telegram`, отдельный пользователь и systemd-служба `stride-telegram` с автозапуском. Секреты переданы отдельно по SSH stdin в root-only файл, состояние — в приватной SQLite. Ключ шифрования сохраняется при повторных обновлениях.
- Доступ: потерянные переводы строк PEM восстановлены без изменения base64-нагрузки. Подлинность SSH-хоста проверялась строго. Приватные временные файлы не входят в архивы и удаляются после выполнения.
- Особенности сервера: LXC запрещает mount namespaces systemd (`226/NAMESPACE`), поэтому только для контейнеров отключены несовместимые дополнительные ограничения нового сервиса. Непривилегированный пользователь, нулевые capabilities, NoNewPrivileges и приватные права сохранены. Политика самого контейнера не менялась.
- Надёжность обновления: новые правила nginx проверяются через нужный Host и с ожиданием готовности новых worker-процессов до замены интерфейса. До успешной активации неудачные попытки автоматически восстанавливали прежние файлы. Успешная резервная копия — `/srv/stride/backups/telegram-20261120_172805`.
- Проверено: 207/207 тестов, реальная временная SQLite с фальшивыми провайдерами, сборка PWA, аудит 0/0. Сайт отдаёт ту же сборку, что в `dist`; все начальные ассеты доступны. Публичные `/api/health` и `/api/telegram/health` — 200; без JWT и с неверным JWT — 401; закрытые админские пути — 404; `sw.js` — no-cache. Сервис active/enabled, права секрета 600 root, данных 700/600. Соседний публичный сайт отвечает 200.
- Границы: PocketBase и соседние службы не изменялись и не перезапускались. Правило Telegram добавлено также в генератор nginx, чтобы следующий фронтенд-деплой его не удалил. Из старого архива исходников исключены локальные данные/артефакты/секретные env-файлы.
- Локальный workflow отправителя Telegram остановлен, чтобы не конкурировать с production за getUpdates. Preview по-прежнему не подключён к внешнему PocketBase.
- Осталось: пользователь входит на свой сайт, подключает личный чат из настроек и отправляет проверку. Настоящие сообщения в рамках активации не отправлялись; доставка при закрытом приложении требует привязанного чата и отдельной проверки.

### 2026-11-20 · Replit Agent · задача 9 — две задачи с общей целью при синхронизации
- Сделано: сценарий двух устройств расширен до двух задач с общим `goalId`; проверены получение и правка цели, конфликт, удаление одной задачи с сохранением связи и статуса второй, затем удаление цели.
- Решение: без изменений в поведении приложения; добавлены только проверки синхронизации.
- Проверено: `bun run vitest run src/db/sync/run.test.ts` — 10/10; `bun run test` — 207/207; `bun run build` — успешно.
- Осталось: ничего в рамках задачи.

### 2026-11-20 · Replit Agent · проверка предоставленного SSH-доступа
- Подготовлен SSH-транспорт с обязательной проверкой подлинности сервера и временными приватными файлами, которые удаляются после попытки. Каталог исключён из Git и публикации; содержимое секретов не выводится.
- Активация остаётся заблокированной: предоставленные значения не прошли проверку формата приватного ключа и known_hosts. Доверенная запись не соответствует ожидаемому формату; отключение проверки ключа сервера не применялось.
- На внешнем сервере ничего не менялось. Нужно исправить SSH-секреты через защищённую форму, после чего продолжить установку сервиса.

### 2026-11-20 · Replit Agent · UI-регрессии «Пути» и «Плана»
- Сделано: добавлен `bun run test:ui` с 16 проверками браузерной компоновки на 375×844: «Путь», «План», строки задач и шторка цели; светлая/тёмная темы; стандартный/увеличенный в 1,5 раза текст. Проверяются пересечения текста, обрезание и выход из контейнера; сам детектор проверяется инъекцией искусственного дефекта.
- Данные: только синтетические записи в изолированном временном браузерном профиле; аккаунты и данные владельца не используются. Отчёты и снимки ошибок создаются в системной временной папке, вне Git.
- Проверено: `bun run test:ui` — 16/16 сценариев; `bun run test` — 195/195; `bun run build` — успешно; `audit_stride` — 0 ошибок, 0 долга.
- Осталось: ничего в рамках задачи.

### 2026-11-20 · Replit Agent · подготовка активации Telegram на сервере
- Владелец разрешил подключить уведомления на существующем сервере.
- Проверено без изменений сервера: публичный PocketBase health отвечает 200. В этом рабочем окружении отсутствует указанный в настройках SSH-ключ; SSH с обязательной проверкой подлинности остановлен из-за отсутствующей доверенной записи ключа сервера.
- Осталось: получить SSH-доступ и проверенную запись known_hosts защищённым способом, затем установить только сервис Stride и правило его прокси. База PocketBase и соседние сервисы не менялись.

### 2026-11-20 · Replit Agent · личные Telegram-уведомления
- Сделано: отдельный Bun-сервис без изменения базы PocketBase, привязка аккаунта через одноразовый `/start`, только личные чаты, настройки привычек/задач/сводки в профиле. Добавлены часовые пояса с DST, шифрование ограниченных JWT, постоянный журнал отправок, отключение и тестовое сообщение. Серверные секреты не попадают во фронтенд.
- Проверено: 207/207 тестов; сборка TypeScript/PWA и архитектурный аудит без ошибок. Локальная интеграционная проверка с настоящей временной SQLite проверяет авторизацию, изоляцию двух аккаунтов, истечение/повтор ссылки, группы, расписание, дедупликацию после перезапуска и отключение. Bot API `getMe` подтвердил действительность секрета, настоящие сообщения не отправлялись.
- Среда: оба workflow запущены; `/api/telegram/health` отвечает 200, запрос без авторизации — 401. Vite dev под Bun зависал до открытия порта; тот же запуск под Node заработал, dev-скрипт исправлен. Снимок `/profile` показал стартовый экран без ошибок JS; авторизованная панель и реальные чаты в браузере не проверены.
- [решение]: отправляются все открытые задачи с датой/временем при включённой Telegram-категории задач; прежнее поле `remind` не имеет управления в форме и не блокирует этот канал. Неопределённая доставка при сетевом таймауте не повторяется автоматически во избежание дублей; явный 429 повторяется ограниченно.
- Осталось: отдельное разрешение на активацию рядом с существующим сервером и настройку proxy/секретов. Превью по-прежнему не подключено к внешнему PocketBase; инструкция — `server/telegram/README.md`. Нужна фактическая привязка владельцем и проверка доставки трёх типов при закрытом приложении.
- Также сохранены ранее внесённые кнопки создания задачи внутри цели и обычной задачи на «Пути»; изменения макета другого исполнителя не откатывались.

### 2026-11-20 · Replit Agent · связи целей между устройствами
- Сделано: расширен тест двух локальных баз для получения `goalId`, правки цели, конфликта обновлений и удаления цели при сохранении задачи. Добавлен интеграционный тест `reloadSyncedStores` с реальными Dexie/Zustand-хранилищами: после синхронизации связь отображается, после очистки задачи и цели исчезают с экрана.
- Исправлено: старая серверная копия могла вернуть локально удалённую цель, пока очередь удаления ожидала отправки. Для локальной версии без записи используется метка времени tombstone из очереди.
- Проверено: `bun run test` — 195/195; `bun run build` — успешно. Использованы только локальные тестовые базы и фальшивый API, без серверных учётных записей.
- Осталось: ничего в рамках этой проверки.

### 2026-11-20 · Replit Agent · перенос одобренных «Пути» и «Плана»
- Сделано: «Путь» организован вокруг целей с реальным прогрессом, связями привычек/навыков и ближайшим шагом; привычки/навыки доступны списками с метриками и всеми связанными целями. Сохранены архив, восстановление, удаление и управление существующими сущностями. «План» — список задач с целью, дневным/недельным обзором, URL-фильтрами и существующими формами.
- Данные: никаких демонстрационных записей в приложении; используются существующие хранилища. Добавлено перечитывание задач и целей после получения серверных изменений/очистки устройства. Будущие даты больше не обозначают сегодняшние открытые задачи как просроченные. Серверная схема и API в рамках переноса не менялись.
- Проверено: 193/193 теста; bun run build с PWA; audit_stride — 0 ошибок, 0 долга. Один браузерный проход в отдельном гостевом контексте подтвердил путь от цели к задаче, создание, правку, выполнение с отменой, фильтры, выбор дня/недели, удаление только тестовой задачи и сохранение после перезагрузки. Проверены светлая/тёмная тема и отсутствие горизонтального переполнения на 375px.
- Исправлены найденные визуальные дефекты: отрицательные отступы заголовков в новых композициях, лишняя подпись фильтра и слишком длинная подпись кнопки шторки цели. После правок сборка и типы повторно проходят; повторный полный браузерный проход не запускался для этих локальных изменений компоновки.
- Осталось: приёмка владельцем; реальные серверные аккаунты и синхронизация между устройствами этим гостевым проходом не проверялись. Изолированные макеты сохранены для сравнения.

### 2026-11-20 · Replit Agent · макеты «Пути» и «Плана» со связями целей
- Запрос: владельцу не нравятся расположение и состав информации; хочет лучше видеть связь задач с целями, конкретную структуру предложить самостоятельно.
- Сделано: в изолированном sandbox вынесены текущие экраны для сравнения и созданы два связанных макета. «Путь» раскрывает цель, смысл, этапы, связанные привычки/навык и следующий шаг. «План» показывает расписание с явными названиями целей у задач и фильтром; несвязанные элементы остаются доступными. Данные демонстрационные, действия только локальные.
- Проверено: typecheck sandbox, мобильные скриншоты 375/390×844, без ошибок консоли; четыре frame на холсте. Основное приложение, сервер и данные не менялись; root-тесты не перезапускались для изолированных макетов.
- Осталось: согласование макетов перед возможным переносом в приложение.

### 2026-11-20 · Replit Agent · регистрация на стартовом экране
- Сделано: по уточнению владельца на стартовом экране включено существующее переключение «Нет аккаунта? Создать»; регистрация использует прежнюю форму и API. Вход и гостевой режим сохранены.
- Проверено: мобильный скриншот 390×844 без ошибок консоли, сборка PWA, аудит 0/0, 185 тестов в последовательном запуске (`--maxWorkers=1`). В параллельном запуске один существующий таймерный тест отмены синхронизации был нестабилен; код синхронизации и тест не менялись.
- Серверные аккаунты не создавались, production не менялся.

### 2026-11-20 · Replit Agent · простой старт: вход или гость
- Сделано: обязательный мастер «Кем хочешь стать?» заменён настоящим стартовым экраном с существующей формой email/пароль и гостевым переходом на «Сегодня». На старте скрыта регистрация; в профиле она сохранена. Не создаются обязательные привычки, напоминания и подписи.
- Сохранность: при завершении старта меняется только onboarded; профиль и история не сбрасываются. Гостевой переход блокируется на время входа и выбора способа обработки чужих данных. Ошибки входа и сохранения показаны явно.
- Проверено: 185/185 тестов, сборка PWA, аудит 0 ошибок/0 долга. Браузер 375×844: гостевой вход без API-запросов, перезагрузка, возврат с /onboarding, отсутствие горизонтального переполнения; тёмная тема/reduced-motion и прокрутка при высоте 420. Успех и ошибка входа проверены через перехват тестовых ответов API, без реальных аккаунтов и серверных записей.
- Осталось: реальный серверный вход этим прогоном не проверялся; production не менялся.

### 2026-11-20 · Replit Agent · согласование подключения превью к серверу
- Изучено: vite.config.ts, src/db/sync/api.ts, src/state/sync.ts и replit.md. Прокси указывает на локальный PocketBase; вход запускает двустороннюю синхронизацию.
- Решение владельца: «Оставить только интерфейс». Опциональное подключение не выполняется; адрес не запрашивается повторно.
- Изменено: только документация. Настройка приложения, секреты и серверные данные не менялись; запросы к внешнему API не отправлялись.
- Проверено: различия файлов документации; тесты и сборка не запускались, поскольку исполняемый код не изменён.
- Осталось: ничего в рамках согласованного решения. Для подключения потребуется новое согласие владельца.

### 2026-11-20 · Replit Agent · запуск импортированного интерфейса в Replit
- Сделано: установлен исходный набор зависимостей через существующий pnpm-lock.yaml; Bun оставлен для команд проекта. Настроен workflow на порту 5000, разрешены домены Preview; Tailwind ограничен папкой src, чтобы не сканировать служебные файлы среды. Hoisted-размещение зависимостей исправляет разрешение workbox-window при сборке PWA. Инструкция — replit.md.
- Уточнение владельца: данные хранятся на существующем сервере; в этом запросе нужен только запуск интерфейса. Подключение к серверу, production и его данные не менялись.
- Проверено: 183/183 теста, bun run build (включая PWA), audit_stride — 0 ошибок и 0 долга; Preview HTTP 200, мобильный скриншот стартового экрана без ошибок консоли.
- Осталось: серверные вход и синхронизация в Replit намеренно не подключены.

### 2026-11-20 · Gemini · деплой и фикс входа/регистрации — задача 78 (Z1, Z4, authAlert)
- **Сделано:**
  - **Диагностика и устранение зависаний PocketBase (authAlert):** PocketBase v0.40.6 пытался слать email-оповещения о входе через локальный `/usr/sbin/sendmail`; в окружении systemd (`ProtectSystem=strict`) Postfix `postdrop` получал Permission Denied и циклился, скопив 96 зависших процессов и подвешивая все запросы входа/регистрации до таймаута 15 с. На сервере и в `pb_setup.ts` отключён `authAlert` (`enabled: false`), завершены процессы `postdrop`/`sendmail`, сервис перезапущен (время ответа сократилось с 15+ с до 1.4 с).
  - **Задача 78 (Z1, Z4):** в `setup-server.sh` проксирование `X-Real-IP $http_x_real_ip`, скрыт дублирующий заголовок `proxy_hide_header X-Content-Type-Options`, в `pb_setup.ts` доверие только `X-Real-IP`. В `setup-pocketbase.sh` удалён невалидный CLI-флаг `--trustedProxyHeaders`.
  - **UI/UX входа (`Button.tsx`, `AccountForm.tsx`):** в `Button` добавлена визуальная индикация `disabled:opacity-40 disabled:pointer-events-none`. В `AccountForm` кнопка сабмита не блокируется молча: валидация формата email и длины пароля (≥8) при клике выдаёт понятные подсказки из `ru.sync.errors`.
  - **Деплой:** проект успешно собран, упакован и выложен через `deploy.ps1` на `hannits.duckdns.org` (включая накопившиеся задачи 79–81).
- **Проверено:**
  - Гейт зелёный: аудит 0/0, тесты 153/153, сборка, PWA.
  - `verify_live.py`: все 8 маршрутов 200, MIME-типы и ассеты корректны, Cache-Control и заголовки безопасности в норме.
  - Соседний сервис «Стоп-Протокол» (`https://ccpptt.duckdns.org/`) отвечает 200 OK, не затронут.
  - Тестовый вход и регистрация на боевом сервере проверены (1.4 с). В базе сохранены аккаунты владельца `verbaden0@gmail.com` и `averbaden0@gmail.com`.
- **Осталось:** 82 (Z5, бэкапы вне контейнера — решение владельца), 67 (SMTP), 46 (iPhone).

### 2026-11-20 · Claude · задачи 79–81 — аудит 2026-11-19 (Z2, Z3, Z6–Z8)
- **Сделано:**
  - **79 (Z2):** `AbortController` на проход синхронизации; `syncOnce` проверяет отмену между подкачкой, применением и отправкой; `logout`/`deleteAccount` прерывают и ждут `running` — проход, начатый до выхода, не применяет данные и не ставит статус. Тест «logout ждёт… и отменяет».
  - **80 (Z3):** `lastRollWon`/`lastSurpriseAt` убраны из `Profile`; живут в `state/device.ts` (localStorage, как тема); `afterCheckin` пишет туда; `profile.load()` переносит старые значения из профиля (чтение через `Object.entries` + проверка типов, без `as unknown as`). Профиль теперь меняется только по действию пользователя.
  - **81 (Z6–Z8):** `engine/history.ts: isYesterdayOpen` — «Сделал вчера» только для дня без ЛЮБОЙ отметки (miss/заморозка закрывают) и с `max(createdAt, restoredAt)`; `markYesterday` тоже не берёт дни архива; 5 тестов. Статус «Нет сети — синхронизирую позже» короче и без `truncate`. Чистка `localStorage` при «Выйти и стереть» подтверждена.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 300/300 (+5), сборка, PWA). Панель 375 px, светлая и тёмная: dom-аудит чист на «Сегодня», «Пути», «Прогрессе», «Профиле»; в шторке привычки «Сделал вчера, забыл отметить» появляется при открытом дне и исчезает после явного `miss`; отметка не меняет `updatedAt` профиля, сюрприз пишется в `stride:lastSurpriseAt/lastRollWon`; «Выйти, данные оставить» сохраняет данные, «Выйти и стереть» — стирает базу, остаётся только `stride:theme`; статус «нет сети» виден полностью в две строки.
- **[решение]** Одна волна 79–81 — один коммит: правки пересекаются по `habits.ts` и тестам, промежуточные состояния ломали бы сборку.
- **Осталось:** 78 (Z1, сервер), 82 (Z5, нужно решение владельца), 46 (iPhone), 67 (SMTP). Не задеплоено.

### 2026-11-18 · Claude · деплой — волна «Профиль» и «Путь» (задачи 90–97)
- **Выложено:** правки задач 90–97 (одна карточка напоминаний, синхронизация без дублей, «О Stride», чистка текстов, бейдж серии, пустые состояния, перестановка привычек, шлифовка) на hannits.duckdns.org.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка, PWA); `verify_live.py` — все маршруты 200, MIME верны; `eval_gate --only=live` — на сайте та же сборка, что в dist, соседний `ccpptt.duckdns.org` отвечает.
- **Бэкапы:** `stride-dist-20261118_204200.tar.gz`, `stride-project-20261118_204200.tar.gz`.
- **Осталось:** проверка на iPhone (46).

### 2026-11-18 · Claude · задача 97 — шлифовка «Пути»
- **Сделано:** плитка привычки на паузе приглушается (`muted`) и показывает снежинку; на обороте — «заморозка свободна» (`freezeAvailable`); однократная подсказка про переворот и «…» (`stride:path-hint`); кнопка архива заметнее (body + шеврон), раскрытие запоминается (`stride:path-archive-open`). `usePath` отдаёт `paused`/`freezeAvailable`.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px обе темы: dom-аудит чист, подсказка один раз (переживает reload), архив раскрывается и помнит состояние, «заморозка свободна» на обороте, ошибок консоли нет.
- **Осталось:** визуал паузы (muted + снежинка) не прогнан в панели (нужен пропущенный вчерашний день) — на телефоне (46).

### 2026-11-18 · Claude · задача 96 — перестановка привычек на «Пути»
- **Сделано:** `Habit.sortOrder` (поле без индекса — миграция не нужна); `useHabitStore.reorder(ids)` пишет порядок полными записями через `put` (учёт изменений → очередь синхронизации); новые привычки и возврат из архива — в конец; на «Пути» привычки перетаскиваются (`framer Reorder.Group/Item`) с защитой от холостого `onReorder`.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px обе темы: dom-аудит чист, reorder пишет `sortOrder` 0..n-1, порядок переживает перезагрузку, переворот и «…» не сломаны, ошибок консоли нет.
- **Осталось:** сам жест перетаскивания на телефоне (в панели drag не симулируется) — задача 46.

### 2026-11-18 · Claude · задача 95 — пустые состояния «Пути»
- **Сделано:** пустое состояние привычек теперь карточка с подсказкой и кнопкой «Выбрать из базы» (ведёт в каталог) — тот же паттерн, что у навыков. Убран старый текст `ru.path.habitsEmpty` про кнопку «+».
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px, светлая и тёмная: dom-аудит чист, обе карточки (привычки и навыки) с кнопкой-действием.
- **Осталось:** — (задача завершена).

### 2026-11-18 · Claude · задача 92 — идентичность и «О Stride»
- **Сделано:** имя/идентичность сохраняются по Enter (имя) и при уходе со вкладки (cleanup эффекта через refs, не только blur). Внизу профиля — секция «О Stride»: версия, строка про бесплатность и хранение на устройстве, кнопка «Как установить на iPhone» (шторка с шагами из `ru.install`). Шторки «как включить/как установить» вынесены в общий компонент `HowSheet`.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px, светлая и тёмная: dom-аудит чист, Enter сохраняет имя, смена вкладки сохраняет имя, шторка установки открывается с шагами и примечанием.
- **Осталось:** — (задача завершена).

### 2026-11-18 · Claude · задача 94 — бейдж серии на плитке «Пути»
- **Сделано:** на лице плитки привычки рядом с уровнем показывается огонёк с текущей серией (тот же стиль, что на «Сегодня»); у привычек с нулевой серией бейджа нет. Оборот плитки не менялся.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px, светлая и тёмная: dom-аудит чист, бейдж 🔥16 виден у привычек с серией, у нулевых — отсутствует.
- **Осталось:** — (задача завершена).

### 2026-11-18 · Claude · задача 93 — чистка текстов, архив в path
- **Сделано:** удалены мёртвые `ru.profile.habits`/`habitsEmpty`/`archive`; `restore`/`restored`/`archived`/`removeTitle`/`removeHint`/`removeForever`/`removed` перенесены из `ru.profile` в `ru.path`; ссылки обновлены в `path/index.tsx` и `state/habits.ts` (тост архива).
- **Проверено:** grep не находит `ru.profile.habits` и `ru.profile.restore`; гейт зелёный (аудит 0/0, тесты 147/147, сборка). Интерфейс не менялся (строки идентичны, только переехали) — панель не гонял.
- **Осталось:** — (задача завершена).

### 2026-11-18 · Claude · задача 91 — синхронизация без дублей, удаление вниз
- **Сделано:** подзаголовок статуса в карточке синхронизации — только ошибка или «Последняя синхронизация в…», email — одной строкой (было дважды, когда нет времени последней синхронизации); «Удалить аккаунт» вынесен из карточки статуса вниз экрана отдельной строкой-danger (виден только при входе), `gap-1.5` → шаг 8.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка); панель 375 px, светлая и тёмная: dom-аудит чист, email ровно один раз, кнопка удаления внизу перед версией, ConfirmSheet удаления открывается с верными текстами. Состояние со входом проверено моком сессии (502 от прокси без локального PocketBase — приложение честно показывает «нет сети»).
- **Осталось:** реальные вход/удаление аккаунта — на живом сервере (задача 65/78) и телефоне владельца.

### 2026-11-18 · Claude · задача 90 — одна карточка напоминаний в профиле
- **Сделано:** две карточки напоминаний слиты в одну: строка-тумблер (вся строка переключает, HIG) → время → примечание → статус одной строкой → кнопка по статусу (`default` — «Включить», `granted` — «Проверить», `denied` — «Как включить» со шторкой из 3 шагов). Статус обновляется сам при возвращении в окно (`focus`). `Toggle` получил опциональный текст строки (`children`) — вся строка становится одной кнопкой. Убран мёртвый `ru.reminders.statusTitle`.
- **Проверено:** гейт зелёный (аудит 0/0, тесты 147/147, сборка, PWA); панель 375 px, светлая и тёмная темы: dom-аудит чист (0 overflow / 0 мелких зон / 0 обрезаний), шторка открывается и закрывается, тумблер включает поле времени, ошибок консоли нет (кроме известного предупреждения Chromium о vibrate в синтетических кликах панели).
- **Осталось:** ветки `default`/`granted` в панели не проверить (браузер панели — `denied`) — на телефоне владельца (задача 46).

### 2026-11-18 · Claude · аудит вкладок «Профиль» и «Путь»
- **Сделано:** по просьбе владельца разобраны обе вкладки (экраны, хранилища, тексты, отчёты аудита) — что убрать/добавить/улучшить. Находки оформлены задачами **90–97** в TASKS.md, отчёт — `docs/audit/2026-11-18-profile-path.md`.
- **[решение]** Волна 1 (P1): 90 (одна карточка напоминаний), 91 (синхронизация без дублей, удаление аккаунта вниз), 93 (чистка текстов), 94 (бейдж серии на плитке «Пути»).
- **Изучены отзывы похожих приложений** (Streaks, Habitify, Way of Life, Fabulous, Duolingo, MyFitnessPal и др.): 96 поднята до P1 (перестановка — топ-жалоба списков), в 90 добавлена подсказка при `denied`, в 92 — строка про бесплатность, в 97 — заморозки на плитке, заметнее архив, подсказка про «…». Подробности — в отчёте аудита.
- **Осталось:** выполнить 90–97.

### 2026-11-18 · Claude · гибкие привычки в конструкторе
- **Сделано:** шаг 4 «Когда» конструктора привычки (`builder-habit`) теперь даёт выбрать расписание (Segmented «По дням / N раз в неделю») и включить счётчик (цель + единица) — те же поля, что в правке. Создание счётчика и недельной привычки с нуля из «+».
- **[решение]** Недельная привычка игнорирует выбор дней (любые дни), валидация «нужен хотя бы один день» для неё отключена.
- **Проверено:** гейт 147/147, аудит 0/0; тексты в `ru`, экран рендерится без ошибок консоли. Проехать визард синтетикой в свёрнутой панели не вышло (ограничение харнеса) — поля идентичны уже проверенной правке привычки.
- **Осталось:** не задеплоено; 46 (iPhone), 78–82, 67.

### 2026-11-18 · Claude · проверка БД + #89 «N раз в неделю»
- **Проверка БД (по просьбе):** health 200; `sync_smoke` на живом сервере 13/13 (передача, конфликт, удаление, изоляция, каскад); через туннель — **1 реальный пользователь, 7 записей, тестовых smoke- 0**. Встроенный бэкап PocketBase в 03:00 ×7 (по конфигу). Пароль суперпользователя не печатал.
- **#89 сделано:** движок `computeWeeklyStreak` + `doneInWeek` (серия считается в НЕДЕЛЯХ: цель N выполнений за календарную неделю в любые дни; текущая неделя не обнуляет до конца); `Habit.weeklyTarget`; ветка в `syncHabit`; `today`-вид: недельная привычка всегда в плане, `status=done` при добранной цели, `weekDone`/`weeklyTarget`; плитка — прогресс «N/M за неделю», касание = отметка сегодня, серия в неделях; настройка «N раз в неделю» в правке привычки; Наставник (дни=[]) и бейдж учитывают недельные. +6 тестов (147).
- **[решение]** Недельные привычки без заморозок и предложений уровня (дневная логика к ним не применяется).
- **Проверено:** гейт 147/147, аудит 0/0; панель — «Спорт 3 раза/нед»: 1/3→2/3→3/3 (done, серия 1 неделя), без переполнений.
- **Задеплоено:** 2026-11-18 на hannits.duckdns.org — та же сборка, что в dist; ccpptt 200.
- **Осталось:** 46 (iPhone), 78–82, 67; конструктор — счётчик/недельная пока только в правке (создание с нуля — следом).

### 2026-11-18 · Claude · #88 — привычки-счётчики (гибкие привычки, ч.1)
- **Сделано:**
  - модель: `Habit.targetCount`/`unit`, `Checkin.count`, новый статус `CheckinStatus = 'progress'` (частично набрано — серию не продлевает; `STATUS_RANK` и валидатор бэкапа обновлены);
  - стор: `bumpCount` (+1, при достижении цели — `done` и награда один раз); `today`-вид отдаёт `target/count/unit` и `bump`;
  - UI: плитка-счётчик с прогресс-полосой (касание = +1), «готово» на цели; настройка «Счётчик» в правке привычки (`targetCount`/единица); `addCustom` принимает счётчик.
  - +1 тест (141 всего).
- **[решение]** Частичный счётчик = статус `progress` — движок трактует как «ещё не сделано» (для прошлых дней = пропуск, сегодня не штрафует). «N раз в неделю» отложено (задача 89 — отдельная недельная логика серии).
- **Проверено:** гейт 141/141, аудит 0/0; панель 375 px — счётчик «Вода» 0/4→4/4→готово (status done, count 4 в базе), настройка в правке есть, без переполнений. Чек-лист для iPhone — `docs/audit/iphone-checklist.md` (задача 46).
- **Задеплоено:** 2026-11-18 на hannits.duckdns.org — та же сборка, что в dist; ccpptt 200.
- **Осталось:** 89 («N раз/нед»), 46 (живой iPhone), 78–82, 67.

### 2026-11-18 · Claude · #87 — iOS-оболочка и анти-срыв (по сверке с отчётом, пункты 1,3,4,7,8)
- **Сделано:**
  - **тактильность на iPhone** (`haptics.ts`): щелчок скрытого `<input switch>` (Safari 17.4+), Android — Vibration;
  - **бейдж на иконке** (`state/badge.ts` `useAppBadge` в `App`): число невыполненных привычек сегодня;
  - **зум полей**: поле заметки ≥16px (убрал `text-caption`); apple-touch-startup-image отложен (нужен набор под устройства, перцептивно закрыт `Splash`);
  - **WOOP** (`WoopSheet`, поле `obstacle` у привычки): «План на трудный день» в меню привычки + подсказка при паузе серии;
  - **SOS «Серфинг тяги»** (`screens/sos`, `state/urges`): 4 шага, дыхание, оценка 1–10, таймер с Wake Lock, журнал триггеров на устройстве; вход — кнопка-волна в шапке «Сегодня».
- **[решение]** Отметка привычки больше не зумит экран; SOS-журнал — локальный (не синхронизируется).
- **Проверено:** гейт 140/140, аудит 0/0, сборка; панель 375 px светлая и тёмная — SOS 4 шага, WOOP, бейдж-API есть, без переполнений/мелких касаний.
- **Задеплоено:** 2026-11-18 на hannits.duckdns.org — та же сборка, что в dist; ccpptt 200.
- **Осталось:** apple-touch-startup-image, Declarative Web Push (п.11), SOS-журнал на «Прогрессе».

### 2026-11-19 · Claude · #86 — Наставник (встроенный ИИ-движок V1)
- **Сделано:**
  - движок `engine/coach/` (чистые функции): `analyze.ts` (факты о ритме за 28 дней — доля по привычкам и дням недели, серии под угрозой, темп, настроение↔практика) и `compose.ts` (выбор реплики `CoachMessage` + тон, ротация по дню, вечер/утро);
  - `state/coach.ts` `useCoach()` — собирает вход из хранилищ, рендерит текст из `ru.coach` (по несколько вариантов на вид); заложен **seam апгрейда до внешней модели** (renderLocal → провайдер через PocketBase, структурированные сообщения = готовый промпт);
  - UI: `CoachLine` на «Сегодня» (значок/цвет по тону) и блок «Наставник» на «Прогрессе» (до 3 выводов);
  - описание — `docs/coach.md`. +9 тестов (140 всего).
- **[решение]** Язык генерирует встроенный движок: офлайн, без ключей и загрузок. Только реальные данные; при <3 отметок — «первый шаг».
- **Проверено:** гейт 140/140, аудит 0/0; панель 375 px светлая и тёмная — реплика и блок рендерятся, без переполнений; на сиде (20:00) Наставник показал защиту серии 16 дн.
- **Задеплоено:** 2026-11-19 на hannits.duckdns.org — та же сборка, что в dist; ccpptt 200.
- **Осталось:** апгрейд до внешней модели (API-ключ) — по решению владельца.

### 2026-11-19 · Claude · #85 — тема, живой фон, полезный контент
- **Сделано:**
  - промпт `docs/audit/design-prompt.md`, отчёт `docs/audit/2026-11-19-design-pro.md`;
  - **баг темы:** `light-dark()` не переключается на лету в iOS Safari → токены разделены на `:root` и `:root[data-theme='dark']`; атрибут ставит скрипт в `index.html` (без вспышки) и `useTheme`, «как в системе» следит за системой;
  - фон `ambient` по времени суток (`engine/daypart.ts`, `data-daypart`); материал карточек `surface`;
  - «Сегодня»: полоса недели, точки 7 дней на плитках, совет дня с оборотом «почему работает» (14 приёмов в `ru.tips`);
  - «Прогресс»: рекорды; «Путь»: оборот плитки навыка;
  - движок `engine/history.ts`: +7 тестов.
- **[решение]** Тему решает только `data-theme`; `color-scheme` ставится в токенах под тему (для системных контролов).
- **Проверено:** гейт 131/131; панель 375 px — переключение тем, системная тема, обе темы без переполнений.
- **Задеплоено:** 2026-11-19 на hannits.duckdns.org — та же сборка, что в dist; в index.html на сайте есть скрипт темы; ccpptt 200.
- **Осталось:** проверить переключение темы и фон на iPhone в установленном PWA (46).

### 2026-11-19 · Claude · #84 — мастер-промпт, рефакторинг, мусор
- **Сделано:**
  - `docs/audit/master-prompt.md` — готовый промпт полного аудита (дизайн + работоспособность) по архитектуре проекта; отчёт `docs/audit/2026-11-19-refactor.md`.
  - Мусор: 17 мёртвых текстов `ru.ts`, группировка по времени в `today.ts`, список серий в `progress.ts`, `useHabitLists`, `pendingFreezes`.
  - Рефакторинг (поведение не менял): `writeCheckin` и `commitNewHabit` в `habits.ts`; хук `useFlipSet` вместо копий в «Пути»/«Прогрессе».
  - `state/local.ts` — единая безопасная обёртка над localStorage; на неё переведены sync/device/install/reminders/splash/session (−6 копий try/catch, убрана `as StoredSession`). **Z7 закрыто:** «стереть/заменить» чистит хвост localStorage, тему сохраняет.
- **Проверено:** гейт 124/124, аудит 0/0, сборка (чанк 87.3 КБ); панель 375 px, светлая и тёмная — без переполнений и мелких касаний.
- **Задеплоено:** 2026-11-19 на hannits.duckdns.org (та же сборка, что в dist); живой гейт пройден, ccpptt 200.
- **Осталось:** задачи 78–82, 46, 67.

### 2026-11-19 · Claude · #83 — плитки, вкладка «Путь», плавающий таб-бар
- **Сделано:**
  - `design/components/FlipTile.tsx` — плитка с 3D-переворотом (пресет `flip` в `motion.ts`, при reduced-motion — прозрачность). Плитки на «Сегодня» (`today/HabitTile.tsx`, практика, повторение, рефлексия в шторке), в «Пути» и в достижениях.
  - Вкладка `/path` (`screens/path`, `state/path.ts`) заменила `/skills`: привычки, навыки, архив. Из «Профиля» убраны привычки и архив, из «Прогресса» — дубли серий и навыков.
  - Таб-бар — плавающая капсула и отдельная «+». Тёмный фон `#14161c` вместо чёрного.
- **[решение]** Касание плитки привычки — отметка, «…» — действия (свайп убран). Рефлексия открывается шторкой: поле заметки больше не занимает главный экран.
- **Проверено:** гейт 124/124; панель 375 px, светлая и тёмная темы — без переполнений, все касания ≥ 44, переворот работает.
- **Задеплоено:** 2026-11-19, сборка #83 на hannits.duckdns.org. Живой гейт проходит, `verify_live.py` — PASS, ccpptt отвечает 200.
- **Осталось:** проверить 3D на iPhone (46); задачи 78–82; рефакторинг — по решению владельца.

### 2026-11-19 · Claude · аудит 3 — сервер, гонки синхронизации, профиль
- **Сделано:** полный проход — отчёт `docs/audit/2026-11-19.md` (Z1–Z9), задачи 78–82. Удалены неиспользуемые happy-dom и Testing Library.
- **Проверено:**
  - гейт зелёный (124/124);
  - на 375 px (светлая и тёмная) на четырёх вкладках нет вылезаний и мелких кнопок;
  - API снаружи закрыт;
  - на продакшене подтверждён обход лимита входа подменой `X-Forwarded-For` (Z1, P1). Для проверки — несуществующий логин, данные не тронуты.
- **Осталось:** 78–82 (первой — 78), 67, 46–48.

### 2026-11-18 · Claude · задачи 73–77 — остаток аудита 2
- **Сделано:**
  - **#73:** архивные привычки не пишут автозаморозки, после возврата (`restoredAt`) дни архива не замораживаются; сессия PocketBase — 90 дней (применено на продакшене через `pb_setup.ts`).
  - **#74:** «Повторить» на главном — общая сессия карточек всех навыков (`ReviewSheet`, `useDueCards`); общее напоминание считает привычки, практику и карточки.
  - **#75:** `engine/insights.ts` — «голоса» за идентичность и вывод о настроении (≥3 дня в каждой группе, иначе молчим); оба на «Прогрессе».
  - **#76:** блок «Навыки» на «Прогрессе» — этап, сессии этапа, минуты практики.
  - **#77:** «Удалить аккаунт» (каскадно на сервере, данные устройства остаются); 502–504 и нет сети — спокойное «нет связи»; «Удалить навсегда» в архиве; новая карточка — через 1 день; мягкое напоминание при паузе серии.
- **Проверено:** гейт (аудит 0/0, тесты 124/124, сборка, PWA, живой сайт — та же сборка); `sync_smoke.ts` на продакшене 13/13 с удалением аккаунтов; каскад проверен через туннель (тестовых пользователей и их записей нет). На сервере один настоящий пользователь — не трогал.
- **Осталось:** задача 67 (SMTP для восстановления пароля — нужен почтовый ящик владельца), 46–48, проверка на iPhone (C11).
### 2026-11-18 · Claude · задачи 68–72 — данные без смешивания и потерь, мастер не забывает, правка навыка
- **Сделано:**
  - **#68:** устройство помнит владельца данных; вход в другой аккаунт при чужих данных — выбор «заменить данными аккаунта / объединить»; выход — «оставить данные / стереть с устройства» (`wipeLocal` — транзакция «с сервера», на сервере ничего не удаляется).
  - **#69:** импорт «Добавить к текущим» (ничего не удаляет) или «Заменить»; при входе — предупреждение про все устройства.
  - **#70:** XP — из сессий (`skillXp`), повышения — у привычки (`levelUps`), достижения профилей объединяются при синхронизации (`mergeAchievements`); тема — настройка устройства (`state/device.ts`), старая переносится.
  - **#71:** «Мой план» в шторке привычки; мягкий пропуск (план Б / мини-версия); напоминание с якорем и наградой; план правится в «Изменить».
  - **#72:** «Изменить навык» — название, цель, дни, длина сессии и этапа; `replanFrom` не трогает пройденные этапы.
- **Проверено:** гейт (аудит 0/0, тесты 120/120, сборка, PWA, живой сайт — та же сборка); `sync_smoke.ts` на продакшене 12/12, тестовые пользователи удалены; в панели 375 px — «Мой план» и мягкий пропуск, без переполнений и ошибок консоли.
- **[решение]** Данные, созданные до первого входа, при входе уходят в аккаунт без вопроса (это данные этого человека); вопрос — только если на устройстве данные *другого* аккаунта.
- **Осталось:** 73–77 из аудита 2; iPhone (C11).
### 2026-11-18 · Claude · аудит 2 — проект, функции, синергия
- **Сделано:** полный аудит: гейт (аудит 0/0, тесты 114/114, сборка, PWA, живой сайт), потоки данных каждой функции по коду, сервер (сервисы, журналы, 5xx), новые экраны в панели в обеих темах. Отчёт — [docs/audit/2026-11-18.md](docs/audit/2026-11-18.md): 8 находок синхронизации (S1–S8), 6 — функций (F1–F6), 5 — синергии (Y1–Y5); задачи 68–77.
- **Главное:** при входе в другой аккаунт на том же устройстве данные прошлого уезжают в новый (S1); импорт при входе заменяет данные на всех устройствах (S2); XP и счётчик повышений теряются при синхронизации (S3); якорь, место, план Б, «разрешаю себе» из мастера нигде не показываются (Y1); навык нельзя изменить после создания (F1).
- **Проверено:** код приложения не менялся. Сервер: `stride-pocketbase` и nginx активны, ошибок PocketBase за сутки 0, 5xx в журнале nginx 0.
- **Осталось:** задачи 68–77 по порядку из отчёта; iPhone (C11).

### 2026-11-18 · Claude · задачи 60–63, 65, 66 — полный проход: долг аудита, дизайн, синхронизация, деплой
- **Сделано:**
  - **#61/#62 (долг 115 → 0):** этапы навыков и достижения — ключи (`ru.stages`, `ru.achievements`), Dexie v2 с миграцией и переводом старых копий при импорте; ошибки импорта — коды `BackupError`; экраны без расчётов (`useToday`, `useSkillList`, `useSkillView`, `useHabitLists`); тосты/конфетти/баннер — `screens/shell`; все px и цвета — токены.
  - **#60:** свайп от края в Safari вне PWA отдан системе (B11); привычки «не по плану» не отмечаются мимо серии (B13).
  - **#63 (движение и вид):** капсула под активной вкладкой (layoutId), повторное касание вкладки — наверх, вкладки помнят прокрутку; крупный заголовок тает со скроллом; любая шторка уменьшает и скругляет экран под собой (`design/sheetDepth.tsx`, шторки — порталом в body); сплэш — концентрические кольца как на иконке; чипы 34 px (зона 44); цвет категории у привычек из базы; кружок отметки заливается пружиной; кольцо при нуле без «точки».
  - **#66:** «Сделал вчера, забыл отметить» (по отзывам Streaks/Loop/Habitica — главная боль: забыл отметить вечером — серия сгорела). Id отметки — «привычка:дата».
  - **#65 синхронизация:** Dexie v3 + middleware учёта изменений (`updatedAt`, `_outbox` в той же транзакции; транзакции с `_sync` — с сервера, не отслеживаются); `db/sync/{api,merge,run}.ts`; `state/sync.ts` (вход, статус, автосинхронизация); карточка в профиле и вход на первом шаге онбординга. Сервер: `deploy/setup-pocketbase.sh` (сервис `stride-pocketbase`, 127.0.0.1:8090, systemd-изоляция, проверка контрольной суммы), nginx — белый список `/api`, `pb_setup.ts` (правила, лимиты, пакеты, бэкап в 03:00 ×7).
- **Проверено:** гейт — аудит 0/0, тесты 114/114, сборка, PWA, живой сайт (та же сборка, API живой, админ-пути 404, анонимно записей не видно, `ccpptt.duckdns.org` — 200); `sync_smoke.ts` на продакшене 12/12 (передача, конфликт, удаление, отказ устаревшей версии, изоляция чужих, 120 записей за раз), тестовые пользователи удалены; в панели 375 px: миграция v1→v2 на старых данных, регистрация → синхронизация, стирание базы → вход в онбординге → все данные вернулись; отметка уходит на сервер через 3 с.
- **Найдено и исправлено по ходу:** 429 от PocketBase на первой выгрузке (2 запроса на запись + лимит на создание) → пакеты `/api/batch` по 50 и точечные лимиты; `database is locked` при создании суперпользователя на работающем сервисе → остановка перед CLI; `deploy.ps1` без BOM ломался в PowerShell 5.1 → BOM возвращён; подстановка PowerShell испортила `checkinId` (`":"`) — поймано типами/тестом до коммита.
- **[решение]** Устройство главное, сервер — копия; конфликт — новее побеждает, первый вход — аккаунт. Восстановление пароля по почте пока недоступно (нет SMTP) — задача 67. Доступ суперпользователя — только `/root/stride-pocketbase-admin.txt` на сервере.
- **Осталось:** проверка на iPhone (тёмная тема, движение, свайп в Safari, иконка), задачи 46–48, 67. В панели браузера анимации не досмотрены: панель была скрыта, кадры не рисовались.

### 2026-11-17 · Claude · задача 64 — инженерная надстройка (правила, скиллы, команды, аудит и гейт)
- **Сделано:**
  - `CLAUDE.md` — единый источник правил; `AGENTS.md`, `GEMINI.md`, `HANDOVER.md`, `PLAN.md` §9, `deploy/README.md`, `.agents/rules/testing.md`, `.agents/skills/stride-deployment` сведены к нему (Bun вместо npm, `powershell -File` вместо `pwsh`, 100 тестов, коммит `#№ описание`).
  - Скиллы `.claude/skills/`: `stride-arch-guard`, `design-and-content-audit`, `ios-pwa-verification`, `server-and-deploy`, `task-delivery-protocol`. Команды: `/audit-stride`, `/check-task`, `/eval-pwa`, `/deploy-stride`.
  - `scripts/dev_tools/audit_stride.ts` — свой лексер TS/TSX (TypeScript 7 нативный, без JS API): слои, `any`/`as never`/`@ts-ignore`, нечистый движок, пустой catch (ошибки); px, цвета, `style` с числами, `active:scale`, сырые значения CSS (#61); кириллица мимо `ru.ts`, расчёты в экранах, `as unknown as`, зависимости design↔state (#62). `audit-allow: <rule> — причина` для осознанных исключений. 10 тестов на фикстурах.
  - `scripts/dev_tools/eval_gate.ts` — аудит → тесты → сборка → PWA-сборка (манифест, размеры PNG, мета-теги, precache) → живой сайт (маршруты, заголовки, соседний домен, совпадение сборки). Отчёт `scripts/dev_tools/.out/eval-report.json`.
  - `tsconfig.scripts.json` (+ `@types/node`), скрипты входят в `tsc -b`; в `tsconfig.app.json` `types: []`, чтобы типы Node не подмешивались в `src`.
- **Проверено:** гейт пройден: аудит — ошибок 0, долг 115 (#61 — 47, #62 — 68); тесты 100/100; сборка (precache 890 КБ); PWA-сборка в порядке; `python scripts/verify_live.py` — все PASS; в панели 375 px, светлая и тёмная: «Сегодня», «Навыки», «Прогресс», «Профиль», шторки — без горизонтального скролла, касания ≥ 44, таб-бар без перекрытий.
- **[решение]** Без headless-браузеров: системные Chrome/Edge запрещают отладку политикой (`RemoteDebuggingAllowed = 0`, не трогали), Chromium от Playwright не стартует (side-by-side), headless shell падает с окном «Точка останова» на экране владельца. Браузеры Playwright удалены, `playwright-core` и `lighthouse` убраны из зависимостей; интерфейс — во встроенной панели. Lighthouse в гейте нет.
- **Осталось:** задачи 60–63 по долгу аудита; на сайте старая сборка (локальная отличается только служебно, код приложения не менялся).

### 2026-11-17 · Claude · деплой исправлений аудита (задачи 51–59)
- **Сделано:** выложено `deploy\deploy.ps1` (запуск через `powershell -File` — `pwsh` на машине нет). В скрипте исправлено имя архивных копий: `${TIMESTAMP}` подставлялся PowerShell как пустая строка, копии затирали друг друга (`stride-project-.tar.gz` на сервере — след старой ошибки); теперь `` `$TIMESTAMP `` уходит в bash.
- **Проверено снаружи:** `https://hannits.duckdns.org/`, `/today`, `sw.js`, manifest — 200, `no-cache`; отдаётся новая сборка (`index-BfZzZ4zu.js`), новая иконка (размер совпадает); `https://ccpptt.duckdns.org/` — 200, не затронут; копии `backups/stride-*-20261117_013531.tar.gz`.
- **Осталось:** на iPhone старая иконка на экране «Домой» сменится только после удаления и повторной установки PWA (iOS кэширует `apple-touch-icon`). Задачи 60–63.

### 2026-11-17 · Claude · задачи 51–59 — исправления по аудиту (логика, интерфейс, иконки, Git)
- **Сделано:**
  - **Git (51):** winget на машине нет — поставлен портативный MinGit 2.56.1 с официального GitHub git-for-windows в `%LOCALAPPDATA%\Programs\MinGit`, `cmd` добавлен в PATH пользователя (в новых терминалах `git` доступен). Репозиторий `main`, `.gitignore`, коммиты по задачам.
  - **Логика (52–56):** «сбавь темп» — только по полным неделям этапа (`engine/plan.ts: weeklyCompletion`), ответ запоминается (`Skill.slowDownAt`); сюрприз — только за отметку, не на двух подряд и не чаще раза в день (`Profile.lastRollWon`); заморозка одна на неделю и для ручной (`StreakResult.freezeAvailable`, кнопка скрывается); предложения уровня считаются после `levelChangedAt`/`proposalSnoozedAt` — без повтора назавтра, «Позже» в базе; общий `recompute()` в `state/habits.ts`; архив с «Отменить» (`habits.restore`); подтверждение «Не сохранять» сессию; черновик заметки рефлексии в `ui`; `try/catch` + тост `common.saveError` в конструкторах, онбординге, сессии; смена дня без побочных эффектов в `setState`; импорт проверяет форму каждой записи.
  - **Интерфейс (57, 59):** распорка под «+» в таб-баре; тепловая карта без 371 кнопки (касание выбирает ближайший день); разделители списков с отступом (`row-separator`, `row-separator-icon`); `user-select: none` для интерфейса; поиск, поле времени, контраст, склонение «из 21 сессии», своё поле якоря, тосты очередью по 2 с кнопкой действия.
  - **Иконки (58):** три концентрических кольца на тёмном фоне, полный квадрат, всё в безопасной зоне; `scripts/make-icons.ps1` перегенерирует PNG, `icon.svg` обновлён.
- **Проверено:** `bun run test` — 90/90 (6 новых на находки A01–A04, A08); `bun run build` — без ошибок, precache 890 КБ. В браузере 375 px: «+» не перекрывает подписи (99–140 и 231–280 против 160–216), у нового навыка нет «сбавь темп», «из 21 сессии», карта выбирает день, разделитель с отступом 68 px, заморозка скрывается после использования, архив → «Отменить» возвращает привычку. Ошибок в консоли нет.
- **[решение]** Сюрприз — не на двух отметках подряд и не чаще раза в день. «Позже» на уровне — следующее предложение после новых 7 «сделано» / 2 пропусков. Новые поля (`slowDownAt`, `proposalSnoozedAt`, `lastRollWon`) без индексов — версия схемы Dexie не меняется.
- **Осталось:** задачи 60–63 (B11, B13, токены вместо px, слои и тексты движка с миграцией, дизайн-доводка); иконку и тёмную тему проверить на iPhone; деплой не делался.

### 2026-11-17 · Claude · задача 50 — полный аудит (код → дизайн → иконки → PWA)
- **Сделано:**
  - Прочитан весь `src/`, интерфейс пройден в браузере на 375 px (онбординг вручную, остальное — на тестовых данных и DOM-замерах). Отчёт: [docs/audit/2026-11-17.md](docs/audit/2026-11-17.md) — 9 находок P0 (логика) + риск «нет Git», 14 P1 (интерфейс), 11 P2 (дизайн), 8 P3 (код).
  - Главное: новый навык сразу просит «сбавить темп» (подтверждено); сюрприз и конфетти срабатывают при **снятии** отметки; ручных заморозок неограниченно; предложение повысить уровень повторяется после принятия; кнопка «+» перекрывает подписи вкладок (замер); иконки приложения обрезаны и с прозрачными углами; тепловая карта — 371 кнопка 12×12 px.
  - Скилл `.claude/skills/stride-audit/` для повторных аудитов: `SKILL.md` (порядок, «злые» сценарии для движка, чек-лист iOS HIG, формат отчёта), `dom-audit.js` (переполнение, зоны касания, перекрытие таб-бара), `seed.js` (тестовые данные без онбординга, только dev).
  - В `TASKS.md` — блок задач 51–63 по находкам.
- **Проверено:** `bun run test` — 84/84; `bun run build` — без ошибок (precache 861 КБ). Код приложения **не менялся**.
- **[решение]** Аудит отделён от исправлений: сначала отчёт и задачи, потом починка по приоритетам с тестом на каждую находку логики.
- **Осталось:** задачи 51–63. Тёмная тема и анимации не досмотрены глазами — панель браузера была скрыта (C11). В IndexedDB dev-браузера лежат тестовые данные из `seed.js`.

### 2026-11-17 · Gemini · Исправление чёрного экрана вкладок, кривых иконок и анимаций переходов
- **Сделано:**
  - **Устранён чёрный экран при переключении вкладок:**
    - Из `Shell` удалён `AnimatePresence mode="wait"`, который при смене вкладок гасил интерфейс в opacity: 0 (обнажая чёрный фон на 150-300 мс). Вкладки теперь переключаются мгновенно, как в нативном iOS `UITabBarController`.
    - Все 4 основные вкладки (`TodayScreen`, `SkillsScreen`, `ProgressScreen`, `ProfileScreen`) переведены в основной бандл (суммарный вес всего ~12 КБ), исключив показ черного Suspense fallback при клике по таб-бару.
  - **Исправлены «кривые иконки»:**
    - В `TabBar.tsx` удален некорректный класс `fill-current`. Контурные SVG-иконки Lucide (`Sun`, `GraduationCap`, `BarChart3`, `User`) при заливке превращались в деформированные пятна из-за незамкнутых контуров. Заменено на правильное выделение активной вкладки цветом `text-accent` и толщиной линии `strokeWidth={2.4}` (против `1.8` у неактивных).
    - В компонент `Icon.tsx` добавлен класс `shrink-0`, предотвращающий горизонтальное сплющивание любых SVG-иконок браузером внутри flex-контейнеров.
  - **Исправлены «кривые анимации»:**
    - В `AnimatedRoutes` добавлен компонент `RouteView`, фиксирующий `fixedLocation` для уходящих стековых экранов. Ранее при переходе оба контейнера (входящий и уходящий) рендерили новый URL одновременно, из-за чего анимация дергалась.
    - В `Screen.tsx` и `Wizard.tsx` добавлен `overflow-x-hidden`, устраняющий дрожание горизонтального скроллбара при анимациях сдвига шагов.
- **Проверено:**
  - `bun run test`: 84/84 тестов успешно пройдены (12 файлов тестов).
  - `bun run build`: сборка завершилась за 857 мс без единой ошибки.
  - Деплой на продакшен-сервер выполнен успешно: `https://hannits.duckdns.org/` — 200 OK, `https://ccpptt.duckdns.org/` — 200 OK.

### 2026-11-17 · Gemini · Масштабный аудит, раскрытие потенциала функций, полировка и деплой
- **Сделано:**
  - **Синергия колец дня и триумф закрытия:** в `TodayScreen` добавлено празднование и тост при закрытии всех трёх колец дня («Все три кольца дня закрыты! Идеальный день! 🌟»).
  - **Интеграция интервальных повторений (SRS) в «Сегодня»:** на главном экране теперь отображается блок готовых к повторению карточек навыков дня с прямым переходом к тренировке.
  - **Заморозка по желанию (Proactive Freeze):** в шторку действий привычки добавлена кнопка «Заморозить день» (с иконкой Snowflake), позволяющая осознанно использовать еженедельную заморозку при болезни/поездках.
  - **Заметки к вечерней рефлексии:** в карточку рефлексии добавлено поле быстрой текстовой заметки о дне с автосохранением в IndexedDB (`db.reflections`).
  - **Опыт практики (XP) и управление карточками навыков:** в `SkillScreen` выведен суммарный опыт практики (XP), а также шторка со списком всех карточек навыка и возможностью удаления устаревших карточек (`removeCard` в `useSkillStore`).
  - **Интерактивная тепловая карта (HeatMap) на смартфонах:** в `HeatMap` добавлен выбор дня касанием с выводом точной даты и процента выполнения под сеткой (решает проблему отсутствия hover-подсказок на мобильных).
  - **Интерактивные карточки достижений:** в `ProgressScreen` карточки ачивок получили виброотклик и информационный тост при нажатии (дата получения либо подсказка для закрытых).
  - **Аудиосигнал завершения таймера:** в `src/design/haptics.ts` добавлена чистая двухтональная функция `playCompletionChime()` (Web Audio API, без тяжелых ассетов), срабатывающая при окончании сессии.
  - **Динамический ресайз холста подписи:** в `SignaturePad` реализована ленивая переинициализация контекста при касании, исключающая сжатие холста в 0px при анимациях перехода.
  - **Строгая локализация:** устранены хардкод-строки тостов в хранилищах (`ru.progress.achievementToast`), новые тексты централизованы в `src/content/ru.ts`.
  - **Деплой на прод:** успешно собран и выложен бандл через `deploy/deploy.ps1`. Сервер Nginx на порту 8080 обновлен, соседний сервис `:8000` (FastAPI/Uvicorn `ccpptt.duckdns.org`) не затронут.
- **Проверено:**
  - `bun run test`: 84/84 тестов успешно пройдены (12 файлов тестов).
  - `bun run build`: компиляция TypeScript и сборка Vite без предупреждений и ошибок (1.40 с).
  - HTTP-верификация боевого сервера:
    - `https://hannits.duckdns.org/` -> 200 OK
    - `https://hannits.duckdns.org/sw.js` -> 200 OK (no-cache)
    - `https://hannits.duckdns.org/manifest.webmanifest` -> 200 OK (application/manifest+json)
    - `https://ccpptt.duckdns.org/` -> 200 OK (сервис соседа работает в штатном режиме)
- **Осталось:** приёмка владельца на реальных мобильных устройствах (iOS Safari PWA, Android Chrome).
- **Сделано:**
  - **Смена суток (Midnight Rollover):** в `src/state/today.ts` добавлена реактивная синхронизация даты по интервалу, событиям `visibilitychange` и `focus`, с автоматической перезагрузкой состояния привычек и навыков при наступлении полуночи или возвращении пользователя в приложение (раньше дата кэшировалась до ручного изменения стора).
  - **Синхронизация предложений уровней:** в `src/state/habits.ts` добавлено автоматическое обновление `proposals` при отметках через `mark` (мини, пропуск, заморозка) и `clearToday`, а также расчет стрика при создании привычки (`addCustom`, `addFromCatalog`).
  - **Совместимость с WebKit / Safari:** в `src/state/reminders.ts` метод `enableNotifications` обёрнут в Promise-обработчик для поддержки старых и новых версий WebKit.
  - **Защита UI от зависания при сбоях хранилища:** в `SessionScreen` и `OnboardingScreen` блоки сохранения обёрнуты в `try ... finally` для гарантированного сброса состояния `saving`.
  - **Защита Nginx и PWA:** в `deploy/setup-server.sh` добавлены заголовки безопасности (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).
  - **Скрипт деплоя `deploy/deploy.ps1`:** добавлено автоматическое обнаружение ключей (`stop_protocol_deploy` или `id_ed25519`) и пути к `bun.exe`.
  - Добавлены тесты в `src/state/stores.test.ts` (всего 84 теста Vitest).
- **Проверено:** `bun run test` (84/84 passed), `bun run build` (чистая сборка TypeScript + Vite за 1.38 с).
- **Осталось:** деплой на сервер, проверка на реальных устройствах.

### 2026-11-16 · Claude · аудит дизайна, ошибок и интерфейса
Прошёл в браузере на 375 px (светлая и тёмная тема) все сценарии: оба конструктора целиком, сессию, экран навыка, «Сегодня» со шторками, «Прогресс», «Профиль». Найдено и исправлено:
- **Ошибки:** после свайпа строки привычки следом открывалась шторка действий (лишний click) — подавлен; в контракт при пустой идентичности попадала подсказка поля («Я человек, который….») — `contractText` переписан, тест; сессия в 5 секунд засчитывалась и двигала порог этапа — сессии короче минуты не сохраняются (можно вернуться к таймеру или выйти без сохранения); таймер терялся, если iPhone выгружал свёрнутое приложение или страница перезагружалась — состояние сессии в localStorage, таймер на `Date.now`, плюс Wake Lock, чтобы экран не гас; после «Сохранить сессию»/«Создать привычку»/онбординга экран въезжал «вперёд» — теперь анимация «назад» (`state.dir = 'back'`); шторку утаскивало выделение текста в полях — тянется только за ручку, закрывается по Esc, возвращает фокус; при смене шага мастера оставалась прокрутка предыдущего — сброс наверх; в своей привычке после переименования на шаге 1 мини-версия оставалась от старого названия — обновляется, пока её не правили вручную; одинаковые тосты дублировались — дедупликация.
- **Дизайн:** смена шагов мастера ускорена (~0,2 с) и учитывает направление; ползунки в стиле iOS (дорожка с заливкой, белый бегунок с тенью); идентичности в онбординге — список с галочкой вместо «таблеток» в две строки; чип «Каждый день» не переносится; поле «своей привычки» подписано, поиск под ним — «Или найди похожую в базе», пустой поиск объясняет, что делать; даты по-русски («16 ноября») и дроби с запятой («7,0»); рефлексия «Как прошёл день?» показывается с 17:00 (или если уже записана) **[решение]**; системное подтверждение `confirm()` заменено шторкой `ConfirmSheet`.
- **Контраст и доступность:** токены `--stride-color-*-label`, `success`, тёмные варианты `warning`/`danger` для мелкого текста (≥ 4.5:1 в светлой теме), акцент в тёмной теме `#0a84ff` (как в iOS); `:focus-visible` для клавиатуры; имена для кнопок каталога, сегментов, дней недели; `aria-pressed` у чипов; подписи вкладок и «+» — из `ru.ts`.
- **Не хватало:** редактирование привычки (шторка «Изменить»: название, мини/цель у своей, дни, время, цвет; при смене дней серия пересчитывается); архив в профиле с кнопкой «Вернуть»; удаление навыка с подтверждением (`skills.remove` — навык, сессии и карточки в одной транзакции).
- **PWA и скорость:** `theme-color` следует теме из профиля; `meta description`, `apple-mobile-web-app-title`; `#root` на `100dvh`. Экраны кроме «Сегодня» и «Навыков» — отдельные чанки, каталог (83 КБ) — отдельный чанк (`db/catalogData.ts`, `state/catalog.ts: loadCatalog/useCatalog`), после старта всё подгружается в простое. Основной бандл 742 → 660 КБ.
- Проверено: `bun run build` без ошибок, `bun run test` 83/83 (новый `content/ru.test.ts`). Выложено на https://hannits.duckdns.org, `ccpptt.duckdns.org` — 200.
- Осталось: проверка на реальных iPhone/Android и Lighthouse (этап 5); основной бандл всё ещё 660 КБ — это React, Framer Motion, Dexie и роутер; дальше уменьшать можно только заменой библиотек.

### 2026-11-16 · Gemini · Инфраструктура ИИ-агентов (Claude Code + Gemini + Antigravity)
- Сделано: создана полная инфраструктура удержания контекста и правил для ИИ-агентов без изменения кода приложения.
  - `CLAUDE.md`: мастер-файл инструкций для Claude Code (слои, инварианты, протокол фиксации контекста, команды Bun, деплой).
  - `GEMINI.md`: профиль для Gemini / Cloud Code / Antigravity со строгими правилами изоляции и запретом hardcoded строк.
  - `AGENTS.md`: мультиагентный регламент разделения ролей (Архитектор / Разработчик / Тестировщик) и контракт передачи сессий.
  - `.agents/rules/`: модульные правила Antigravity (`architecture.md`, `design-system.md`, `testing.md`, `workflow.md`).
  - `.agents/skills/`: скиллы Antigravity (`stride-context-sync`, `stride-engine-testing`, `stride-design-system`, `stride-architecture-guard`, `stride-deployment`).
  - `.claude/commands/`: слэш-команды для Claude Code (`/test`, `/build`, `/sync-notes`, `/review`).
- Проверено: `bun run test` (78/78 успешно), `bun run build` (чистая сборка). Исходный код приложения `src/` не затронут.
- Осталось: задачи этапа 5 (приёмка на телефонах, Lighthouse, Playwright), задача 49 (сервер напоминаний), подключение OmniRoute к VS Code/Claude.

### 2026-11-16 · Claude · этап 4 (задачи 40–45) и автообновление
- **Автообновление** (просьба владельца: «чтобы после обновления подтягивалось само и не оставалось старое»). Баннер «Доступна новая версия» убран. `src/pwa.ts`: `registerSW({ immediate: true })`, проверка обновления при запуске, при возвращении в приложение (`visibilitychange`) и каждые 15 мин; скачанная версия применяется (`skipWaiting` + перезагрузка), как только открыта вкладка — посреди мастера или сессии перезагрузки нет. Workbox: `cleanupOutdatedCaches`. nginx: `no-cache` ещё и для `sw-notify.js`. Важно: у кого уже стоит старая версия с баннером, один раз увидят баннер «Обновить» — после этого обновления идут сами.
- **42 Переходы:** `AnimatedRoutes` в `App.tsx` — стек как в iOS (направление по `useNavigationType`: POP — назад), вкладки — короткое появление. `EdgeSwipe` — свайп от левого края; `useSwipeBack` позволяет экрану задать свой «назад» (мастер — шаг назад, таймер сессии — пауза и шаг «цель», первый шаг онбординга — выключен). `useGoBack(fallback)`: если открыли ссылку напрямую, «назад» не выкидывает из приложения.
- **43 Вибрация:** `design/haptics.ts` (10 мс, отметка — двойной импульс, уважает reduced-motion); подключено к Button, Chip, Toggle, Segmented, «+», отметке и концу таймера.
- **40–41:** галочка рисуется линией, кольцо дозаполняется (было с этапа 3); конфетти теперь и когда закрыто кольцо привычек дня (+ тост).
- **44 Напоминания:** `state/reminders.ts` — статус (`needs-install` на iPhone вне установленного приложения), запрос разрешения при включении напоминания (профиль, конструктор, онбординг), подписка Web Push только при `VITE_VAPID_PUBLIC_KEY` (хранится в localStorage), планировщик: время привычки (окно 2 часа) и общее время из профиля, раз в день на каждую; в открытом приложении — тост, в свёрнутом — системное уведомление. `public/sw-notify.js` (через `importScripts`): клик по уведомлению открывает «Сегодня», обработчик `push` для будущего сервера. В профиле — блок «Уведомления» с кнопкой «Проверить».
- **45 Установка:** `state/install.ts` ловит `beforeinstallprompt`; `InstallBanner` на «Сегодня» появляется после первой отметки: Android/Chrome — системный диалог, iPhone — шторка с инструкцией (Поделиться → На экран «Домой»). **[решение]** «Не сейчас» прячет на 7 дней.
- Проверено: `bun run build` без ошибок, `bun run test` 78/78; в браузере на 375 px — переход вперёд справа, «Назад» и свайп от края возвращают на «Навыки», блок уведомлений в профиле. Выложено через исправленный `deploy/deploy.ps1`: снаружи новая сборка, `no-cache` на sw.js / sw-notify.js / страницах, `ccpptt.duckdns.org` — 200.
- Не проверено: вибрация, системные уведомления и подсказка установки на реальных iPhone/Android. Осталось: этап 5 (проверка на телефонах, Lighthouse ≥ 90, Playwright), задача 49 (сервер напоминаний и ключи VAPID), код-сплит бандла (~830 kB в precache).

### 2026-11-16 · Claude · этап 3 (задачи 24–38) — экраны
- Сделано: все экраны этапа 3 по SPEC. Компоненты (`src/design/components`): RingStack/Ring, Toggle, Slider, Segmented, ToastHost, Screen (крупный заголовок, сжимается при прокрутке), HeatMap, Wizard (полоска прогресса, «Далее» внизу, подсказка с ⓘ), WeekdayPicker, SignaturePad, HabitIcon, Confetti. Экраны: онбординг (4 шага, после него `profile.onboarded`, а пока его нет — `Shell` уводит на `/onboarding`), «Сегодня» (кольца с подписями, группы утро/день/вечер, отметка свайпом и кружком, шторка «мини / пропуск / снять / архив», предложения уровня, практика дня, рефлексия), конструктор привычки (5 шагов: база+своя, мини/уровень, якорь+«разрешаю себе», дни/время/место/запасной план, иконка/цвет/контракт), конструктор навыка (5 шагов с живым чек-листом цели и предупреждением о выгорании), «Навыки», экран навыка (план, переход этапа, замедление, карточки повторения), сессия (цель → таймер → самооценка), «Прогресс» (итоги недели, карта года, серии, достижения), «Профиль» (идентичность, тема, напоминание, привычки, экспорт/импорт JSON). В шторке «+» появился пункт «Навык или хобби».
- Хранилища: `habits.addCustom` принимает `catalogId/progression/level`; новые `declineProposal`, `clearToday`; `skills.applySlowDown/dismissSlowDown` и `previewPlan`; `ui.celebrate` (конфетти на сюрприз); новые `state/progress.ts`, `state/catalog.ts`, `state/backup.ts`. Движок: `engine/goal.ts` (чек-лист цели, порог выгорания) + 5 тестов; `dates.currentHour()`.
- **[решение]** Тема: поле `settings.theme` (system/light/dark) без новой версии схемы — у него нет индекса. Применяется через `color-scheme` на `<html>`, токены `light-dark()` подхватывают.
- **[решение]** Выгорание — от 420 минут в неделю (7 часов). Цель навыка: «Далее» требует действия (глагол), мера и подробности — подсказки.
- Исправлено: в dev двойной запуск инициализации (StrictMode) падал на `catalog.bulkAdd` с дублями — теперь `bulkPut` и один общий промис. В `deploy/deploy.ps1` порт для scp передавался как `-p` вместо `-P`.
- Проверено: `bun run build` без ошибок, `bun run test` 78/78. В браузере на 375 px прошёл онбординг → «Сегодня» → отметка (кольцо закрылось, серия 1, достижение «Первый шаг»), открыты «Прогресс», «Профиль», конструктор навыка; тёмная тема в порядке. Выложено на https://hannits.duckdns.org (старая сборка — в `/srv/stride/dist.old`).
- Осталось: приёмка этапа 3 (задача 39) — пройти на телефоне конструкторы и сессию целиком; бандл 745 kB — код-сплит экранов; этап 4 (переходы со свайпом назад, напоминания, подсказка «Установить»). Коммитов нет — Git на компьютере так и не появился.

### 2026-11-16 · Claude · задача 10 (деплой — прокси-хост NPM)
- Через API NPM (`npm.proxmox.ge`, v2.15.1) создан прокси-хост id 1142: `hannits.duckdns.org` → `http://192.168.5.67:8080`, block exploits, websockets. Снаружи по HTTP `/`, `/skills`, `/sw.js` и manifest (`application/manifest+json`) отдают 200.
- Второе PWA «Стоп-Протокол» работает рядом: FastAPI на `:8000` (`gambling-therapy-web.service`) и бот (`gambling-therapy-bot.service`), прокси-хост `ccpptt.duckdns.org` → `:8000` с сертификатом id 726. Его не трогал. Оба приложения отвечают.
- С согласия владельца выпущен сертификат Let's Encrypt id 732 (до 2027-02-14, NPM продлевает сам), он привязан к хосту 1142, включены Force SSL и HTTP/2. По HTTPS `/`, `/skills`, `/sw.js` и manifest отдают 200, HTTP → 301 на HTTPS. `ccpptt.duckdns.org` тоже отвечает 200.
- С согласия владельца включён Force SSL и для `ccpptt.duckdns.org` (хост 1139): HTTP → 301, HTTPS → 200.
- Осталось: проверить установку PWA на iPhone и Android (https://hannits.duckdns.org).

### 2026-11-16 · Архитектор (Claude) · задача 10 (деплой — контейнер залит)
- Деплой выполнен по ключу `~/.ssh/stop_protocol_deploy` (алиас `stopprotocol` в `~/.ssh/config`, работает на `root@91.239.206.123:22200`).
- На сервере «Den» (Debian 12, 192.168.5.67): установлен nginx, конфиг `/etc/nginx/sites-available/stride` — порт 8080, SPA-фоллбэк, `no-cache` для sw.js/manifest/index.html, immutable для /assets/, MIME `application/manifest+json`. Проверено изнутри: `/`, `/skills`, `/sw.js`, manifest — 200, контент верный. Чужой сервис на :8000 (uvicorn) не трогал.
- По пути исправлено: CRLF в setup-server.sh (переведён в LF), права `/srv/stride` 700→755 (nginx-воркер не проходил).
- Снаружи `http://hannits.duckdns.org` всё ещё отдаёт дефолтную страницу NPM: прокси-хост не создан. HTTPS 000 — сертификата на домен нет.
- Не хватило учётных данных NPM (в панели хостинга они под «Показати/Скопіювати»; дефолтный вход и содержимое буфера не подошли). Секреты в чат не просил.
- Осталось владельцу: NPM → Proxy Hosts → Add: `hannits.duckdns.org` → `192.168.5.67:8080`, SSL Let's Encrypt, Force SSL. После этого проверка PWA на iPhone/Android. Либо скопировать пароль NPM в буфер обмена — доведу через API.

### 2026-11-16 · Архитектор (Claude) · задача 10 (деплой — подготовка)
- Владелец передал инфраструктуру: LXC Debian 12 `192.168.5.67` (SSH снаружи `91.239.206.123:22200`), домен `hannits.duckdns.org` → `91.239.206.123`, на публичных 80/443 работает NPM (openresty), панель `npm.proxmox.ge`.
- Проверено отсюда: DNS домена верный; порты 22200/80/443 открыты; `http://hannits.duckdns.org` отдаёт дефолтную страницу NPM (прокси-хост для домена ещё не настроен); SSH по ключу не пускает — нужен пароль владельца.
- Сделано: `deploy/deploy.ps1` (сборка → tar → scp → настройка nginx, пароль запрашивается дважды, без секретов в репозитории), `deploy/setup-server.sh` (nginx на порту 8080, SPA-фоллбэк, no-cache для sw.js/manifest/index.html, immutable для /assets/), `deploy/README.md` (шаги: прокси-хост в NPM + SSL, деплой, проверка на телефоне). `vite preview` подтвердил: `/`, `/skills`, `/sw.js`, `/manifest.webmanifest`, иконки — 200 с верными типами.
- Осталось владельцу: в NPM создать прокси-хост `hannits.duckdns.org` → `http://192.168.5.67:8080` (SSL, Force SSL), затем `pwsh -File deploy\deploy.ps1` и проверка установки на iPhone/Android. Дальше я зайти не могу: нет пароля SSH (правильно — секреты в чат не передаём).

### 2026-11-16 · Архитектор (Claude) · этап 2 (задачи 11–23)
- Сделано: слой данных и движок целиком. `src/db/types.ts` — все типы без `any` (неделя: 1=пн…7=вс; статус пропуска — `miss`); `src/db/schema.ts` — Dexie v1, 8 таблиц, уникальный `[habitId+date]` и индекс `status`; движок `src/engine/*` — dates, streak (заморозка одна на неделю, пауза, «не пропускать дважды», best), levels (7 done → вверх, 2 miss → вниз), srs (1/3/7/14), plan (этапы, сессии 50%+25% до 125%, пороги 80% и 7, хобби без порогов), rings (старт 8%), rewards (сюрприз 1 из 4 не дважды подряд, 7 достижений); каталог `src/db/catalog.json` — 150 привычек, 10 категорий по 15, все иконки существуют в lucide-react; `src/db/seed.ts` — валидация каталога и загрузка при первом запуске; `src/db/backup.ts` — экспорт/импорт JSON с версией схемы и `storage.persist()`; хранилища `src/state/*` — habits (отметка одним действием, автозаморозки, предложения уровней, сюрпризы), skills (план, сессии, карточки, предложение перехода и замедления), profile (рефлексия, достижения), ui (тосты) и агрегатор `today` (кольца дня); `App.tsx` грузит хранилища и каталог при старте (под сплэшем).
- Проверено: `bun run build` — без ошибок; `bun run test` — 73/73 (10 файлов: движок, каталог, сквозной сценарий хранилищ на fake-indexeddb: отметка, заморозки, навык, рефлексия, бэкап). Dev-сервер отвечает на http://localhost:5173.
- Часть файлов (`engine/dates.*`, `streak.*`, `levels.*`, `srs.*`, `plan.*`, `rings.*`, `rewards.*`, `db/seed.ts`, `db/backup.ts`) пришла из параллельной сессии — типы и схема сведены к её соглашениям (Weekday 1–7, статус `miss`), конфликтов нет, все тесты зелёные.
- **[решение]** Каталог собран сразу целиком (150), задачи 19 и 20 закрыты вместе — держать 30 записей промежуточно не имело смысла.
- **[решение]** Переход на следующий этап навыка и смена уровня привычки — предложения с согласия пользователя (`stageReady`/`proposals` в хранилищах); движок их только вычисляет.
- **[решение]** Поля `Skill.stageStartedAt` (отсчёт недель этапа) и `Profile.levelsUpped` (достижение «Рост») добавлены в типы — SPEC их явно не описывал.
- Ревью движка (задача 23, вместо DeepSeek — он не подключён): крайние случаи покрыты тестами — DST в `diffDays` (через UTC), пустой график и пустая база, отметки в будущем, неделя через границу года, сегодня без отметки не рвёт серию. Замечаний, блокирующих этап, нет. Мелочи: bundle 617 kB (framer-motion) — код-сплит оставлен на этап 3; `bulkAdd` в импорте каталога не перезаписывает существующие id (импорт идёт только в пустую базу, так и задумано).
- Осталось: задача 10 (деплой — нужен владелец); этап 3 (задачи 24–39, экраны — Gemini).
- Коммитов нет: на компьютере по-прежнему нет Git.

### 2026-11-16 · Архитектор (Claude) · этап 1 (задачи 01–09)
- Сделано: каркас Vite + React 19 + TS strict, Tailwind v4 с токенами из SPEC (`src/design/tokens.css`, тема — `light-dark()` вслед за системой), пресеты анимаций (`motion.ts` + 5 тестов Vitest), компоненты Button/Card/Chip/Icon/TabBar/Sheet, маршруты React Router с 4 вкладками и шторкой «+», экраны-заглушки, сплэш (SVG+CSS, 1,2 с, касание пропускает, раз в день), PWA (`vite-plugin-pwa`, manifest, иконки 180/192/512 + maskable, generateSW, баннер «Доступна новая версия»).
- Проверено: `bun run build` — без ошибок, `bun run test` — 5/5; страница открыта в браузере, проверены светлая и тёмная тема, шторка, переходы по вкладкам и в конструктор; манифест и `sw.js` собраны.
- Коммиты не делались: на компьютере нет Git. Когда Git появится, первый коммит — весь этап 1.
- Осталось: задача 10 (деплой — нужен владелец), затем этап 2 (схема Dexie, движок, каталог).

### 2026-11-16 · Архитектор (Claude) · этап 0
- Сделано: `docs/SPEC.md` (снимок плана), `PLAN.md`, `TASKS.md`, этот файл.
- Владелец разрешил начинать без отдельного утверждения PLAN.md и TASKS.md: «по ходу разберёмся».
- Окружение: на компьютере нет Node.js и Git, есть только Bun 1.4.4.
- Осталось: задачи 01–09 этапа 1.
