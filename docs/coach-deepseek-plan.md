# План: Наставник V2 — ИИ-слой на DeepSeek («Принцип Айсберга»)

> **Статус:** план, код не менялся · составлен 2026-11-21 по `main` @ `2ea3041` (#51), сверен с `b6cfee8` (#52) · задачи **#98–#105**
> **Основание:** черновик владельца «Архитектурный аудит Stride: DeepSeek Core», [coach.md](coach.md), [audit/2026-11-19-ai-coach.md](audit/2026-11-19-ai-coach.md), [synergy-gambling-therapy.md](synergy-gambling-therapy.md).
> **Как пользоваться:** каждый этап из §8 — отдельная задача. Агент переводит её в TASKS.md в `[~]`, выполняет шаги по порядку, проходит проверки из §11, делает один коммит `#N …` и пишет запись сверху NOTES.md.

---

## 0. Суть в пяти строках

1. **Принцип Айсберга.** Под водой работают движок и сервер, над водой пользователь видит одну фразу и одну кнопку.
2. **Главный инвариант.** **Что сказать** (вид реплики, рычаг, режим, числа, микро-действие) решает детерминированный движок `src/engine/coach`. DeepSeek решает только **как сказать**. Каждый ответ модели проверяет валидатор, и если проверка не пройдена, показывается локальный текст V1.
3. **Четыре точки входа без новых экранов:**
   - реплика дня на «Сегодня» и срочная плашка сверху;
   - кнопка «Вскрыть мысль» в дневнике мыслей;
   - живые тексты пушей;
   - три инсайта недели на «Прогрессе».
4. **Приватность.**
   - По умолчанию ИИ выключен.
   - После включения наружу уходят только агрегаты.
   - Текст мысли уходит только по нажатию на конкретной записи.
   - Ключ хранится только на сервере.
5. **Стоимость** около $0,10–0,20 в месяц на пользователя. Есть дневные лимиты, бюджетный предохранитель и выключатель `COACH_ENABLED=0`. Новых npm-пакетов не нужно: хватает `fetch`, `node:crypto` и `bun:sqlite`.

---

## 1. Что исправлено относительно черновика

| Черновик | Что на самом деле в коде | Как сделано в плане |
|---|---|---|
| Экраны в `src/screens/recovery/` | Дневник, разбор срыва, тяга, план безопасности лежат в `src/screens/plan/` (`ThoughtRecordSheet.tsx`, `LapseReviewSheet.tsx`, `QuickUrgeSheet.tsx`, `SafetyPlanSheet.tsx`, `RecoveryScreen.tsx`) | Пути исправлены |
| Эндпоинт `/api/coach/eval` на :8099 | nginx пускает к :8099 только `^~ /api/telegram/` (сниппет из `deploy/setup-telegram.sh`), остальные `/api/*` отдают 404 | Маршруты `/api/telegram/coach/*`, код в новой папке `server/coach/`, nginx не трогаем |
| Ключ в `telegram.env` | Релиз демона (`deploy/telegram.mjs` + `setup-telegram.sh`) переписывает `telegram.env` и оставляет только `TELEGRAM_BOT_TOKEN` и `SESSION_SECRET` | Отдельный файл `/srv/stride/telegram/coach.env` через `EnvironmentFile=-…` в юните |
| Пуши «через Apple APNs» | Сервер шлёт Web Push (RFC 8291/8292, VAPID) на эндпоинт подписки. Для iPhone это push-сервис Apple, с APNs напрямую сервер не общается | Используем существующий `server/telegram/webpush.js` |
| «Генерация текста в `schedule.js` перед отправкой» | `selectReminders` — чистая функция. Каждую минуту она заново возвращает все ещё актуальные напоминания (окно до 120 мин), от дублей защищает только `store.claim` | ИИ вызывается строго после `claim`, с таймаутом 3,5 с и откатом на шаблон |
| DeepSeek без уточнения модели | На 2026-11-21 есть `deepseek-flash` (V4.1-Flash-1017) и `deepseek-v4-pro` (V4-Pro-0813). `deepseek-chat` и `deepseek-reasoner` объявлены к отключению с 24.07.2026. Режим размышления включён по умолчанию | Явно `deepseek-flash` и `thinking: disabled` для коротких реплик |
| «Разбор за 1 секунду» | В реальности ответ приходит за 1,5–4 с | Локальный текст показывается сразу, ИИ-текст плавно его подменяет (в `CoachLine.tsx` смена по `key={line.text}` уже есть) |
| «Капризный подросток», «фоновый стыд» | Модуль восстановления посвящён игровой зависимости. В проекте закреплены AVE-протокол и правило «стыда за мини-версию нет» (PLAN.md §5) | Давим на импульс, а не на человека: язык режимов схема-терапии из synergy-doc. После срыва и при перегрузе включается только бережный режим (§5) |
| «КПТ-терапевт», «высокий риск выгорания» | PLAN.md §8б: приложение — инструмент самопомощи, а не профессиональный курс КПТ; сводки описывают только записи пользователя и не являются оценкой риска или диагнозом | Наставник не называет себя терапевтом и не оценивает риск. Режимы — внутренние, тексты говорят только о записях пользователя |
| Плашка Наставника вверху «Сегодня» | `CoachLine` сейчас лежит в свёрнутом блоке «Советы и предложения» (`today/index.tsx:455`) по решению реструктуризации 2026-11-20 | Вверх выходят только срочные реплики (`CoachNudge`), остальное остаётся как есть |
| Дневник с искажениями | В `ThoughtRecord` 7 текстовых колонок, поля для искажений нет | Новое поле `distortions?: DistortionId[]`. Оно без индекса, поэтому версию схемы поднимать не нужно |
| «Меню переносится 3-й раз» | У `Task` нет счётчика переносов | Новое поле `Task.postponedCount?: number` (этап 1, шаг 10) |
| «Данные дневника уже структурированы, бери» | `thoughtRecords`, `lapseReviews`, `recoveryPlan` и журнал тяги хранятся только на устройстве. UI обещает «Только на этом устройстве», а `.agents/memory/private-recovery-backups.md` запрещает серверные API без явного согласия владельца | Три уровня согласия (§4), честные тексты, решение владельца №2 (§9) |
| Тесты «100%» | 247 тестов в 43 файлах. CI (`.github/workflows/deploy.yml`) тесты не запускает и собирает клиент без `VITE_VAPID_PUBLIC_KEY` | Чиним в этапе 0 |

---

## 2. Исходное состояние (проверено по коду)

**Клиент**
- Движок V1: `src/engine/coach/analyze.ts` (`analyzeCoach(input, today) → CoachFacts`, окно 28 дней) и `compose.ts` (9 видов `CoachMessage`, `TONE`, `coachMessages`, `coachLine`).
- Состояние: `src/state/coach.ts` — синхронный `useCoach()` на `useMemo`, а `renderLocal()` — заложенная точка апгрейда. Данные восстановления в Наставник сейчас не попадают.
- UI: `src/screens/today/CoachLine.tsx` (тоны `calm/warn/win/grow`) и карточки `coach.cards` в блоке «Наблюдения» в `src/screens/progress/index.tsx`.
- Типы в `src/db/types.ts`:
  - `ThoughtRecord`: id, date, situation, automaticThought, emotions, evidenceFor, evidenceAgainst, balancedThought, action, createdAt;
  - `UrgeEntry`: date, urge, intensity 1–10, emotion, at?, hour?;
  - `LapseReview`: whatHappened, triggers[], thoughts[], feelings[], whatHelped[], nextTime;
  - `RecoveryPlan`: enabled, startedAt, relapses[], dailySpend, currency, values[], warningSigns[], triggers[], barriers[];
  - поля привычки `Habit.identity/anchor/fallback/allowance/obstacle` и профиля `Profile.name/identity`.
- Что синхронизируется (`src/db/changeTracking.ts`): habits, checkins, skills, sessions, cards, reflections, profile, tasks, goals. Только на устройстве: recoveryPlan, lapseReviews, thoughtRecords и журнал тяги (`localStorage stride:urges`, `src/state/urges.ts`).
- Хранилища: `useRecoveryStore` (`state/recovery.ts`), `useHabitStore`, `useTaskStore`, `useSyncStore` (сессия `{token, userId, email}`). Для тяги — функции `urgeLog()` и `addUrge()`.
- Восстановление (состояние на `b6cfee8`):
  - `ThoughtRecordSheet` — мастер из трёх шагов на `RecoveryStepNav`: 1 — ситуация и мысль, 2 — эмоции и факты, 3 — взвешенная мысль и действие;
  - у `RecoveryPlan` есть `practiceHistory?` (отметки выполненных практик);
  - в `src/engine/recovery.ts` уже есть `lastRelapse`, `recentHighUrges`, `urgePatterns`, `recoveryRecommendation` — режимы Наставника строятся на них.
- PLAN.md §8б (решения проекта): данные восстановления остаются на устройстве; сводки описывают только записи пользователя и не являются оценкой риска или диагнозом; короткие практики нельзя выдавать за профессиональный курс КПТ; срыв описывается без осуждения (NICE NG248).
- Сеть: same-origin, CSP `connect-src 'self'`. Образец обёртки — `src/db/telegram.ts` (таймаут 20 с, коды ошибок). Service worker запросы к `/api/*` не кэширует.
- Кризисных контактов и телефонов доверия в коде нет.

**Сервер**
- `server/telegram/index.js` — это Bun, `Bun.serve` на 127.0.0.1:8099 с телом запроса до 16 КиБ. `idleTimeout` не задан, поэтому Bun по умолчанию рвёт соединение после 10 с простоя. В проде работает один скомпилированный бинарь `/srv/stride/telegram/stride-telegram`, юнит `stride-telegram.service`.
- `service.js` — диспетчер `/api/telegram/*` с белым списком действий (около строки 30). Каждый запрос, кроме `health`, проверяется через PocketBase `auth-refresh`. Дальше (около строки 59) стоит гейт `bot-unavailable` на случай, если не задан токен бота.
- SQLite `notifications.sqlite` (`store.js`): таблицы users, links, deliveries, metadata. Миграции аддитивные: `ALTER TABLE` после проверки через `PRAGMA table_info`.
- Пуши:
  - `schedule.js: selectReminders(records, settings, now)` возвращает `{key, tag, title, body, url, text}`;
  - `service.js: runNotifications` раз в 60 с читает записи пользователя из PocketBase его же JWT, от дублей защищает `store.claim`;
  - `webpush.js: sendWebPush` работает без таймаута и не чистит подписки, ответившие 404/410.
- Деплой: `deploy/deploy.ps1` выкладывает только статику и PocketBase, демон выкладывает только `node deploy/telegram.mjs`. Есть ли на сервере демон с `webpush.js`, по репозиторию установить нельзя.
- Тесты: Vitest на весь проект (`bun run test`). Серверных тестов 5 файлов и 16 кейсов, `fetcher` в них внедряется.

---

## 3. Целевая архитектура

```
УСТРОЙСТВО (офлайн-первое)                       СЕРВЕР hannits (LXC)                       DeepSeek
┌──────────────────────────────────┐             ┌──────────────────────────────────────┐      ┌─────────────────┐
│ screens: CoachLine · CoachNudge  │   HTTPS     │ nginx ^~ /api/telegram/ → :8099      │      │ deepseek-flash  │
│          ThoughtRecordSheet      │   same-     │ stride-telegram (Bun)                │ JSON │ deepseek-v4-pro │
│          «Прогресс»: инсайты     │   origin    │  server/coach/                       │─────►│ (OpenAI-формат) │
│ state:   coach (локально, сразу) │───────────► │   routes · limits · prompts · scrub  │◄─────│                 │
│          coachAi (сеть, кэш)     │  JWT PB     │   deepseek.js (таймауты, предохр.)   │      └─────────────────┘
│ engine:  pacing → levers → brief │◄─────────── │   валидатор = src/engine/coach/*.ts  │
│          validate · crisis       │ {text}|204  │  schedule → claim → ИИ-текст → push  │
│ db:      Dexie; дневник — ТОЛЬКО │             │  SQLite: coach_settings/cache/usage  │
│          здесь                   │             └──────────────────────────────────────┘
└──────────────────────────────────┘
```

**Инварианты**
1. Движок решает ЧТО, модель решает КАК. Рычаг, режим, числа и действие приходят в модель готовыми.
2. Локальный текст показывается мгновенно и всегда. ИИ-текст лишь улучшает его, и если он не пришёл, пользователь этого не замечает: тостов об ошибках нет.
3. Каждый ответ модели проходит `validateCoachText`. Не прошёл — показывается локальный текст.
4. Ни имени, ни заметок, ни дневника без нажатия. Имя подставляется на устройстве вместо `{name}`.
5. Ключ хранится только в `coach.env` на сервере. В клиенте, git и логах его нет.
6. `COACH_ENABLED=0` возвращает приложение в V1 без выпуска нового клиента.
7. Сервер переиспользует чистые модули `src/engine/coach/*`, `src/engine/streak.ts` и лексиконы из `src/content/ru.ts` (Bun импортирует TS напрямую, а `ru.ts` ничего не импортирует). Поэтому логика клиента и сервера не расходится. `tsc -b` папку `server/` не проверяет, флаги менять не нужно.

---

## 4. Приватность и согласие

| Уровень | Что уходит в DeepSeek | Когда | Где хранится согласие |
|---|---|---|---|
| **0 · Выключено** (по умолчанию) | Ничего | — | — |
| **1 · «Умный Наставник»** | Числа (доли, серии, счётчики, день недели, час); названия привычек и задач до 40 символов; формулировка идентичности до 60 символов (только для рычага «идентичность»); вид реплики, рычаг, режим | Реплика дня (не чаще раза за слот), пуши, инсайты недели | `coach_settings.consent_at` на сервере |
| **2 · «Вскрыть мысль»** | Поля «Ситуация», «Автоматическая мысль» и «Эмоции» одной записи (до 2000 символов). Перед отправкой из текста вырезаются телефоны, email, номера карт и ссылки | Только по нажатию кнопки в конкретной записи | Разовое согласие на устройстве (`stride:coach-thought-consent`) |

**Не уходит никогда:**
- имя из профиля;
- заметки рефлексий;
- тексты разборов срыва;
- триггеры словами;
- журнал тяги;
- суммы денег из плана восстановления.

Таблицы восстановления по-прежнему не синхронизируются.

**Сервер.**
- Тела запросов и ответы модели не логируются. В лог идут только вид, модель, задержка, токены и итог.
- Разбор мысли не кэшируется.
- `user_id` для DeepSeek — первые 32 символа `sha256(pbUserId + COACH_SALT)`: провайдер требует не передавать в нём личные данные.

**DeepSeek.** По политике провайдера данные хранятся на серверах в КНР, срок хранения для API не указан. Это нужно простыми словами написать в экране согласия.

**Тексты в `src/content/ru.ts`, которые меняются ради честности:**
- `plan.recovery.thought.intro` — добавить: «Записи хранятся только на этом устройстве. „Вскрыть мысль“ отправляет текст этой записи на ИИ-сервер — только по твоему нажатию.»
- `plan.recovery.enableHint` (сейчас: «Это необязательно. Записи хранятся на этом устройстве и не синхронизируются.») — дописать: «ИИ-разбор мысли — только по кнопке».
- `plan.recovery.subtitle` («Личное пространство поддержки · данные остаются на устройстве») и `plan.recovery.urge.hint` остаются верными, потому что хранение не меняется.
- PLAN.md §8б — если владелец ответит «да» на решение №2, дописать туда исключение: текст одной записи уходит на разбор только по нажатию и нигде не хранится вне устройства.
- Новый раздел `ru.coachAi`: согласие, настройки, метка «ИИ», кризисная карточка, названия искажений и лексиконы.

---

## 5. Политика тона и безопасность

### 5.1 Режимы (`pacingMode`, приоритет сверху вниз)

Сигналы восстановления учитываются, только если `RecoveryPlan.enabled`.

| Режим | Условие | Что разрешено |
|---|---|---|
| `afterLapse` | Срыв (`RecoveryPlan.relapses` или дата в `lapseReviews`) за последние 72 ч | Только `aveReset`: «срыв — это данные, не приговор», разбор, мини-шаг |
| `overload` | Любое из условий: ≥3 записей тяги за 48 ч; тяга ≥8 за 24 ч; настроение ≤2 два дня подряд; серия на паузе у ≥2 привычек | Только `compassion`: мини-версия на 60 с, SOS |
| `momentum` | ≥80% запланированного за 14 дней, нет тяги ≥7 за 72 ч, нет срыва 14 дней | Все рычаги по тону пользователя и `momentumChallenge` |
| `steady` | Всё остальное | Рычаги по тону пользователя |

### 5.2 Рычаги (`planCoach`)

| Рычаг | Когда срабатывает | Минимальный тон | Пример «над водой» |
|---|---|---|---|
| `lossAversion` — ловушка потерь | Вечер (с 18:00), открыта привычка с серией ≥3 | Прямой | «19 дней подряд. Сегодня хватит мини-версии — две минуты, и серия живёт.» |
| `patternExposure` — разоблачение паттерна | Сегодня худший день недели: доля выполнения <0,5 и ≥3 пропуска за 28 дней | Прямой | «Четверг — твой самый слабый день: 3 пропуска за месяц. Сломай сценарий первым делом.» |
| `futurePacing` — контраст сожаления | Вечер, за сегодня ни одной отметки | Прямой | «Через пару часов спать. Одна отметка сейчас — и день закончится победой.» |
| `identityStake` — ставка на идентичность | У открытой привычки заполнено `Habit.identity`, режим steady или momentum | Жёсткий | «В твоём контракте: „Я строю систему“. Система делает 10 минут, даже когда не хочется. Импульс подождёт.» |
| `momentumChallenge` — разгон | Режим momentum и привычка на автопилоте (существующий `autopilot`) | Мягкий | «12 из 14 дней. Эта планка пройдена — поднимем уровень?» |
| `compassion` — бережный | Режим overload | Принудительно | «Сегодня без героизма. Одна минута мини-версии — главное не бросить.» |
| `aveReset` — после срыва | Режим afterLapse | Принудительно | «Срыв — это данные, а не приговор. Разберём, что случилось, и вернёмся к мини-шагу.» |
| — | Ничего срочного | — | Обычная ротация V1 (`coachLine`) |

**Тон пользователя** выбирается в настройках:
- **Мягкий** — только compassion, momentumChallenge и информационные реплики.
- **Прямой** (по умолчанию) — плюс lossAversion, patternExposure и futurePacing.
- **Жёсткий** — плюс identityStake.

В режимах `overload` и `afterLapse` тон принудительно становится мягким, и это не отключается.

### 5.3 Жёсткие запреты (и в системном промпте, и в валидаторе)
- **Ярлыки и оскорбления человека:** «слабак», «лузер», «капризный подросток», «ничтожество» и подобное. Давление направлено на импульс («говорит импульс или ты?»). Это язык режимов схема-терапии «Импульсивный ребёнок / Здоровый взрослый» из synergy-doc.
- **Стыд и вина:** «стыд», «позор», «жалкий», «должно быть стыдно».
- **Числа, которых нет в брифе.**
- **Диагнозы и медицина:** медицинские советы, обещания вылечить, сравнение с другими людьми.
- **Не терапия и не оценка риска** (PLAN.md §8б): Наставник не называет себя терапевтом, а разбор — терапией или курсом КПТ. Режимы внутренние: в текстах нет «высокого риска», «выгорания» или «зависимость усилилась», только описание записей пользователя («за два дня три записи тяги»).
- **Грамматический род:** не использовать прошедшее время с родом («сделал/сделала»), только настоящее время или безличные обороты.
- **Язык и форма:** только русский, без китайских и латинских фраз, без markdown и эмодзи (значок даёт интерфейс).
- **Пуши.** Экран блокировки видят посторонние, поэтому ни слова про игру, ставки, казино, тягу, срыв, зависимость, долги и деньги.
- **Микро-действие в разборе мысли:** никаких игровых действий («сыграй по чуть-чуть», «отыграйся»).

### 5.4 Кризисный протокол
- `detectCrisis(text, phrases)` вызывается на устройстве до отправки и повторно на сервере.
- Лексикон состоит из фраз, а не отдельных слов: «покончить с собой», «не хочу жить», «убить себя», «суицид», «самоубийств», «лучше бы меня не было», «нет смысла жить», «причинить себе вред». Отдельное слово «вскрыть» **не включать**, так называется кнопка. Владелец просматривает лексикон перед релизом.
- При срабатывании DeepSeek не вызывается, а показывается `CrisisCard`:
  - короткий тёплый текст;
  - «Позвонить 112» (`tel:112`);
  - «Позвонить: {контакт}» (новое поле `RecoveryPlan.supportContact`);
  - «Открыть SOS»;
  - «План безопасности».
- Телефоны доверия владелец проверяет и добавляет сам, сейчас в коде их нет.
- Учитывается только счётчик срабатываний, без текста.

---

## 6. Контракты API сервера

**Общие правила.**
- База — `/api/telegram/coach/`.
- Заголовок `Authorization: Bearer <JWT PocketBase>`, как у `push-subscription`.
- Формат JSON, `Cache-Control: no-store`.
- Маршруты добавляются в белый список `service.js` и обрабатываются **до** гейта `bot-unavailable`.
- Ошибки — стабильные коды через `PUBLIC_ERRORS`.

| Метод и путь | Тело запроса | Ответ |
|---|---|---|
| `GET coach/settings` | — | `200 {enabled, push, tone, consentAt}` |
| `PUT coach/settings` | `{enabled: boolean, push: boolean, tone: 'soft' \| 'direct' \| 'hard'}` | `200`, как у GET. При `enabled: true` ставится `consentAt`, если он пустой |
| `DELETE coach/settings` | — | `204`, стирает согласие, кэш и учёт пользователя |
| `POST coach/line` | `{brief: CoachBriefV1}` | `200 {text, lever}` или `204` (показывать локальный текст) |
| `POST coach/thought` | `{situation?: string, thought: string, emotions?: string}` | `200 {crisis: true}`, или `200 {crisis: false, distortions, payoff, counter, action: {text, minutes}}`, или `204` |
| `PUT coach/state` (этап 5) | `{pacing: PacingMode \| null}` | `204`, значение живёт 36 ч |
| `POST coach/insights` (этап 6) | `{week: 'YYYY-Www', brief: WeeklyBriefV1}` | `200 {cards: [{kind: 'trap' \| 'lever' \| 'record', text}]}` или `204` |

Коды ошибок: `coach-disabled` 503, `coach-consent-required` 403, `coach-rate-limited` 429, `coach-invalid` 400, `coach-unavailable` 503. На любой из них клиент молча показывает локальный текст.

Пример `CoachBriefV1` (его собирает `buildBrief`, сервер принимает только эти поля):

```json
{
  "v": 1,
  "date": "2026-11-21", "weekday": 6, "hour": 21, "slot": "evening",
  "tone": "direct", "pacing": "steady",
  "message": { "kind": "risk", "habit": "Чтение", "streak": 19 },
  "lever": "lossAversion",
  "action": { "kind": "miniHabit", "minutes": 2 },
  "facts": { "plannedToday": 3, "doneToday": 1, "weekDone": 12, "lastWeekDone": 9, "worstWeekday": 4 },
  "limits": { "maxChars": 140, "maxSentences": 2 }
}
```

**Лимиты** (значения по умолчанию задаются в `coach.env`):
- реплика — не больше одного запроса на слот и 4 в день;
- разбор мысли — 10 в день;
- инсайты — 2 в неделю;
- ИИ-пуши — 8 в день;
- глобально — 500 вызовов в день (`COACH_DAILY_LIMIT`);
- бюджет — `COACH_BUDGET_USD` в месяц. При превышении сервер отвечает `coach-unavailable` до начала следующего месяца.

---

## 7. Вызов DeepSeek

`POST https://api.deepseek.com/chat/completions` (OpenAI-формат), заголовок `Authorization: Bearer ${DEEPSEEK_API_KEY}`:

```json
{
  "model": "deepseek-flash",
  "messages": [
    { "role": "system", "content": "<стабильный промпт>" },
    { "role": "user", "content": "<бриф JSON>" }
  ],
  "thinking": { "type": "disabled" },
  "response_format": { "type": "json_object" },
  "max_tokens": 200,
  "temperature": 0.9,
  "stream": false,
  "user_id": "<32 hex>"
}
```

| Вид | Модель | Размышление | max_tokens | temperature | Таймаут | Повторов |
|---|---|---|---|---|---|---|
| line | `deepseek-flash` | выкл. | 200 | 0,9 | 8 с | 1 |
| push | `deepseek-flash` | выкл. | 160 | 0,9 | 3,5 с | 0 |
| thought | `deepseek-flash` | выкл. (в этапе 7 сравнить с вкл. + `reasoning_effort: "low"`) | 500 | 0,4 | 15 с | 1 |
| insights | `deepseek-v4-pro` | выкл. | 700 | 0,6 | 30 с | 1 |

**Правила:**
- **JSON-режим.** В системном промпте должны быть слово «json» и пример ответа. Если `content` состоит из одних пробелов, это пустой ответ: один повтор, затем `204`.
- **Режим размышления.** В нём `temperature` не действует, а включён он по умолчанию, поэтому для коротких реплик выключаем его явно.
- **Ошибки.** 400, 401, 402 и 422 не повторяем. `402` (нет баланса) включает предохранитель на 1 ч, `429` — паузу 60 с. `400 Content Exists Risk` и отказ модерации (`message.refusal`) дают `204`.
- **Кэш контекста.** У DeepSeek он автоматический и работает по префиксу. Поэтому системный промпт должен быть одинаковым байт в байт (никаких дат внутри), версия хранится в константе `PROMPT_VERSION`, а всё изменчивое идёт в user-сообщение. В лог пишем `usage.prompt_cache_hit_tokens` и `usage.prompt_cache_miss_tokens`.
- **Модерация.** `safety_check` не включаем, остаётся `low` по умолчанию: `high` добавляет задержку и может ложно отказывать на теме азартных игр. Отказы всё равно обрабатываем. Если сервис станет публичным, решение пересмотреть.
- **Независимость от провайдера.** `COACH_BASE_URL`, `COACH_MODEL_FAST` и `COACH_MODEL_DEEP` задаются в env. Переход на другого провайдера с OpenAI-совместимым API клиент не затрагивает.
- **Цепочка таймаутов.** Модель (3,5–30 с) < `server.timeout(req, 45)` ≤ nginx `proxy_read_timeout 45s`. Клиент ждёт 12 с для реплики и 20 с для разбора мысли.

**Цены** (страница Models & Pricing на 2026-11-21, за 1 млн токенов, пик / вне пика):

| Модель | Вход из кэша | Вход | Выход |
|---|---|---|---|
| `deepseek-flash` | $0,006 / $0,003 | $0,30 / $0,15 | $1,20 / $0,60 |
| `deepseek-v4-pro` | $0,044 / $0,022 | $1,32 / $0,66 | $3,96 / $1,98 |

Пик — 01:00–04:00 и 06:00–10:00 UTC по будням (04:00–07:00 и 09:00–13:00 МСК), выходные целиком вне пика.

**Оценка расходов.**
- Одна реплика — около 1 500 токенов из кэша, 400 новых и 100 на выходе, то есть примерно $0,00025 в пик.
- При 15 вызовах в день выходит около $0,11 в месяц.
- Инсайты на Pro по выходным — около $0,01 в месяц.

---

## 8. Этапы

**Порядок:**
- #98 и #99 можно вести параллельно, они меняют разные файлы.
- #100 требует валидатор из #99.
- #101 требует #100 (маршруты).
- #102 требует #100 и crisis/distortions из #99.
- #103 требует #98 и #100.
- #104 требует id искажений из #102.
- #105 идёт последним.

Каждый этап — одна задача в TASKS.md и один коммит `#N описание` по протоколу `task-delivery-protocol`.

### Этап 0 · #98 · Подготовка сервиса уведомлений к ИИ

**Зачем.** Без этого этапа:
- ключ сотрётся при первом же релизе демона;
- долгий ответ модели оборвётся через 10 с;
- зависший push заблокирует планировщик;
- CI будет выкатывать клиент без VAPID-ключа.

**Файлы:** `deploy/setup-telegram.sh`, `deploy/telegram.mjs`, `server/telegram/index.js`, `server/telegram/service.js`, `server/telegram/webpush.js`, тесты `server/telegram/*.test.js`, `.github/workflows/deploy.yml`, `.claude/launch.json`, `server/telegram/README.md`.

**Пересечение с параллельной работой (на 2026-11-21).** Агент Gemini в коммите `b6cfee8` («#52») уже добавил в `schedule.js: localClock` откат на UTC при неверном часовом поясе. Поэтому в шаге 4 остаётся только отказ на входе. «Автоочистку 410» (шаг 3) Gemini записал себе в остаток: перед стартом проверить, не сделана ли она, и не дублировать.

**Срочно, до этапа:** скрипты подтверждают, что каждый `node deploy/telegram.mjs` стирает из `telegram.env` строки `VAPID_*` (telegram.mjs:48 пишет только две переменные, setup-telegram.sh:62–73 переносит из старого файла только `SESSION_SECRET`). Если демон перевыпускался после #49, системные пуши могли тихо отключиться. Проверка: «Проверить» в карточке напоминаний профиля, тестовый push должен прийти.

**Шаги:**
1. `setup-telegram.sh`, юнит `stride-telegram.service`: после существующей строки `EnvironmentFile=` добавить `EnvironmentFile=-/srv/stride/telegram/coach.env`. Минус означает, что файл необязателен и демон стартует без него.
2. `setup-telegram.sh` и `telegram.mjs`: при слиянии `telegram.env` сохранять все строки, которые релиз сам не пишет. Сейчас они теряются, включая `VAPID_*` (см. setup-telegram.sh около строк 62–73 и telegram.mjs около строки 48). Тест: старый файл с `VAPID_PRIVATE_KEY` после слияния сохраняет эту строку.
3. `webpush.js: sendWebPush`: добавить `signal: AbortSignal.timeout(10_000)` и `redirect: 'error'`. На ответ 404 или 410 обнулять `push_subscription` пользователя и писать в историю `push-expired`.
4. `service.js`, маршрут `push-subscription`: принимать только `https:`-эндпоинты известных push-сервисов (`web.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`). Часовой пояс проверять так же, как в `validateSettings`.
5. `health` должен отвечать `{ ok: true, version, features: ['webpush'] }`, где версия берётся из `package.json` при сборке бинаря. Так `verify_live.py` и человек увидят, какой демон работает на сервере.
6. `index.js`: в `fetch(request, server)` пробросить `server` в диспетчер и для путей `/api/telegram/coach/` вызывать `server.timeout(request, 45)` (Bun ≥1.1.27). Глобальный `idleTimeout` не трогать.
7. `.claude/launch.json`: заменить порт `5173` на `5000`. В `vite.config.ts` стоит `port: 5000, strictPort: true`, поэтому со старым портом предпросмотр в панели браузера не находит сервер.
8. `.github/workflows/deploy.yml`:
   - перед сборкой запускать `bun scripts/dev_tools/audit_stride.ts` и `bun run test`;
   - в шаг сборки добавить `VITE_VAPID_PUBLIC_KEY: ${{ vars.VITE_VAPID_PUBLIC_KEY }}` (ключ публичный);
   - переменную владелец заводит сам: Settings → Secrets and variables → Actions → Variables.

**Готово, когда:**
- зелёные новые тесты: слияние env, таймаут, 404/410, отказ http: и чужих хостов, неверный часовой пояс;
- аудит показывает 0 ошибок;
- сборка проходит;
- проходит `eval_gate --no-live`.

Деплой демона — только по просьбе владельца: `node deploy/telegram.mjs`. После него проверить:
- `https://hannits.duckdns.org/api/telegram/health` показывает `version`;
- `python scripts/verify_live.py` проходит;
- `https://ccpptt.duckdns.org/` отвечает 200.

**Коммит:** `#98 подготовка сервиса уведомлений к ИИ-наставнику`.

### Этап 1 · #99 · Движок Наставника V2 (чистые функции)

**Зачем:** вся логика «что сказать» становится детерминированной, тестируемой и одинаковой офлайн и онлайн.

**Новые файлы** в `src/engine/coach/`: `pacing.ts`, `levers.ts`, `brief.ts`, `validate.ts`, `crisis.ts`, `distortions.ts`, рядом тесты `*.test.ts`.
**Изменить:** `analyze.ts` (поле `paused` у `CoachHabit`), `compose.ts`, `index.ts`, `src/state/coach.ts`, `src/state/tasks.ts`, `src/db/types.ts`, `src/screens/today/CoachLine.tsx`, `src/content/ru.ts`.

**Типы (ориентир):**
```ts
export type PacingMode = 'momentum' | 'steady' | 'overload' | 'afterLapse'
export interface PacingSignals {
  recoveryEnabled: boolean
  urges: readonly { date: DateString; hour: number | null; intensity: number }[]
  lapses: readonly DateString[]            // RecoveryPlan.relapses ∪ даты lapseReviews
  moods: readonly { date: DateString; mood: number }[]
}
export function pacingMode(input: CoachInput, signals: PacingSignals, today: DateString): PacingMode

export type CoachToneSetting = 'soft' | 'direct' | 'hard'
export type Lever = 'lossAversion' | 'patternExposure' | 'futurePacing' | 'identityStake'
  | 'momentumChallenge' | 'compassion' | 'aveReset'
export type CoachAction =
  | { kind: 'miniHabit'; habitId: string; minutes: number }
  | { kind: 'levelUp'; habitId: string }
  | { kind: 'openSos' } | { kind: 'openLapseReview' } | { kind: 'openThought' }
export interface CoachPlan {
  message: CoachMessage
  lever: Lever | null
  pacing: PacingMode
  action: CoachAction | null
  urgent: boolean                          // плашка вверху «Сегодня»
}
export function planCoach(facts: CoachFacts, pacing: PacingMode, ctx: {
  hour: number; tone: CoachToneSetting; seed: number; identities: Readonly<Record<string, string>>
}): CoachPlan | null
```

**Шаги:**
1. **`compose.ts`.** Добавить виды `CoachMessage`: `care`, `reset`, `pattern {weekday, misses}`, `identity {title, identity}`, `future`, и тон `'care'` для care и reset. Старые 9 видов и `coachLine` не меняются, тесты V1 должны остаться зелёными.
2. **`analyze.ts`.** `CoachHabit` получает поле `paused: boolean`. Его заполняет `state/coach.ts` из хранилища серий.
3. **`pacing.ts`.** Пороги из §5.1 вынести в именованные константы, приоритет: afterLapse > overload > momentum > steady. Срывы и тягу считать существующими `lastRelapse`, `recentHighUrges` и `urgePatterns` из `src/engine/recovery.ts`, не дублируя их.
4. **`levers.ts`.** `planCoach` работает по таблице §5.2. В overload и afterLapse допускаются только compassion и aveReset с `urgent: true`. Вечерний риск и день паттерна тоже получают `urgent: true`.
5. **`brief.ts`:**
   - `buildBrief(plan, facts, ctx) → CoachBriefV1`: белый список полей, строки до 40 символов, идентичность до 60 и только для identityStake, имени нет;
   - `parseBrief(unknown) → CoachBriefV1 | null`: строгий разбор для сервера;
   - `briefKey(brief)`: FNV-1a от стабильной сериализации, это ключ кэша;
   - `allowedNumbers(brief)`.
6. **`validate.ts`.** `validateCoachText(text, rules)` возвращает `{ok: true}` или `{ok: false, reason}`. Проверки:
   - текст не пустой, длина и число фраз в пределах лимитов;
   - каждое число в тексте входит в `allowedNumbers`;
   - нет слов из стоп-лексикона (нормализация: нижний регистр, ё→е);
   - кириллица составляет не меньше 0,8 всех букв, нет CJK;
   - нет символов `* # _` и обратной кавычки, нет ссылок.

   Кириллические диапазоны писать через `Ѐ-ӿ`, без кириллицы в исходнике (правило `text-outside-ru`).
7. **`crisis.ts` и `distortions.ts`.** `crisis.ts` содержит `detectCrisis(text, phrases)`. В `distortions.ts` 15 id:
   - 11 классических: `allOrNothing`, `overgeneralization`, `mentalFilter`, `discountingPositive`, `mindReading`, `fortuneTelling`, `catastrophizing`, `emotionalReasoning`, `shouldStatements`, `labeling`, `personalization`;
   - 4 игровых: `illusionOfControl`, `gamblersFallacy`, `chasingLosses`, `nearMiss`.
8. **`ru.ts`.** Добавить:
   - локальные варианты для новых видов: по 3 на вид, без грамматического рода;
   - `ru.coachAi.distortions`: название и одна строка пояснения на каждое искажение;
   - `ru.coachAi.lexicon.{crisis, banned, pushBanned, gamblingActions}`.

   Движку лексиконы передаются аргументом: импортировать `content` в `engine` запрещено.
9. **`state/coach.ts`.**
   - Собрать `PacingSignals` из `useRecoveryStore` (план и разборы), `urgeLog()` и рефлексий.
   - Тон брать из настроек, а до этапа 3 использовать `'direct'`.
   - Возвращать `{ line, cards, plan }`.

   Новые виды рендерятся локально через `ru.coach`.
10. **`types.ts` и `tasks.ts`.** Добавить `Task.postponedCount?: number` (поле без индекса, версию схемы не трогаем). Счётчик растёт, когда у открытой задачи дата сдвигается вперёд. Движок отдаёт задачу с ≥3 переносами в `facts`, чтобы рычаг `patternExposure` мог назвать её.
11. **`CoachLine.tsx`.** Стиль тона `care`: значок Lucide `HeartHandshake`, цвет только токеном из `tokens.css`. Если подходящего токена нет, добавить его для обеих тем.

**Готово, когда:**
- написано не меньше 30 новых тестов, которые покрывают:
  - границы порогов каждого режима и их приоритет;
  - в overload и afterLapse никогда не появляются lossAversion, identityStake и futurePacing;
  - тон «Мягкий» блокирует давление;
  - валидатор ловит выдуманное число, CJK, markdown, стоп-слова и лишние фразы;
  - фраза «Вскрыть мысль» не считается кризисной;
  - в брифе нет имени и заметок;
- аудит показывает 0 ошибок, включая `engine-impure`;
- все старые тесты зелёные;
- офлайн «Сегодня» в перегрузе уже показывает бережные реплики.

**Коммит:** `#99 движок Наставника V2: режимы, рычаги, бриф, валидатор`.

### Этап 2 · #100 · Серверный мост DeepSeek

**Новые файлы** в `server/coach/`:
- `deepseek.js` — клиент;
- `prompts.js` — системные промпты и `PROMPT_VERSION`;
- `routes.js` — обработчики;
- `limits.js` — лимиты и бюджет;
- `db.js` — таблицы `coach_*`;
- `scrub.js` — вырезание персональных данных;
- тесты `*.test.js`.

**Изменить:** `server/telegram/service.js` (белый список и вызов `routes.js` до гейта бота), `server/telegram/index.js` (чтение env), `server/telegram/README.md`.

**Переменные `coach.env`:**
```
DEEPSEEK_API_KEY=…            # секрет, только на сервере
COACH_SALT=…                  # секрет, ≥32 символов (openssl rand -hex 32)
COACH_ENABLED=1
COACH_BASE_URL=https://api.deepseek.com
COACH_MODEL_FAST=deepseek-flash
COACH_MODEL_DEEP=deepseek-v4-pro
COACH_DAILY_LIMIT=500
COACH_BUDGET_USD=3
```

**Таблицы** (аддитивно, по образцу `store.js`):
```sql
CREATE TABLE IF NOT EXISTS coach_settings (
  user_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, push INTEGER NOT NULL DEFAULT 0,
  tone TEXT NOT NULL DEFAULT 'direct', consent_at TEXT, pacing TEXT, pacing_at TEXT);
CREATE TABLE IF NOT EXISTS coach_cache (
  user_id TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, expires TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, key));
CREATE TABLE IF NOT EXISTS coach_usage (
  day TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0,
  hit_tokens INTEGER NOT NULL DEFAULT 0, miss_tokens INTEGER NOT NULL DEFAULT 0,
  out_tokens INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id, kind, model));
```
`coach_settings` — отдельная таблица, а не колонка в `users`: строка `users` удаляется вместе с подпиской при отказе `auth-refresh`. Записи `coach_usage` старше 400 дней чистить заодно с `deliveries`.

**Шаги:**
1. **`deepseek.js`.** `createDeepSeek({ apiKey, baseUrl, fetcher = fetch, now })` → `complete({ kind, model, system, user, maxTokens, temperature, timeoutMs, userId })` → `{ json, usage }`.
   - Образец — `telegramApi` из `transport.js`: `AbortSignal.timeout`, `redirect: 'error'`, ни ключа, ни текста в ошибках.
   - Коды ошибок:
     - `coach-unavailable` — 402, 5xx, таймаут, сеть;
     - `coach-rate-limited` — 429;
     - `coach-blocked` — `400 Content Exists Risk` или `message.refusal`;
     - `coach-bad-output` — пустой ответ или не JSON.
   - Предохранитель живёт в памяти: после 402 вызовы встают на паузу на 1 ч.
2. **`prompts.js`.** Для каждого вида — стабильный системный промпт по каркасу ниже. `userFor(kind, payload)` кладёт бриф JSON в user-сообщение.
3. **`routes.js`**, порядок обработки `POST coach/line`:
   1. Если `COACH_ENABLED` выключен или нет ключа — 503 `coach-disabled`.
   2. Если нет согласия (`enabled`) — 403.
   3. Проверка лимитов в `limits.js`.
   4. Разбор брифа: `parseBrief` из `../../src/engine/coach/brief.ts`, при ошибке — 400.
   5. Поиск в кэше по `briefKey`: если нашлось, ответ отдаётся без вызова модели.
   6. Вызов модели.
   7. Валидация: `validateCoachText` с лексиконами из `../../src/content/ru.ts` и `allowedNumbers(brief)`. Возвращённый `lever` должен совпасть с запрошенным.
   8. Если проверка не пройдена — один повтор с тем же запросом, затем 204.
   9. Запись в кэш до конца слота и в `coach_usage`.
   10. Ответ `200 {text, lever}`.
4. **`POST coach/thought`.**
   - До вызова модели — `detectCrisis`; при срабатывании ответ `{crisis: true}`.
   - `scrub.js` заменяет на «[скрыто]» email, телефоны `+7/8…`, 13–19 цифр подряд, ссылки и `@ник`.
   - Ответ модели валидируется:
     - `distortions` — только известные id и не больше трёх;
     - `payoff` — до 160 символов, `counter` — до 220;
     - `action.text` — до 90 символов и без `gamblingActions`;
     - `minutes` — от 1 до 10.
   - Не кэшировать.
5. **`GET/PUT/DELETE coach/settings`.** Тон — только `soft`, `direct` или `hard`. `DELETE` чистит у пользователя `coach_settings`, `coach_cache` и `coach_usage`.
6. **Логи.** Одна строка на вызов: `kind, model, ms, hit, miss, out, outcome`. Тела запросов и ответов не логировать.

**Каркас системного промпта (line):**
```
Ты — Наставник в приложении привычек Stride: опираешься на приёмы КПТ, коучинга и поведенческие рычаги,
но ты не терапевт, не ставишь диагнозов и не оцениваешь риск.
Получаешь бриф JSON с уже выбранными видом реплики, рычагом, режимом и фактами. Пиши ОДНУ реплику на русском,
обращение на «ты», не длиннее limits.maxChars символов и limits.maxSentences фраз. Можно начать с «{name}, » —
имя подставит приложение.
Правила: только числа из брифа; рычаг не менять; без имён, эмодзи и markdown; без прошедшего времени с родом;
без ярлыков, стыда и вины — давишь на импульс, а не на человека; без диагнозов и сравнений с другими людьми.
Рычаги: lossAversion — … ; patternExposure — … ; futurePacing — … ; identityStake — … ;
momentumChallenge — … ; compassion — … ; aveReset — … (по 1–2 примера на каждый).
Ответь строго json: {"text": "…", "lever": "<рычаг из брифа>"}
```

**Тесты** (Vitest, внедрённый `fetcher`, без сети):
- успешный ответ;
- пустой `content` → повтор → 204;
- ответ не JSON;
- выдуманное число → 204;
- 402 → предохранитель;
- 429;
- таймаут;
- нет согласия → 403;
- превышен лимит → 429;
- попадание в кэш без вызова `fetcher`;
- кризис → `fetcher` не вызывается;
- `scrub`;
- учёт токенов и стоимости;
- шпион на `console` показывает, что в логах нет тел запросов.

**Действие владельца (один раз).**
1. Создать ключ на platform.deepseek.com и пополнить баланс. Аккаунты и платежи агент не делает.
2. Записать ключ на сервер. Параметры подключения те же, что в `deploy/deploy.ps1`:

```powershell
ssh -i $env:USERPROFILE\.ssh\stop_protocol_deploy -p 22200 root@91.239.206.123
```
```bash
install -m 600 /dev/null /srv/stride/telegram/coach.env
nano /srv/stride/telegram/coach.env        # вставить строки из блока выше, сохранить
systemctl restart stride-telegram && systemctl is-active stride-telegram
```

Ключ не присылать в чат и не коммитить. Демон с кодом этого этапа выкладывается командой `node deploy/telegram.mjs` по просьбе владельца.

**Готово, когда:**
- серверные тесты зелёные;
- проходят `bun run test`, аудит (0 ошибок) и сборка;
- после деплоя `GET /api/telegram/coach/settings` с токеном отвечает 200, а без токена возвращает ошибку авторизации, как остальные маршруты;
- проходит `verify_live.py`, ccpptt отвечает 200.

**Коммит:** `#100 серверный мост DeepSeek для Наставника`.

### Этап 3 · #101 · Гибридный Наставник в приложении

**Новые файлы:** `src/db/coach.ts`, `src/state/coachAi.ts` и `coachAi.test.ts`, `src/screens/today/CoachNudge.tsx`, `src/screens/profile/CoachSettings.tsx`, `src/screens/profile/CoachConsentSheet.tsx`.
**Изменить:** `src/state/coach.ts`, `src/screens/today/index.tsx`, `src/screens/today/CoachLine.tsx`, `src/screens/profile/ProfileSettingsSheet.tsx`, `src/state/local.ts`, `src/content/ru.ts`.

**Шаги:**
1. **`db/coach.ts`.** `coachRequest<T>(path, init, token)` по образцу `db/telegram.ts`:
   - таймаут 12 с (20 с для thought), `cache: 'no-store'`;
   - ошибки превращаются в `CoachError(code)`;
   - токен берётся из `useSyncStore` (сессия), а не прямым чтением `localStorage`, как сделано в `reminders.ts`.
2. **`state/coachAi.ts`** (Zustand, паттерн `create<State>()((set, get) => …)`):
   - состояние: `settings`, `line: {key, text, lever} | null`, `pending: string | null`;
   - действия: `loadSettings()`, `saveSettings(next)`, `ensureLine(brief)`;
   - `ensureLine` ничего не делает, если нет сети или сессии, ИИ выключен, сейчас ночь (00–05) или этот ключ уже получен либо запрашивается;
   - ошибки и 204 обрабатываются молча, без тостов.
3. **Слоты и кэш.** Утро 05–12, день 12–18, вечер 18–24. Ключ — `${date}:${slot}:${briefKey(brief)}`. Кэш на устройстве — `stride:coach-line` через `state/local.ts`. Он сбрасывается при смене дня, а `clearDeviceData()` уже чистит все ключи `stride:*`.
4. **`useCoach()`.**
   - Сначала считаются локальный план и текст.
   - `useEffect` вызывает `ensureLine`, когда меняется ключ и когда приложение возвращается из фона.
   - Если есть ИИ-ответ для текущего ключа, показывается он с подстановкой имени вместо `{name}`, `source: 'ai'`. При пустом имени обращение убирается аккуратно, без двойных пробелов и запятых.
5. **`CoachNudge.tsx`.** Если `plan.urgent`, вверху «Сегодня» над задачами появляется одна карточка: значок и цвет по тону, текст и ОДНА кнопка действия:
   - `openSos` → `/sos`;
   - `miniHabit` → отметка мини-версии через `useHabitStore`;
   - `levelUp` → существующее предложение уровня;
   - `openThought` и `openLapseReview` → нужная шторка «Восстановления».

   Крестик «×» скрывает карточку до конца слота. Если реплика не срочная, она остаётся в свёрнутом блоке «Советы и предложения», как сейчас.
6. **Метка «ИИ».** Мелким текстом рядом с «Наставник», когда `source === 'ai'`, чтобы честно маркировать ИИ-текст.
7. **Секция «Наставник» в `ProfileSettingsSheet`:**
   - тумблер «Умный Наставник (ИИ)». При включении открывается `CoachConsentSheet`: что уходит, куда, где провайдер хранит данные, как выключить. Кнопки «Включить» и «Не сейчас»;
   - `Segmented` «Тон: Мягкий · Прямой · Жёсткий» с одной строкой пояснения;
   - без аккаунта — подсказка «Нужен вход в аккаунт» и переход к синхронизации;
   - выключение отправляет `DELETE coach/settings` и чистит локальный кэш.
8. **Дизайн по правилам проекта:** только токены `tokens.css` и пресеты `motion.ts`, иконки Lucide, зона касания от 44 px, ширина 375 px, светлая и тёмная тема, `prefers-reduced-motion`.

**Готово, когда:**
- без аккаунта, без сети или с выключенным ИИ поведение совпадает с V1;
- с ИИ локальный текст появляется сразу, потом плавно подменяется;
- в панели сети не больше одного запроса на слот;
- срочная плашка появляется только в срочных случаях;
- зелёные тесты хранилища на моках `db/coach.ts`: ключ слота, повторный вызов, ночь, офлайн, подстановка имени;
- аудит показывает 0 ошибок, кириллицы вне `ru.ts` нет;
- проверка в панели браузера пройдена по скиллу `ios-pwa-verification`.

**Коммит:** `#101 гибридный Наставник: ИИ-реплика, настройки, срочная плашка`.

### Этап 4 · #102 · Экспресс-КПТ «Вскрыть мысль»

**Новые файлы:** `src/screens/plan/ThoughtInsight.tsx`, `src/screens/plan/CrisisCard.tsx`, `src/screens/plan/ThoughtConsentSheet.tsx`.
**Изменить:** `src/screens/plan/ThoughtRecordSheet.tsx`, `src/state/recovery.ts`, `src/state/coachAi.ts`, `src/db/types.ts`, `src/db/backup.ts`, `src/screens/plan/RecoverySettingsSheet.tsx`, `src/content/ru.ts`.

**Шаги:**
1. **Типы.** Поля без индекса, версия схемы не меняется:
   - `ThoughtRecord`: `distortions?: DistortionId[]`, `payoff?: string`, `aiAssisted?: boolean`;
   - `RecoveryPlan`: `supportContact?: { name: string; phone: string } | null`.
2. **`ThoughtRecordSheet.tsx`** — мастер из трёх шагов (`RecoveryStepNav`). На шаге 1 под полем «Автоматическая мысль» (около строки 80) — вторичная кнопка «Вскрыть мысль» (Lucide `ScanSearch`). Она активна, когда мысль не короче 10 символов. Результат разбора показывается на шаге 1, а контр-мысль и действие предзаполняют поля шага 3. Без ИИ (нет аккаунта или ИИ выключен) кнопка открывает чипы искажений для ручного выбора, так что офлайн-КПТ работает у всех.
3. **Согласие.** Первое нажатие открывает `ThoughtConsentSheet` (уровень 2), один раз на устройство.
4. **Кризис.** Перед отправкой на устройстве вызывается `detectCrisis`. При срабатывании показывается `CrisisCard`, запрос в сеть не уходит.
5. **Запрос.** `coachAi.analyzeThought(input)` отправляет `POST coach/thought`. Пока ждём ответ, внутри шторки показывается скелетон, а кнопка «Отмена» прерывает запрос.
6. **`ThoughtInsight.tsx`:**
   - чипы искажений, которые можно снять;
   - строка «Что выигрывает отмазка»;
   - контр-мысль с кнопкой «Взять во взвешенную мысль»;
   - микро-действие в духе подсказки шага 3 мастера (шаг, который снижает доступ к игре или переключает внимание) с кнопкой «Добавить в задачи на сегодня» (`useTaskStore`, `durationMin = minutes`).

   Поля `balancedThought` и `action` заполняются, только если пусты: текст пользователя никогда не перезаписывается.
7. **Сохранение.** `distortions`, `payoff` и `aiAssisted: true` сохраняются в запись через `saveThought`.
8. **`backup.ts`.** В валидаторе `privateData` новые поля необязательные, в `distortions` допускаются только известные id — по образцу уже существующей проверки `practiceHistory` (лимит длины, известные значения). Старые копии импортируются как раньше.
9. **`RecoverySettingsSheet.tsx`.** Поле «Кому позвонить, когда очень тяжело» (имя и телефон) для `CrisisCard`.
10. **Тексты приватности** — по §4.

**Готово, когда:**
- кризисная фраза показывает карточку, сетевого запроса нет;
- офлайн работают ручные чипы;
- согласие спрашивается один раз;
- заполнение полей не перезаписывает текст пользователя;
- экспорт и импорт проходят и с новыми полями, и без них;
- зелёные тесты: валидатор копии, `detectCrisis`, действие хранилища с моком сети;
- проверка в панели браузера на 375 px пройдена в обеих темах.

**Коммит:** `#102 экспресс-КПТ «Вскрыть мысль» и кризисная карточка`.

### Этап 5 · #103 · Живые тексты пушей

**Новые файлы:** `server/coach/push.js` и тест к нему.
**Изменить:** `server/telegram/schedule.js` (добавить к напоминанию `kind` и `refId`, шаблоны текстов не трогать), `server/telegram/service.js` (`runNotifications`), `src/state/coachAi.ts`, `src/screens/profile/CoachSettings.tsx`, `src/content/ru.ts`.

**Шаги:**
1. **Где вызывать модель.** В `runNotifications`, только после успешного `store.claim(...)` и только для пользователей с `coach_settings.enabled && push`: `personalizePush(reminder, ctx)` с таймаутом 3,5 с. Если вернулся `null` или ошибка, уходит текущий шаблон. До `claim` модель не вызывать.
2. **Контекст** собирается из записей PocketBase, уже прочитанных за этот тик:
   - `analyzeCoach`, где `today` — локальная дата пользователя (`localClock` по его часовому поясу);
   - серии — через `computeStreak` и `computeWeeklyStreak` из `src/engine/streak.ts`;
   - режим — `coach_settings.pacing`, если ему меньше 36 ч, иначе `steady`;
   - тон — минимум из тона пользователя и потолка режима.
3. **Ответ модели** `{title, body}`: `title` до 40 символов, `body` до 110. Проверяется валидатором и `pushBanned`, чтобы на экран блокировки не попало ничего о восстановлении. В сводке дня ИИ пишет только строку-подводку, числа берутся из шаблона.
4. **Лимит.** Не больше 8 ИИ-пушей в день на пользователя, дальше идут шаблоны.
5. **Клиент.** Если включено «Живые тексты уведомлений», при смене режима отправляется `PUT coach/state {pacing}` с задержкой 10 с. При выключении — `{pacing: null}`.
6. **Telegram** получает тот же персональный текст в поле `text`.

**Готово, когда:**
- тест: `selectReminders` пять тиков подряд возвращает одно и то же напоминание, а модель вызвана один раз;
- таймаут → шаблон;
- стоп-слово → шаблон;
- в режиме overload — только бережные тексты;
- демон выложен по просьбе владельца;
- на iPhone (вместе с #46) приходит пуш с живым текстом и без чувствительного на экране блокировки.

**Коммит:** `#103 живые тексты пушей Наставника`.

### Этап 6 · #104 · Инсайты недели на «Прогрессе»

**Новые файлы:** `src/engine/coach/weekly.ts` и тест к нему.
**Изменить:** `src/state/coachAi.ts`, `src/screens/progress/index.tsx`, `server/coach/routes.js`, `server/coach/prompts.js`, `src/content/ru.ts`.

**Шаги:**
1. **`buildWeeklyBrief(...)`** собирает:
   - доли выполнения по привычкам;
   - лучший и худший день недели;
   - рекорды серий;
   - если включено восстановление: счётчики тяги по дням недели и частям суток, число срывов;
   - топ-3 id искажений из `thoughtRecords.distortions`.

   Текст записей не используется.
2. **Сервер.** `POST coach/insights`, модель `deepseek-v4-pro`. Ответ — ровно 3 карточки:
   - `trap` — обнаруженная ловушка;
   - `lever` — главный рычаг роста;
   - `record` — личный рекорд дисциплины (число из брифа).

   Кэш на ISO-неделю.
3. **Клиент.** Инсайты прошедшей недели запрашиваются при первом открытии «Прогресса», начиная с воскресенья 18:00 (выходные у DeepSeek — внепиковые часы). На устройстве они хранятся до следующей недели.
4. **UI.** Три компактные карточки в начале блока «Наблюдения». Без ИИ всё остаётся как сейчас (`coach.cards`).

**Готово, когда:**
- числа совпадают с фактами;
- без ИИ экран не меняется;
- проверка в панели браузера пройдена.

**Коммит:** `#104 инсайты недели на «Прогрессе»`.

### Этап 7 · #105 · Качество: золотой набор, оценка, тюнинг

**Новые файлы:** `scripts/dev_tools/coach_fixtures/*.json`, `scripts/dev_tools/coach_eval.ts`.
**Изменить:** `server/coach/prompts.js` (`PROMPT_VERSION`), `docs/coach.md` (раздел V2), `TASKS.md`, `NOTES.md`.

**Шаги:**
1. **Золотой набор:**
   - не меньше 30 брифов: 4 режима × 3 тона × утро и вечер;
   - краевые случаи: нет данных, всё сделано, срыв вчера, тяга 9/10, длинные и английские названия, эмодзи в названии, ноль привычек;
   - 10 мыслей: обычные, с игровыми искажениями, с кризисной фразой, с телефоном и email.
2. **`coach_eval.ts`** запускается вручную, ключ берётся из переменной окружения `$env:COACH_EVAL_KEY` и не попадает ни в git, ни в CI. Скрипт выводит таблицу: прошёл ли валидатор, длина, рычаг, задержка, токены, стоимость.
3. **Пороги:**
   - валидатор с первой попытки — не меньше 95%;
   - после отката корректны 100% показов;
   - ноль стоп-слов и ноль выдуманных чисел;
   - p95 задержки реплики — не больше 4 с;
   - средняя стоимость вызова — не больше $0,0005.
4. **Ручная оценка.** Владелец читает по 20 случайных ответов на каждый режим и помечает «попал», «мимо» или «перебор». По итогам правится промпт, `PROMPT_VERSION++`.
5. **Эксперимент для разбора мысли:** размышление выключено против включено с `reasoning_effort: "low"` — сравнить качество и задержку.
6. **iPhone:** чек-лист `docs/audit/iphone-checklist.md`, плюс проверка на устройстве плашки, разбора мысли и пушей.

**Коммит:** `#105 оценка качества Наставника V2 и тюнинг промптов`.

---

## 9. Решения владельца перед стартом

Пока ответа нет, действует вариант по умолчанию, как пометка **[решение]** в PLAN.md.

| № | Вопрос | По умолчанию |
|---|---|---|
| 1 | Провайдер | DeepSeek (`deepseek-flash` + `deepseek-v4-pro`), слой не привязан к провайдеру |
| 2 | Можно ли по нажатию отправлять текст одной записи дневника (уровень 2)? По `.agents/memory/private-recovery-backups.md` и PLAN.md §8б нужно явное «да» владельца; при «да» дописать исключение в §8б | **Нужен ответ.** Без него этап 4 работает только с ручными чипами |
| 3 | Тон по умолчанию | «Прямой». «Жёсткий» включается только вручную. В перегрузе и после срыва тон всегда мягкий |
| 4 | Плашка вверху «Сегодня» | Только для срочных реплик |
| 5 | ИИ без аккаунта | Нет: без входа ключ не защитить, поэтому без аккаунта работает локальный V1 |
| 6 | Бюджет | $3 в месяц и 500 вызовов в день на всех |
| 7 | Кризисные контакты | 112 и личный контакт. Телефоны доверия владелец добавляет сам после проверки |
| 8 | Имя в текстах | Подставляется на устройстве, в DeepSeek не уходит |
| 9 | Модерация DeepSeek (`safety_check`) | Выключена, отказы обрабатываются |

**Делает только владелец:**
- аккаунт DeepSeek, пополнение баланса и создание ключа;
- запись `coach.env` на сервер (этап 2);
- переменная `VITE_VAPID_PUBLIC_KEY` в GitHub (этап 0);
- проверка на iPhone;
- просьба о деплое.

---

## 10. Риски и откат

| Риск | Защита |
|---|---|
| Модель выдумала число или факт | Числа сверяются с брифом, при провале показывается локальный текст |
| Ответ на китайском или английском, с markdown | Валидатор проверяет долю кириллицы, запрещает CJK и разметку |
| Давление ранит в плохой день | Режимы overload и afterLapse принудительно бережные, тон выбирает пользователь |
| В дневнике кризисное сообщение | Детектор на устройстве и сервере, карточка с 112 и личным контактом, модель не вызывается |
| Чувствительное попадает на экран блокировки | `pushBanned` для пушей |
| Нет баланса или сбой DeepSeek | Предохранитель, 503 и локальный текст; пользователь ничего не замечает |
| Перерасход | Лимиты на пользователя и общие, месячный бюджет |
| Ключ теряется при релизе демона | Отдельный `coach.env` (этап 0) |
| Медленный ответ рвётся | `server.timeout(req, 45)` и таймауты модели |
| Лавина вызовов из планировщика | ИИ вызывается только после `claim` |
| Push в `main` выкатывает сайт через CI | Коммиты этапов не пушить без просьбы владельца; в CI до деплоя запускаются аудит и тесты |
| Соседний «Стоп-Протокол» | nginx не меняем (маршруты под `/api/telegram/`); после деплоя проверяем, что `https://ccpptt.duckdns.org/` отвечает 200 |

**Откат за минуту.**
- На сервере: выставить `COACH_ENABLED=0` в `coach.env` и выполнить `systemctl restart stride-telegram`. Клиент молча вернётся к поведению V1.
- У пользователя: тумблер в настройках. `DELETE coach/settings` стирает согласие, кэш и учёт.

---

## 11. Когда этап считается готовым
1. Выполнен критерий этапа.
2. Проходят проверки:
   - `bun scripts/dev_tools/audit_stride.ts` — 0 ошибок;
   - `bun run test`;
   - `bun run build`;
   - `bun scripts/dev_tools/eval_gate.ts --no-live`.
3. Этапы с интерфейсом (3, 4, 6) проверены в панели браузера: 375 px, светлая и тёмная тема, `prefers-reduced-motion`, в консоли 0 ошибок.
4. Есть коммит `#N …`, у задачи статус `[?]` в TASKS.md и запись сверху NOTES.md (протокол `task-delivery-protocol`).
5. Деплой делается только по просьбе владельца: статика — `deploy\deploy.ps1`, демон — `node deploy/telegram.mjs`. После деплоя проверить `python scripts/verify_live.py`, `/api/telegram/health` и что `https://ccpptt.duckdns.org/` отвечает 200.

---

## 12. Источники (проверены 2026-11-21)
- DeepSeek API:
  - [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing)
  - [Thinking Mode](https://api-docs.deepseek.com/guides/thinking_mode)
  - [JSON Output](https://api-docs.deepseek.com/guides/json_mode)
  - [Context Caching](https://api-docs.deepseek.com/guides/kv_cache)
  - [Error Codes](https://api-docs.deepseek.com/quick_start/error_codes)
  - [Rate Limit & Isolation](https://api-docs.deepseek.com/quick_start/rate_limit)
  - [Model Content Safety](https://api-docs.deepseek.com/guides/safety)
  - [Change Log](https://api-docs.deepseek.com/updates)
  - [Privacy Policy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html)
- Bun:
  - [HTTP server: idleTimeout](https://bun.com/docs/runtime/http/server)
  - [Server.timeout](https://bun.com/reference/globals/bun/Server/timeout)
- Проект:
  - [coach.md](coach.md)
  - [audit/2026-11-19-ai-coach.md](audit/2026-11-19-ai-coach.md)
  - [synergy-gambling-therapy.md](synergy-gambling-therapy.md)
  - [PLAN.md](../PLAN.md)
  - [AGENTS.md](../AGENTS.md)
