# NOTES.md — краткая передача контекста Stride

Читайте только эту сводку и верхнюю запись раздела «Журнал». Полный исходный
журнал сохранён в `docs/archive/agent-context/NOTES-2026-11-23.md`;
целостность архива проверяется через `SHA256SUMS` в той же папке.

## Вопросы владельцу

Старые вопросы сохранены в архивном журнале. Не считать их действующими без
проверки актуальности для конкретной задачи.

## Журнал

### 2026-12-15 · Claude — Этап 3 аудита OpenEyes (визуальная цельность «Орбита × OpenEyes», доступность и краевые случаи привычек)
- **Визуальная иерархия и разгрузка шапки (P2-1, P2-2)**:
  - `src/design/components/EntityTile.tsx`, `src/design/components/ListRow.tsx`, `src/screens/profile/ProfileSettingsSheet.tsx`: двухстрочные заголовки (`line-clamp-2 leading-snug`) на лицевой и обратной стороне плиток и в заголовках/строках настроек профиля.
  - `src/design/components/TabBar.tsx`, `src/App.tsx`, `src/screens/today/index.tsx`, `src/screens/plan/index.tsx`, `src/screens/journal/index.tsx`, `src/screens/recovery/RecoveryScreen.tsx`, `src/screens/recovery/RecoverySetupView.tsx`: единая точка входа в Наставника на основных вкладках через центральную сферу таб-бара с индикатором новых предложений (`hasCoachInbox`); дублирующая кнопка `ChatButton` убрана из шапок основных вкладок и оставлена на внутренних экранах без таб-бара.
- **Бренд «Орбита × OpenEyes» и тёмная тема (P2-3, P3-2)**:
  - Создан векторный знак `src/design/components/OpenEyesMark.tsx` и встроен в `AuthGate.tsx` и `AppLockGate.tsx` внутри `OrbitDial`.
  - В `src/screens/splash/index.tsx` и `src/screens/splash/splash.css` добавлено финальное фиолетово-бирюзовое кольцо «Орбиты» вокруг радужки, кнопка «Пропустить» и пропуск с клавиатуры (`Enter`/`Space`/`Escape`).
  - В `src/design/tokens.css` и `src/index.css` добавлен семантический токен `--stride-color-ring-habits` / `--color-ring-habits` (применён в `TodayHero.tsx`, `AuthGate.tsx`, `AppLockGate.tsx`) и тонкий верхний блик карточек в тёмной теме (`--stride-shadow-edge: inset 0 1px 0 rgba(255, 255, 255, 0.07)`).
  - В `scripts/prepare_ios_assets.mjs` добавлена генерация набора иконок iOS 18 (Light / Dark / Tinted 1024×1024).
  - В `TabBar.tsx` отключены пружинное масштабирование и сдвиг иконок при `prefers-reduced-motion`.
- **Масштаб текста и доступность (P2-5, P2-6)**:
  - `src/state/device.ts`, `src/design/tokens.css`, `index.html`, `src/index.css`, `src/App.tsx`, `src/screens/profile/ProfileSettingsSheet.tsx`: добавлен переключатель «Размер текста» (`100% / 115% / 130% / 150%`) в «Профиль → Оформление» с восстановлением до первой отрисовки; сняты `user-scalable=no, maximum-scale=1.0` и `-webkit-text-size-adjust: 100%`.
  - В `src/design/components/SignaturePad.tsx` добавлена доступная кнопка «Подписать одним касанием» для VoiceOver и клавиатуры.
- **Уровни привычек, паузы архива и отметка за вчера поверх заморозки (P1-8)**:
  - `src/engine/levels.ts`, `src/engine/streak.ts`, `src/engine/history.ts`, `src/db/types.ts`, `src/state/habits.ts`, `src/state/today.ts`, `src/screens/today/index.tsx`: окно расчёта `computeRuns` ограничено `minDate = max(createdAt, restoredAt, scheduleChangedAt)`, чтобы новая привычка с `level > 0` не получала предложение упростить в первый день; при архивации/возврате сохраняются `pausedPeriods`, при смене дней недели — `scheduleChangedAt`, не сжигая заморозку и серию; при вчерашней автозаморозке (`freeze`) в меню привычки показывается «Отметить за вчера (вернёт заморозку)».
- **Проверки**:
  - Добавлены регрессионные тесты `src/state/stage3Audit.test.tsx` и `src/screens/stage3Screens.test.tsx`.
  - Пройдены `bun scripts/dev_tools/eval_gate.ts --no-live` (710 тестов, сборка, `audit_stride.ts` — 0 ошибок, PWA-проверка) и `bun scripts/dev_tools/gen_agent_map.ts --check`.
  - Не проверено в этом проходе: визуальная панель `mcp__Claude_Browser__*` (временный rate-limit классификатора) и сборка `.ipa` на реальном iPhone.
- **Выкладка на GitHub и VPS (`2026-12-15`)**:
  - Коммиты `b19d949` (Этапы 1–2) и `f9fe0e7` (Этап 3) отправлены на GitHub в ветку `claude/gracious-newton-0lu9nb` (`verbaden0-oss/hannits`).
  - Выложено на `https://hannits.duckdns.org` через `deploy\deploy.ps1` (сборка с `VITE_VAPID_PUBLIC_KEY`, `index-DAB9_D6L.js`, `index-C8z6Rj4w.css`, `VAPID_OK`). Архив выкладки: `/srv/stride/backups/stride-dist-20261215_131955.tar.gz`, предыдущая версия сохранена в `/srv/stride/dist.old` и `/srv/stride/backups/stride-dist-20261214_203708.tar.gz`.
  - Проверено после выкладки: `python scripts/verify_live.py` — все маршруты, PWA-файлы, 15 ассетов и заголовки PASS; `nginx`, `stride-pocketbase`, `stride-telegram`, `stride-bridge` — `active`; `eval_gate.ts --only=live` — по Stride чисто (осталось прежнее несвязанное замечание по `ccpptt.duckdns.org: 502`). Замечание при прогоне `deploy.ps1`: `setup-pocketbase.sh` не перезапустился из-за CRLF в файле, сервисы и nginx не пострадали.

### 2026-12-15 · Claude — Этапы 1–2 аудита OpenEyes (защита данных, UX и нативные доработки iOS `.ipa`)
- **Этап 1 (P0/P1: защита данных, навыки, рефлексия, привычки-счётчики, черновики)**:
  - **Резервные копии** (`src/db/backup.ts`, `src/state/backup.ts`, `src/design/components/ConfirmSheet.tsx`, `src/screens/profile/ProfileSettingsSheet.tsx`, `src/content/ru/profile.ts`): для копий схемы `>= 4` таблицы `tasks` и `goals` обязательны; для старых копий `< 4` при `replace` локальные задачи и цели сохраняются; файл копии проверяется через `inspectBackupFile` до подтверждения, в `ConfirmSheet` выводится сводка содержимого и русские названия таблиц в ошибках.
  - **Этапы навыков** (`src/db/types.ts`, `src/state/skills.ts`, `src/state/skillViews.ts`, `src/state/today.ts`, `src/screens/skills/SkillScreen.tsx`): сессии помечаются `stageIndex`, `advanceStage` фиксирует `stagePriorSessionIds` и сбрасывает `slowDown`, дневная цель кольца практики не скачет посреди дня после перехода этапа, карточка замедления не конфликтует с готовым переходом.
  - **Рефлексия и привычки-счётчики** (`src/engine/nowStep.ts`, `src/state/nowStep.ts`, `src/screens/today/TodayHero.tsx`, `src/screens/today/index.tsx`, `src/screens/today/HabitTile.tsx`, `src/screens/journal/index.tsx`, `src/state/habits.ts`, `src/state/nativeReminders.ts`, `src/content/ru/today.ts`): шаг «Рефлексия · Записать день» открывает `JournalComposer` с шаблоном дня, `/journal` поддерживает `?new=1|day|evening|thought|thanks|trigger`; счётчики в статусе `progress` остаются активным шагом `+1`, получают действие `+1 шаг` (`STRIDE_HABIT_COUNTER` → `bumpCount`) в пушах iOS и корректно отображают `mini` со счётчиком.
  - **Черновики** (`src/state/drafts.ts`, `src/state/reload.ts`, `src/screens/journal/JournalComposer.tsx`, `src/screens/plan/TaskSheet.tsx`, `src/screens/today/CoachChatSheet.tsx`, `src/content/ru/journal.ts`, `src/content/ru/plan.ts`): несохранённые черновики «Дневника», новых задач и Наставника хранятся в `stride:draft:*`, не теряются при ошибке сохранения и очищаются после успешного сохранения или `clearDeviceData()`.
- **Этап 2 (дизайн/UX и нативные улучшения iOS `.ipa`)**:
  - **Экранная клавиатура iOS и формы** (`src/design/visualViewport.ts`, `src/design/components/Sheet.tsx`, `src/design/mentor.css`, `src/screens/chat/index.tsx`, `src/screens/shell/AuthGate.tsx`, `src/screens/shell/AccountForm.tsx`): синхронизация `--stride-vvh`, `--stride-kb-offset`, `--stride-safe-bottom-kb` с `visualViewport` без двойного вычитания; формы чата, шторок и входа поднимаются над клавиатурой; в `AccountForm` добавлен доступный переключатель видимости пароля `44×44` с отключённой автокоррекцией.
  - **Защита Face ID, экстренный SOS и App Switcher** (`src/state/appLock.ts`, `src/state/device.ts`, `src/screens/shell/AppLockGate.tsx`, `src/screens/sos/index.tsx`, `src/screens/profile/PrivacyBlurRow.tsx`, `src/screens/profile/BiometricLockRow.tsx`, `src/screens/profile/index.tsx`, `src/screens/profile/ProfileSettingsSheet.tsx`): модальный `<dialog>` для блокировки, доступ к «Экстренной паузе SOS» с экрана блокировки без разблокировки и без лишней заставки при холодном старте по ярлыку `/sos`; независимый переключатель размытия в App Switcher (`stride:privacy-blur`, включён по умолчанию в `.ipa`); кнопка перехода в настройки iPhone (`openAppSettings`) при отказе биометрии или уведомлений.
  - **Нативный iOS `.ipa`, ярлыки и уведомления** (`scripts/prepare_ios_assets.mjs`, `src/state/nativeIos.ts`, `src/state/nativeReminders.ts`, `src/App.tsx`, `src/design/tokens.css`, `src/screens/splash/splash.css`, `codemagic.yaml`, `.github/workflows/ios-ipa.yml`, `PLAN.md`): бесшовный индиго-фон сплеша (`#11101F`), плотное размытие `.systemThickMaterial` с фоном темы, валидация и буферизация маршрута ярлыков (`peekPendingNativeRoute` / `consumePendingNativeRoute`), обновлённые ярлыки (`SOS · Пауза и дыхание`, `/journal?new=1`), честный бейдж `0` без подмены на `1`, учёт `scheduledDate` и `recurrence` для повторяющихся и отложенных уведомлений после полуночи, имя артефакта `OpenEyes-ios-unsigned.ipa`.
- **Проверки**: добавлены регрессионные тесты `src/state/stage1Audit.test.tsx`, `src/state/drafts.test.tsx`, `src/screens/stage1Screens.test.tsx`, `src/state/stage2Audit.test.tsx`, `src/screens/stage2Screens.test.tsx`. Пройден `bun scripts/dev_tools/eval_gate.ts --no-live` (700 тестов, сборка, `audit_stride.ts`, проверка PWA), `gen_agent_map.ts --write` / `--check`, `node --check scripts/prepare_ios_assets.mjs`, а также проверка в `mcp__Claude_Browser__*` (`375×812`, высота `512px` под клавиатурой, светлая и тёмная темы, крупный текст `150%`). Временный стенд `.cache/ui-audit/` удалён, `.claude/launch.json` восстановлен.

### 2026-12-14 · Antigravity — Ребрендинг в OpenEyes, анимированная заставка глаза, нативные iOS-фишки и сборка `.ipa` в Bitrise
- **Ребрендинг в OpenEyes и иконка глаза** (`public/icons/*`, `index.html`, `vite.config.ts`, `capacitor.config.json`, `src/content/ru/*`, `scripts/verify_live.py`, `scripts/dev_tools/ui_layout_regression.mjs`): пользовательское название изменено на **OpenEyes** (внутренние ключи БД, синхронизация и `org.hannits.stride` сохранены без ломки данных), иконки приложения (`180`, `192`, `512`, `maskable-512`, `icon.svg`) и iOS AppIcon/LaunchScreen собраны из загруженного изображения глаза.
- **Анимированная заставка запуска** (`src/screens/splash/index.tsx`, `splash.css`, `public/icons/splash-eye-frame.png`, `splash-eye-iris.png`, `src/design/tokens.css`): при запуске глаз смотрит влево, вправо, вверх-влево и фиксируется в центр с плавным появлением названия OpenEyes; при `prefers-reduced-motion: reduce` показывается статичный взгляд в центр.
- **Нативные фишки iOS** (`src/state/nativeIos.ts`, `src/state/badge.ts`, `src/state/nativeReminders.ts`, `src/state/nativeBackgroundTask.ts`, `src/state/appLock.ts`, `src/App.tsx`, `scripts/prepare_ios_assets.mjs`, `src/state/nativeIos.test.ts`):
  - Нативный счётчик на иконке приложения (`UNUserNotificationCenter.setBadgeCount` / `applicationIconBadgeNumber`), синхронизированный с числом открытых привычек дня как в вебе и в локальных уведомлениях.
  - Интерактивные уведомления iOS с кнопками «Выполнить» и «Через 30 мин» прямо на экране блокировки, плюс переход в нужный раздел по нажатию (`/today`, `/plan?task=...`, `/chat`).
  - Быстрые действия по долгому нажатию на иконку OpenEyes (`UIApplicationShortcutItems`: SOS, Наставник, Новая запись, План на сегодня).
  - Размытие экрана в списке недавних приложений при включённой защите Face ID (`UIVisualEffectView`) и синхронизация системной темы клавиатуры и статус-бара (`overrideUserInterfaceStyle`).
- **Bitrise CI** (`bitrise.yml` в приложении `hannits` / `a4bc0852-7e6f-4b0e-9b57-36d141e72a56`): добавлен шаг `deploy-to-bitrise-io@2`, собирается `OpenEyes-ios-unsigned.ipa` на macOS.

### 2026-12-14 · Antigravity — Реализованы 10 пунктов аудита «Орбиты», обновлён Наставник и выложено на VPS
- Коммит `0fc48f5` отправлен в ветку `claude/gracious-newton-0lu9nb`.
- Реализованы все 10 пунктов плана `docs/audit/2026-12-14-stride-design-plan.txt`:
  - **01 SOS** (`src/screens/sos/index.tsx`, `SosResult.tsx`, `WaitTimer.tsx`, `useUrgeSave.ts`, `src/state/urges.ts`, `src/content/ru/recovery.ts`): нейтральный финал «Пауза завершена» для таймера и «Завершить раньше», явные кнопки «Сохранить запись», «Повторить» и «Закрыть без записи» (с указанием «Откроется „Опора“»), защита от дублей и сохранение введённого текста при сбое записи.
  - **02 и 06 «Сегодня»** (`TodayHero.tsx`, `PlanCard.tsx`, `todayTaskLink.ts`, `src/screens/plan/index.tsx`, `taskLink.ts`, `taskCompletion.ts`, `LargeTitle.tsx`, `WeekStrip.tsx`): открытие конкретной задачи по ID с возвратом фокуса/прокрутки и отменой, дедупликация совпадающей задачи, перенос главного действия выше колец и компактный заголовок.
  - **03 и 07 «Дневник»** (`MoodPicker.tsx`, `JournalQuickEntry.tsx`, `src/screens/journal/index.tsx`, `src/content/ru/journal.ts`): адаптивная шкала настроения с полными подписями при 150% и различимостью выбранного ответа без цвета; основная кнопка «Записать мысль» и раскрываемые «Другие шаблоны», история выше сводки.
  - **04 Контраст** (`src/design/tokens.css`, `EntityTile.tsx`, `FlipTile.tsx`, `HabitIcon.tsx`, `tokens.test.ts`): зелёный текст `#14652f` в светлой теме, тёмная галочка `#15132b` на ярких цветах привычек и колец, убрано `opacity-60` на карточках в паузе.
  - **05 «План» и нижняя навигация** (`Segmented.tsx`, `Segmented.css`, `TabBar.tsx`, `TabBar.css`): 4 раздела плана складываются в 2×2 при крупном шрифте, в `TabBar` полное имя «Чат с Наставником» сохранено в `aria-label`, а подпись переходит на «Чат» только при нехватке ширины (и в 2 ряда при 200%).
  - **08 «Навыки»** (`SkillScreen.tsx`, `SkillGuide.tsx`, `src/content/ru/path.ts`): строка прогресса и длительности перенесена прямо к «Начать сессию», инструкция свёрнута под «Как проходит тренировка» с точными названиями кнопок.
  - **09 «Прогресс»** (`HeatMap.tsx`, `src/screens/progress/index.tsx`, `src/content/ru/profile.ts`): добавлены кнопки «Предыдущий день» и «Следующий день», блокировка будущих дат и явное сообщение при выходе выбранной даты за пределы 12 недель.
  - **10 «Опора»** (`RecoveryHero.tsx`, `RecoveryScreen.tsx`, `MoodTracker.tsx`, `RecoverySetupView.tsx`): SOS и звонок близкому в первой группе, сразу следом компактная отметка «Как ты сегодня? · Отметить» со свёрнутой историей.
- **Обновлён экран ИИ-Наставника** (`CoachWelcome.tsx`, `CoachTimeline.tsx`, `CoachComposer.tsx`, `CoachChatSheet.tsx`, `CoachMessageThread.tsx`, `CoachMemoryPanel.tsx`, `src/screens/chat/index.tsx`, `src/design/mentor.css`, `src/design/components/Sheet.tsx`, `src/screens/profile/index.tsx`, `src/content/ru/coach-ai.ts`):
  - Общий современный интерфейс для вкладки `/chat` и полноэкранной шторки: светящаяся сфера с орбитами в палитре «Орбиты» (оживает при подготовке/потоке ответа, спокойна при чтении, учитывает `prefers-reduced-motion`).
  - Три стартовые подсказки («Спланировать день», «Разобрать мысль», «Получить поддержку»), которые заполняют редактируемый черновик без автоотправки и отключаются, если пользователь уже ввёл свой текст.
  - Закреплённое капсульное поле ввода с авто-ростом и защитой IME, «умная» прокрутка `CoachTimeline` с кнопкой «К последнему сообщению» (не отнимает прокрутку при чтении вверх).
  - При выключенном ИИ или без аккаунта показан понятный стартовый экран и прямой переход в `/profile?settings=coach` или `/profile?settings=account` (с очисткой query-параметра).
- Проверено до выкладки: `bun run test` (105 файлов, 674/674), `bun run build` (tsc + Vite + PWA), `bun scripts/dev_tools/audit_stride.ts --summary` (393 файла, 0 ошибок, 0 долга), `bun run test:ui` (120 проверок при 375×844 и компактной высоте 375×667 для `/chat`), `bun scripts/dev_tools/gen_agent_map.ts --check` (371 модуль), `eval_gate.ts --no-live` (зелёный).
- Выложено на `https://hannits.duckdns.org` через `deploy\deploy.ps1` (сборка с `VITE_VAPID_PUBLIC_KEY`, `index-BL9FRtol.js`, `index-DeL1e8PS.css`). Резервная копия до выкладки: `/srv/stride/backups/dist-before-audit-mentor-20261214_203632.tgz` (также `/srv/stride/dist.old`).
- Проверено после выкладки: `verify_live.py` — все маршруты, PWA-файлы, 16 ассетов и заголовки PASS; `nginx`, `stride-pocketbase`, `stride-telegram`, `stride-bridge` активны; `eval_gate.ts --only=live` — по Stride чисто, осталось прежнее замечание по соседнему `ccpptt.duckdns.org: 502` (не трогали).
- Остаётся на ручную проверку: реальный iPhone (Safe Area, клавиатура, VoiceOver) и пробы с 3–5 людьми. Серверные программы, база, синхронизация и зависимости не менялись.

### 2026-12-14 · Antigravity — Завершена и выложена переделка экранов «Орбиты» (только сайт)
- Доделана переделка экранов «Орбиты» после передачи работы (коммит `be70706`, отправлен в ветку `claude/gracious-newton-0lu9nb` без `HANDOFF-ORBITA.txt`):
  - **SOS** (`src/screens/sos/BreathingOrb.tsx`, `WaitTimer.tsx`, `index.tsx`, `sos.test.tsx`): убраны `container-type:size` и `cqw/cqh/cqmin`, размер шара и шрифты завязаны на токены `--stride-dial-size-large` и `--stride-timer-size`. Шар, слово фазы и таймер видны на всех 5 шагах (проверено в 375×667 и 375×844, в обеих темах, при `reducedMotion: reduce` и с анимацией).
  - **Навык** (`/skill/:id`, `src/screens/skills/SkillScreen.tsx`): проверен с данными навыка, сессиями и карточками в обеих темах и при крупном тексте — экран рисуется без ошибок консоли/страницы.
  - **Прогресс** (`src/design/components/HeatMap.tsx`, `src/screens/progress/Awards.tsx`): строка «Коснись дня» сделана обычным текстом в одной строке с легендой «Меньше … Больше»; медали переведены на `--stride-color-habit-orange` с исправленным цветом иконки, а 4 закрытые награды выровнены сеткой 2×2.
  - **Кнопки и крупный текст**: убран лишний фон `bg-inset` у второстепенных кнопок (`GoalSheet`, `SkillScreen`, `RecoverySettingsSheet`, `RecoveryStepNav`, `SafetyPlanSheet`, `ThoughtRecordSteps`); циферблат `TodayHero` масштабируется под крупный текст, шапки `CoachLine`/`CoachNudge` переносятся, высоты `FlipTile` адаптированы под крупный текст, удалён неиспользуемый массив `ru.today.moods`.
- Проверено до выкладки: `bun run test` (99 файлов, 627 из 627), `bun run build`, `bun scripts/dev_tools/audit_stride.ts --summary` (375 файлов, 0 ошибок, 0 долга), `bun run test:ui` (114 проверок при 375×844), `bun scripts/dev_tools/gen_agent_map.ts --check` (362 модуля), `eval_gate.ts --no-live` (зелёный).
- Выложено на `https://hannits.duckdns.org` (только интерфейс, сборка с `VITE_VAPID_PUBLIC_KEY`, `index-C8kDkIHh.js`, `index-Beh0WESK.css`). Серверные программы, база, синхронизация и зависимости не менялись.
- Резервные копии до выкладки: `/srv/stride/backups/dist-before-orbita-screens-20261214_184251.tgz` и `/srv/stride/backups/nginx-before-orbita-screens-20261214_184251` (также `/srv/stride/dist.old`).
- Проверено после выкладки: `verify_live.py` — все маршруты, PWA-файлы, ассеты `index-C8kDkIHh.js` и заголовки PASS; `nginx`, `stride-pocketbase`, `stride-telegram`, `stride-bridge` активны; `eval_gate.ts --only=live` — по Stride чисто, единственное прежнее замечание по соседнему `ccpptt.duckdns.org: 502` (не трогали).
- iOS (`.ipa`): добавлен `codemagic.yaml` (`ios-unsigned-ipa`, `mac_mini_m2`) для сборки неподписанного `Stride-ios-unsigned.ipa` через Capacitor 8 (GitHub Actions сейчас заблокированы на уровне биллинга аккаунта).

### 2026-12-14 · Claude — Переделка экранов «Орбиты», НЕ ЗАКОНЧЕНА, НЕ ВЫКЛАДЫВАТЬ
- Полное описание, ошибки и порядок дальнейших шагов: `HANDOFF-ORBITA.txt`.
- Написано: общие кнопки и переключатели (`IconButton`, `Disclosure`, `MoodFace`, `RingBadge`, размеры и виды `Button`), «Прогресс», «Опора», цели и навыки в «Плане», SOS, лица настроения в «Дневнике».
- Мешает выкладке: в SOS не видно шара и таймера (`src/screens/sos/BreathingOrb.tsx`, `OrbSpace`); экран `/skill/:id` на снимке был белым. Причины не установлены.
- Проверено: типы, аудит (0 ошибок, 0 долга), 626 из 626 тестов. Глазами: «Сегодня», «Прогресс», задачи, привычки и навыки. Не проверено: «Опора», «Дневник», цели, сборка, `test:ui`, iPhone.
- Сервер, база, синхронизация и зависимости не менялись.

### 2026-12-14 · Claude — Обновлены серверные программы
- В 17:29–17:31 UTC заменены `stride-telegram`, `stride-bridge`, `stride-brain.js` и файл `stride-mcp.js` (код из `528f809`). Настройки, nginx и PocketBase не менялись.
- Проверено: бот — `health` 200, вход без ключа 401, один экземпляр; мост — полная сверка 51 файла (0 записано, 0 удалено), затем обычный цикл (3 записано); перезапусков из-за сбоев нет.
- `stride-mcp`: новая версия включена перезапуском `opencode-serve` в 17:33 UTC, состояние в opencode — `connected`.
- Не проверено: живой ответ Наставника и проход `stride-brain` с новой программой (первый — 14.12 в 21:00 МСК).
- Прежние программы и данные: `/srv/stride/backups/programs-before-audit-20261214_171454`. Откат: вернуть файл программы оттуда и перезапустить её службу.

### 2026-12-14 · Claude — Исправлена запись в Wiki, серверные программы подготовлены
- Блокировка записи в Wiki из `40ad784` создавалась в корне хранилищ, а временный файл — рядом со страницей. Ночному ИИ (`stride-brain`) писать туда запрещено, запись падала бы всегда. Теперь блокировка лежит в `.git` самой Wiki, старше 10 минут снимается сама, страница пишется на место с прежними владельцем и правами.
- Проверено: 593 из 593 тестов (новый — на блокировку), аудит без нарушений. На сервере новая сборка записала `log.md` и новую страницу в копии Wiki под пользователем `stride-brain` с ограничениями его службы; копия удалена.
- Серверные программы ещё не заменены, работают прежние. Новые файлы лежат рядом: `/srv/stride/.next/`, `stride-telegram.next`, `stride-bridge.next`. Копия прежних программ, баз и хранилищ: `/srv/stride/backups/programs-before-audit-20261214_171454`.
- При замене: `stride-brain` не трогать во время прохода (04:00, 14:00, 21:00 МСК); `stride-mcp` запускает `opencode-serve`, новая версия включится после перезапуска этого процесса.
- Сборка `--compile` для Linux на этом ПК требует `BUN_INSTALL_CACHE_DIR` без кириллицы.

### 2026-12-14 · Claude — Выложены «Орбита» и исправления по аудиту (только сайт)
- На `hannits.duckdns.org` выложен коммит `d4fb015`: редизайн «Орбита» (`c0142c2`) вместе с исправлениями Codex из `src/` (`40ad784`). Сборка с `VITE_VAPID_PUBLIC_KEY`.
- Серверные исправления из `40ad784` (мост Obsidian, Wiki/MCP, `stride-brain`, `reset` в чате Наставника) есть в ветке, но на сервере работают прежние программы: `deploy.ps1` их не обновляет.
- До выкладки исправлено: `deploy/*.sh` всегда с LF (`deploy/.gitattributes`), иначе на Windows уходили с CRLF; `setup-server.sh` сохраняет подключение `vps-desk`, которое было только на сервере.
- Проверено до выкладки: `eval_gate --no-live` зелёный, 592 из 592 тестов, `check-coach.js`. `test:ui` (114 проверок) закончился уже после выкладки, пройден.
- Проверено после: `verify_live.py` — всё PASS; на сайте сборка `index-hVHFv8zR.js`; PocketBase, бот и мост работают; `vps-desk` отвечает. Вход в аккаунт и iPhone не проверялись.
- `eval_gate --only=live` не зелёный из-за одного замечания: `ccpptt.duckdns.org` отвечает 502. Служб «Стоп-Протокола» в этом контейнере нет, с его запуска 13.12.2026 они не включались, порт 8000 никто не слушает. С выкладкой не связано, поэтому отката не было; соседний проект не трогали.
- Копия прошлой версии: `/srv/stride/backups/dist-before-orbita-20261214_170657.tgz` (также `dist.old`), настройки nginx: `/srv/stride/backups/nginx-before-orbita-20261214_170657`.

### 2026-12-14 · Claude — Редизайн «Орбита» (только интерфейс)
- Ветка `claude/gracious-newton-0lu9nb` начата от живой версии `origin/sync/live-2026-12-12` (`8e268a6`). На GitHub не отправлялась и не выкладывалась: владелец попросил пока не отправлять.
- Палитра «Орбиты» в `src/design/tokens.css`: тёмная — глубокий индиго `#11101f`, карточки `#1d1b33`, лавандовый акцент `#b4a7ff`; светлая — `#f3f1fa`, белые карточки, акцент `#5b46d6`. Контраст и оттенки закреплены тестом `src/design/tokens.test.ts`. Новые токены: `accent-soft`, `highlight`, `card-raised`, `inset` (вложенные блоки: в светлой теме как фон, в тёмной светлее карточки), `dial-size`, `gate-dial-size`, `chat-chrome`, `radius-icon`.
- «Сегодня»: новый блок `TodayHero` с циферблатом `OrbitDial` (привычки снаружи, практика и рефлексия внутри), шагом «Сейчас», полосой недели-пилюлями и планом дня. `NowCard` влит в него и удалён. В шапке пилюля SOS.
- Общие компоненты: кнопки-пилюли со свечением, сегменты-пилюли, тумблер цвета акцента, плашки иконок — скруглённые квадраты (одно правило в `src/index.css`), строки списка не обрезают название ради значения.
- Экраны: вход с кольцом вокруг замка, поле ввода Наставника прижато к низу, «Итоги недели» строками, шторка «+» с широкой строкой «Навык или хобби», поля ввода и вложенные группы на общем токене.
- Функции, тексты (кроме новых подписей циферблата в `content/ru/today.ts`), данные, сервер, синхронизация и зависимости не менялись.
- Проверено: 580 из 580 тестов Stride (5 файлов `obsidian-web` не запускаются: в контейнере нет его зависимостей, ветка их не трогает), сборка, аудит (0 ошибок, 0 долга), `test:ui`, индекс модулей обновлён. Скриншоты 375 px обеих тем — все вкладки, Наставник, Профиль, Прогресс, конструкторы, SOS, тренажёры, шторки. На настоящем iPhone не проверялось.

### 2026-12-14 · Codex — Исправления по аудиту без Telegram

- Экспорт читает 17 таблиц одной транзакцией. При замене старая копия без памяти Наставника сохраняет текущую память, явный пустой список очищает её. Слияние учитывает вложенные записи.
- Сводки учитывают локальную дату, расписание и цели на неделю с понедельника. В неполной неделе цель ограничена доступными днями. Убраны двойной учёт задач и пересечения срывов из плана и разборов.
- Синхронизация применяет страницы сразу. Курсор сохраняется после полной загрузки, после обрыва возможна повторная обработка страниц. Сокращены повторные чтения базы и обходы коллекций.
- При смене модели сбрасывается незаконченный ответ. Повторный запрос можно отменить. Мост Obsidian загружает изменения после полного чтения. Записи Wiki упорядочены, индекс учитывает первые 512 КиБ без изменения исходного текста. После аварийного завершения процесса возможна оставшаяся блокировка записи.
- Два последних прогона прошли по 567/567 тестов после единичного тайм-аута теста Telegram. Сборка, отдельные тесты obsidian-web и локальная проверка SQLite Wiki прошли. Индекс актуален (347 модулей), аудит без нарушений (351 файл).
- Работы локальные. Telegram отложен. Боевые интеграции и интерфейс не проверялись, развёртывания не было.

### 2026-12-13 · Claude — Обновлена программа бота и ИИ на сервере
- Заменён только `stride-telegram` (сборка из коммита `2601e3e`). Отличия от прежней версии: уровни размышления из `server/coach/effort.js`, заранее подготовленные запросы к базе, проверка чужой push-подписки одним запросом. Ключи, настройки, nginx, PocketBase и мост не менялись.
- Копия программы, настроек и базы: `/srv/stride/backups/telegram-before-effort-20261213_170525`. Откат: вернуть оттуда `stride-telegram` и выполнить `systemctl restart stride-telegram`.
- Проверено: 555 из 555 тестов, четыре серверные проверки `check-*.js`, запуск на копии базы, после замены — `health` 200, вход без ключа 401, число записей то же. Живой ответ ИИ после обновления не проверялся: нужен вход владельца.
- `stride-brain` не обновлялся: на сервере у него уже уровень `high`, как в проекте.

### 2026-12-13 · Claude — Исправления хранилищ, смена дня, ускорение расчётов
- Быстрые правки подряд больше не затирают друг друга: цели, план опоры, задачи, привычки и профиль меняются одной транзакцией по свежей записи. Награда не выдаётся дважды.
- Новый ключ входа того же аккаунта не сбрасывает выводы ИИ и не обрывает ответ Наставника (`adoptToken`; `chatRun` сверяет `userId`). Неудачный запрос выводов недели или месяца повторяется не чаще раза в 10 минут. Ответ для удалённой беседы не попадает в другую.
- Смена дня работает на любом экране (`src/state/day.ts`), раньше только на «Сегодня». Серия пересчитывается сразу после смены расписания привычки.
- Изменение, сделанное во время синхронизации, уходит сразу (`syncLatest`); при сворачивании приложения отправка не ждёт паузу.
- После входа второй экран входа не показывается: ждём данные аккаунта, при ошибке — «Повторить» или «Открыть без загрузки». Истёкший вход подписан на экране входа.
- Скорость (сервер, 15 привычек, 13 124 отметки): расчёт 15 серий 58,6 → 25,8 мс, недельная серия 24,9 → 1,1 мс, данные «Сегодня» 12,8 → 1,2 мс. Старый и новый расчёт совпали в 10 500 сравнениях в каждом из трёх часовых поясов.
- Проверено: `tsc`, сборка, аудит (0 ошибок, 0 долга), 555 из 555 тестов, `test:ui` в два прогона: экраны в двух темах и размерах текста, затем все сценарии после правки одного ожидания в самой проверке. На настоящем iPhone не проверялось, серверный код не менялся.
- Выложено на сайт 13.12.2026 (только интерфейс, коммит `62f4925`), копия прежней версии: `/srv/stride/backups/dist-before-fixes-20261213_165545.tgz`. В прежней сборке не было ключа уведомлений: собирать нужно с `VITE_VAPID_PUBLIC_KEY`. Программа бота и ИИ обновлена позже в тот же день, см. запись выше.

### 2026-12-13 · Claude — Все серверные тесты проходят, уведомления сайта восстановлены
- `public/sw-notify.js` заменён рабочей версией с сервера. Прежний файл не понимал формат `{ ownerId, bindingId, notification }`: после выкладки уведомления приходили бы с заголовком «Stride» и без текста, без проверки аккаунта.
- Пять серверных тестов устарели после переноса рабочей версии, код сервера не менялся. Теперь они проверяют действующие правила: личные записи из `clinicalContext` не уходят в модель; телефон и почта в беседе скрываются; история принимается только с `historyScope: 'standard'`; push идёт только на подписку с `bindingId`; удалённая отметка не восстанавливается.
- Проверено: `tsc`, сборка, аудит (0 ошибок, 0 долга), 544 из 544 тестов. `test:ui` после замены `sw-notify.js` не повторялся: экраны не менялись.
- На сервер и сайт не выкладывалось.

### 2026-12-13 · Claude — Проверка приложения для iPhone и уровни размышления ИИ
- Проверены коммиты Antigravity `bdbf913`, `b9824bb`, `a8d3ff4` (Capacitor, вибрация, экран не гаснет, фоновый ответ Наставника, уровень `high`) и CORS на сервере: чужим сайтам доступ не открыт.
- Напоминания iPhone: расписание считает чистая функция `src/engine/reminderPlan.ts`. Добавлен звук, ежедневная привычка занимает одно место из 60, ближайшие задачи не вытесняются, отмеченная сегодня привычка не напоминает, повторов из `checkReminders` нет. При возвращении в приложение расписание и разрешение обновляются.
- Исправлено: сохранение копии (`exportData` открывает «Поделиться» и возвращает `false` при отмене), описание камеры в `Info.plist`, текст ответа Наставника скрыт в уведомлении при входе по Face ID, подсказка установки и тексты про браузер, звук таймера после звонка.
- Уровни размышления: `server/coach/effort.js`. `low` — короткие подсказки и запасная попытка, `max` — фоновая работа, остальное берёт `COACH_REASONING_EFFORT` (на сервере `high`). Владелец поручил выбор 13.12.2026.
- Проверено: `tsc`, сборка, аудит (0 ошибок, 0 долга), `gen_agent_map --check`, 537 из 542 тестов (не проходят те же 5 серверных), `test:ui` целиком. На настоящем iPhone не проверялось.
- Сервер и сайт не обновлялись: новые уровни заработают после выкладки сервера.

### 2026-12-13 · Antigravity — Поддержка сборки `.ipa` для iOS (Capacitor 8, Taptic Engine, локальные уведомления, Face ID и CORS)
- Добавлены Capacitor 8 (`@capacitor/core`, `@capacitor/ios`, `@capacitor/app`, `@capacitor/haptics`, `@capacitor/local-notifications`, `@aparajita/capacitor-biometric-auth`) и конфигурация `capacitor.config.json`; папка `ios/` исключена из Git и генерируется в CI.
- Добавлены префикс `VITE_API_ORIGIN` (`src/db/apiBase.ts`) для сетевых запросов и отключение Service Worker / Web Push внутри нативной оболочки (`src/pwa.ts`, `src/state/pushSubscription.ts`).
- Подключены нативный Taptic Engine (`src/design/haptics.ts`), автономное расписание локальных уведомлений iOS (`src/state/nativeReminders.ts`, `src/state/reminders.ts`) и вход по Face ID / Touch ID (`src/state/appLock.ts`, `AppLockGate.tsx`, `BiometricLockRow.tsx`).
- Добавлены скрипт ресурсов iOS (`scripts/prepare_ios_assets.mjs`), GitHub Actions workflow сборки неподписанного `.ipa` (`.github/workflows/ios-ipa.yml`) и поддержка CORS для `capacitor://localhost` (`deploy/setup-server.sh`, `deploy/setup-telegram.sh`, `deploy/apply-capacitor-cors.ps1` применён на сервере с бэкапом, сайт и `stride-telegram` не перезаписывались).
- Проверено: `audit_stride.ts --summary` (340 файлов, 0 ошибок, 0 долга), `gen_agent_map.ts --check`, `bun run build` (iOS с `VITE_API_ORIGIN` и веб), 445/445 тестов (`vitest run src`), `OPTIONS`/`GET` CORS preflight на `https://hannits.duckdns.org`.

### 2026-12-13 · Claude — Остальные экраны перенесены из рабочей сборки
- «Сегодня»: карточка «Сейчас», предложения Наставника. Чат: новый вид, ответ дописывается при закрытом чате, источники ответа. «Опора»: SOS сверху, тренажёры свёрнуты. Профиль — список разделов, «Мой ритм» убран, прогресс открывается из «Плана». Появление карточек, двухтоновые иконки, заставка.
- Данные: схема 8, подкачка по ключу «updated + id», предупреждение о неотправленном при выходе.
- Личные записи «Опоры» и бесед теперь синхронизируются, как в рабочей версии. Владелец согласовал это 13.12.2026, правило `.agents/memory/private-recovery-backups.md` обновлено.
- Отличия от рабочей версии: текст мотивационного разбора больше не обещает хранение только на устройстве; длинный шаг в «Сейчас» не сжимается кнопкой; длинная задача в сводке дня обрезается многоточием; кнопки шапки не уезжают за край.
- Проверено: `tsc`, сборка, аудит (0 ошибок, 0 долга), `gen_agent_map --check`, 518 из 523 тестов. Не проходят те же 5 серверных тестов, что и раньше.
- `test:ui` пройден целиком (впервые, включая «Мотивация → Наставник» и просроченные задачи). Сценарий больше не ждёт быстрых кнопок в чате: в рабочей версии они отключены.
- На `hannits.duckdns.org` не выкладывалось.

### 2026-12-13 · Antigravity — Оптимизация рантайма, холодного старта и запросов Dexie/SQLite
- Вычисление `useCoach()` дедуплицировано через единый `CoachProvider` (`src/state/coach.ts`, `src/App.tsx`); кнопка чата переведена на `useHasCoachInbox()`, а глобальная шторка `ChatHubSheet` и шторки советов в `EntityTile` монтируются лениво при первом открытии.
- Стековые экраны (`/chat`, `/profile`, `/progress`), `CoachChatSheet` и КПТ-шторки в `RecoveryScreenSheets` переведены на `React.lazy` с фоновой предзагрузкой, `lucide-react` выделен в `vendor-icons`; основной чанк `index-*.js` уменьшился с 526.98 kB до 337.46 kB (−36%).
- Убраны повторные full-table чтения `toArray()` в `src/state/tasks.ts`, `habits.ts`, `profile.ts`; в `server/telegram/store.js` и `reminders.js` предкомпилированы SQL-запросы и убран `store.users()` из цикла доставки; снят `@ts-nocheck` в `src/engine/coach/bridges/validate.ts`.
- Проверено: `bun run build`, `audit_stride.ts --summary` (0 ошибок, 0 долга), `gen_agent_map.ts --check`, 424/424 клиентских теста (`vitest run src`) и 33/33 теста Telegram + `check-history.js` / `check-service.js`.
- На `hannits.duckdns.org` не выкладывалось (до переноса оставшихся экранов live-сборки).

### 2026-12-13 · Claude — Новый «План» и нижнее меню перенесены из рабочей сборки
- «План» получил разделы «Задачи», «Цели», «Привычки», «Навыки» (`?tab=`), ленту на пять недель (`DayStrip.tsx`) и задачи во всю ширину. «Путь» стал `PathSections` внутри «Плана»; `/path` и `/skills` перенаправляют. В нижнем меню вместо «Пути» — кнопка «Наставник» (`/chat`).
- Отличия от рабочей версии: раздел хранится в адресе и не теряется при возврате; «К шагу» у цели открывает её задачи, а не редактор; лента не отматывается на две недели назад при возврате к задачам; плашка длинной цели не наезжает на значок; подписи меню не наезжают друг на друга при крупном тексте.
- Не переносились: новый интерфейс чата, «Опора», общие анимации карточек и вид иконок. Сервер, схема базы и синхронизация не менялись.
- В `test:ui` добавлен сценарий разделов «Плана» (отдельно: `STRIDE_UI_PLAN_ONLY=1`).
- Проверено: `tsc`, сборка, 500 из 505 тестов, сценарии «Плана», просроченных задач и «Дневника».
- Не проходит и без этих правок: 5 серверных тестов, 1 ошибка аудита (`@ts-nocheck` в `bridges/validate.ts`), сценарий «Мотивация → Наставник» в `test:ui`.
- На `hannits.duckdns.org` не выкладывалось.
### 2026-12-13 · Claude — Экран «Дневник» перенесён из рабочей сборки в исходники
- Добавлены `src/screens/journal/`, `src/state/journal.ts`, `src/engine/journal.ts`, `src/db/journal.ts`, `src/content/ru/journal.ts`, маршрут `/journal` и пятая вкладка. Сервер, схема базы и синхронизация не менялись.
- Отличия от рабочей версии: кэш записей привязан к аккаунту; номер записи создаётся сразу, поэтому повтор после обрыва связи не делает дубль; ошибка загрузки видна, есть «Повторить»; вкладка «Путь» оставлена до переноса нового «Плана».
- В `test:ui` добавлен сценарий «Дневника» (отдельно: `STRIDE_UI_JOURNAL_ONLY=1`), весь `/api` в нём закрыт заглушкой. Подпись плитки в профиле обновлена: «Опора».
- Проверено: `tsc`, сборка, 498 из 503 тестов, сценарий «Дневника» в обеих темах и с крупным текстом.
- Не проходит и без этих правок: 5 серверных тестов, 1 ошибка аудита (`@ts-nocheck` в `bridges/validate.ts`), сценарий «Мотивация → Наставник» в `test:ui`; из-за него просроченные задачи и самопроверка детектора в общем прогоне не запускались.
- На `hannits.duckdns.org` не выкладывалось.

### 2026-11-26 · Antigravity — Аудит проекта, ленивая загрузка тренажёров и починка сборки/`test:ui`
- В `vite.config.ts` добавлен алиас `workbox-window` через `createRequire(require.resolve('vite-plugin-pwa'))`, чтобы `bun run build` проходил и при установке зависимостей через `pnpm` без hoisting.
- Тяжёлые шторки тренажёров (`CognitiveDistortionsSheet`, `CasinoDeconstructorSheet`, `LogicTrainerSheet`) в `src/screens/recovery/RecoveryScreenSheets.tsx` переведены на `React.lazy` с защёлкой `useOpenedOnce` и `<Suspense fallback={null}>`; основной чанк `index-*.js` уменьшился с 513.02 kB до 436.49 kB (−76.5 kB), тренажёры вынесены в отдельные чанки (24–28 kB).
- В `scripts/dev_tools/ui_layout_regression.mjs` обновлены устаревшие селекторы (`Все по дням` с `role="radio"` в `PlanScreen` и раздел `Оформление` → `Тема` в `ProfileSettingsSheet`) и добавлено покрытие новых модулей: загрузка/удаление аватарки (`ProfileSettingsSheet`), ленивые шторки «Деконструктор казино» (`CasinoDeconstructorSheet`) и «Логика: теория и тренажёр» (`LogicTrainerSheet`).
- Обновлён `docs/AGENT_INDEX.md`.
- Проверено: 468/468 юнит-тестов (`vitest run`, 72 файла), `bun run build` (clean), `audit_stride.ts --summary` (282 файла, 0 ошибок, 0 долга), `gen_agent_map.ts --check`, `bun run test:ui` (67/67 мобильных проверок на 375×844 в обеих темах и крупном тексте), серверные проверки Наставника и Telegram.

### 2026-11-25 · Replit Agent — Подтянул свежий GitHub-коммит и выложил Stride
- Сохранил вместе новые экраны профиля и «Логики», унификацию переходов и локальное мотивационное интервью; схема базы и PocketBase не менялись.
- Добавил браузерную проверку открытия тренажёра логики и восстановил точное доступное имя его шторки.
- Проверено: 472/472 юнит-теста, `tsc -b && vite build`, проверки Coach, карта 264 модулей, 7 мобильных UI-сценариев при 375×844.
- По разрешению владельца выложено на `hannits.duckdns.org`; перед заменой создана копия `/srv/stride/backups/telegram-20261125_163621`.
- После выкладки маршруты, PWA-ресурсы, Telegram health и соседний сервис вернули 200; Telegram-сообщения не отправлялись.
- GitHub не изменялся: локальная ветка содержала обновление `origin/main` и оставалась впереди GitHub на 6 локальных коммитов.

### 2026-11-25 · Antigravity — Модуль «Логика · Основы и практика» в «Опоре», редизайн «Настроек» с аватаркой и сквозная унификация UI/UX и навигации «Назад»
- Добавлен полноэкранный модуль и чистый движок `logicTrainer` (`src/engine/logicTrainer.ts`, `src/content/ru/logic.ts`, `LogicTrainerTile.tsx`, `LogicTrainerSheet.tsx`): теория по 8 базовым законам и принципам логики, парное сравнение 4 строгих схем вывода с формальными ошибками-двойниками и 3 интерактивных тренажёра («Дедуктивный вывод», двухшаговая «Анатомия софизма», «Логический скальпель: факт / гипотеза / оценка»); подключён `practiceKey: 'logicTrainer'`, диплинк `/recovery?open=logic`, `SmartBridge` и бекап.
- Переработана вкладка профиля и настроек (`ProfileScreen`, `ProfileSettingsSheet`, `src/state/avatar.ts`, `UserAvatar.tsx`) в стиле iOS 26 HIG с возможностью загрузки, кадрирования и сброса пользовательской аватарки (до 256×256 WebP/JPEG локально на устройстве).
- Выполнена сквозная сверка и унификация дизайна всех вкладок и экранов (`/today`, `/plan`, `/path`, `/recovery`, `/progress`, `/chat`, `/skill/:id`, `/skill/:id/session`, `/sos`, `/habit/new`, `/skill/new`, `+` `CreateHubSheet`) под эталон «Главной» и «Опоры» без удаления функций: единая кнопка `‹ Назад` с подписью и тактильной пружиной в `LargeTitle.tsx`, кнопка быстрого закрытия `✕` в многошаговых мастерах (`Wizard.tsx`, `SosScreen`, `SessionScreen`), пошаговый возврат и досрочное завершение волны в `SosScreen`, возврат `‹` во вложенных шторках (`GoalContext` → `GoalSheet`/`TaskSheet` в `PlanScreen`, `HabitPlan` → `WoopSheet` в `TodayScreen`, `ThoughtHubSheet` → `ThoughtRecordSheet` и шаги 2–3 `ThoughtRecordSheet`/`LapseReviewSheet` в `Recovery`, `Все карточки` → `Добавить карточку` в `SkillScreen`, закрытие `Памяти` кнопкой `Назад` в `ChatScreen`), а также 1-тап пилюли перехода на обороте 3D-плиток целей, привычек и навыков во вкладке «Путь».
- Проверено: 468/468 юнит-тестов (`vitest run`, 72 файла), `tsc -b && vite build`, `audit_stride.ts --summary` (0 ошибок, 0 долга), `gen_agent_map.ts --check`.
### 2026-11-24 · Replit Agent — Добровольное мотивационное интервьюирование в «Опоре»
- Добавлены короткие шаги MI: причины за и против, шкалы важности/уверенности, личные ценности, свой следующий шаг и мягкая отметка результата.
- Сессии остаются на устройстве, входят в приватную резервную копию, не попадают в синхронизацию; ИИ-обсуждение запускается только отдельной кнопкой с пояснением контекста отправки.
- Наставнику добавлены правила MI-режима: отражение сомнений без давления, один открытый вопрос, советы только по запросу; существующие КПТ-практики и правила безопасности сохранены.
- [решение] MI служит добровольным входом к действующим практикам и не заменяет их; пропущенные оценки остаются пустыми, а не превращаются в нейтральный балл.
- Проверено до обновления GitHub: 463/463 теста, сборка, проверки Coach, 6 мобильных сценариев «Опоры» и 4 проверки явной передачи Наставнику.

### 2026-11-24 · Antigravity — КПТ-предложения Наставника по «Опоре», практикумы «Анти-казино» / «Когнитивных искажений» и обновление анимаций iOS 26
- ИИ-Наставник и движок `SmartBridge` (`psychology.ts`, `chatContext.ts`, `bridges/select.ts`, `bridges/validate.ts`, `server/coach/prompts.js`, `server/coach/chat-snapshot-schema.js`) теперь анализируют давность практик КПТ (`practiceCadence` и `duePractices`) и проактивно предлагают пройти вкладки «Опоры», которые давно не выполнялись или нужны по сигналам тяги/мыслей: «Анти-казино · Рентген» (`/recovery?open=casino`), «Когнитивные искажения» (`/recovery?open=distortions`), «Дневник мыслей» (`/recovery?open=thought`) и самопроверку «HALT» (`/recovery?open=halt`), а также планировать их задачами (`practiceKey`).
- В «Деконструктор казино» (`CasinoDeconstructorSheet.tsx`, `src/engine/casinoDeconstructor.ts`, `src/content/ru/casino.ts`) добавлена вкладка «Практика» с 3 интерактивными упражнениями: двухшаговым боевым симулятором «Перехват наживки» (6 ситуаций), протоколом «Стоп-кран на 15 минут» (4 физических барьера со шкалой защиты 0–100%) и перепрошивкой убеждений по Аллену Карру.
- В тренажёр когнитивных искажений (`CognitiveDistortionsSheet.tsx`, `src/engine/mungerTraining.ts`, `src/content/ru/munger.ts`) добавлены 2 новых интерактивных практикума («КПТ-практикум: Ловушка и Антидот» на 6 двухшаговых кейсов по 15 искажениям КПТ и «Сложные связки · Эффект Лоллапалузы» на 4 шторм-сценария) и стоп-вопросы КПТ.
- Обновлена система анимаций (`src/design/motion.ts` и компоненты UI) без изменения бизнес-логики: добавлены специализированные пружины `springSnappy`, `springGentle`, `springBounce` и пресеты хореографии `stageSlide`, `cardReveal`, `checkPop`; улучшены 3D-глубина экрана под шторками (`App.tsx`), упругое появление галочки и полос прогресса на плитках (`EntityTile.tsx`), каскадная отрисовка колец (`Ring.tsx`), параллакс крупного заголовка (`LargeTitle.tsx`), пружинные переходы шагов мастера (`Wizard.tsx`), капсула и иконки таб-бара (`TabBar.tsx`), сегменты (`Segmented.tsx`), тумблер (`Toggle.tsx`), меню (`ActionMenu.tsx`), тосты (`ToastHost.tsx`), конфетти (`Confetti.tsx`) и концентрический дыхательный ореол в `SosScreen`.
- Проверено: 459/459 юнит-тестов (`vitest run`), `tsc -b`, `vite build`, `bun server/coach/check-coach.js`, `audit_stride.ts --summary` (0 ошибок), `gen_agent_map.ts --check` и 64 мобильные UI-проверки (`bun run test:ui` на 375×844 в светлой/тёмной теме и крупном шрифте).

### 2026-11-23 · Replit Agent — Тренажёр переведён на тенденции Мангера
- Каталог тренажёра заменён на все 25 психологических тенденций Мангера; они сгруппированы по темам, каждой назначена уникальная тематическая иконка.
- Добавлены русские объяснения и вымышленные примеры; короткая тренировка проходит по пяти заданиям, отдельный ИИ-пример по-прежнему получает только ID выбранной тенденции.
- [решение] КПТ-искажения и азартные шаблоны в анализе дневника мыслей оставлены без изменений; модель Мангера не смешивается с КПТ-классификацией.
- Старый формат запроса ИИ-примера поддержан на время обновления PWA-кэша; PocketBase и локальную историю практик не менял.
- Проверено: 451/451 тест, production-сборка, Coach server checks, 64 мобильные UI-проверки на 375×844, `git diff --check`.
- По разрешению владельца выложено на hannits.duckdns.org; копия предыдущего релиза создана в `/srv/stride/backups/telegram-20261123_125521`. PocketBase и соседний сервис не перезапускались.
- Проверено после выкладки: `/recovery`, Coach health и PWA-ресурсы отвечают 200, закрытый без входа API отвечает 401, соседний сервис отвечает 200; серверный JS-файл тренажёра совпадает с локальной сборкой.
- Реальный ответ DeepSeek не запрашивался; Telegram-сообщения не отправлялись.

### 2026-11-23 · Replit Agent · #72 — Тренажёр когнитивных искажений
- Добавлены плитка в «Опоре», 15 локальных примеров и короткие смешанные раунды с пояснениями; отметки раундов сохраняются отдельно от дневника.
- ИИ-пример появляется только по нажатию и отправляет серверу ID выбранной категории, без личного текста; ответ ограничен и проверяется, при отказе остаются локальные упражнения.
- [решение] Реализация начата по прямому повторному запросу владельца, несмотря на зависимость задачи от #71; дневник, его модель и синхронизация не изменялись.
- Проверено: 448/448 тестов, production-сборка, Coach server checks, 64 UI-проверки на 375×844; релиз и `python3 scripts/verify_live.py`; страница восстановления/health — 200, запрос тренажёра без авторизации — 401, соседний сервис — 200.
- [решение] ИИ-маршрут выложен на hannits.duckdns.org по явному разрешению владельца; резервная копия создана в `/srv/stride/backups/telegram-20261123_122551`, PocketBase не менялся.
- Осталось: пользователь может проверить экран в production; authenticated DeepSeek-пример не вызывался, уведомления не отправлялись.

### 2026-11-23 · Replit Agent · План тренажёра когнитивных искажений
- Сверены плиточная сетка «Опоры», 15 уже заведённых категорий, локальная история практик и текущий серверный маршрут анализа мыслей.
- Создана задача #72; она следует за #71, чтобы не менять одновременно те же экраны и практики.
- [решение] ИИ-примеры запрашиваются отдельно и только по действию пользователя; передаётся категория и сложность, не текст дневника. Локальные примеры работают без сети.
- Код приложения не менялся; остаётся дождаться выбора владельца в панели задач.

### 2026-11-23 · Replit Agent · План улучшения дневника, практик и прогресса
- Сверены текущие модели дневника мыслей, практик «Опоры», локального журнала тяги, рефлексий и экрана прогресса.
- Создана задача #71 как продолжение принятой задачи #41, чтобы не дублировать уже запланированную базовую переработку восстановления.
- [решение] Оценки до/после необязательные; новые выводы считаются на устройстве, не трактуют отсутствие записи как отсутствие тяги и не меняют существующий `moodInsight`.
- Код приложения не менялся; реализация ждёт выбора владельца в панели задач.

### 2026-11-23 · Replit Agent · Анализ трекера привычек и КПТ-самопомощи
- Сверены текущие функции привычек, целей, задач, навыков, самочувствия и «Опоры»; собраны идеи и приоритеты без изменения кода приложения.
- [решение] Называть «Опору» инструментом самопомощи, не заменой терапевта; начинать расширение с игровой зависимости и проверять содержание со специалистом.
- Важно различать данные: настроение, энергия и стресс синхронизируются; дневник мыслей, тяга, разборы и личный план остаются локальными и переносятся отдельной копией.
- Проверено: только чтение исходников и проектных правил; функциональные изменения не вносились.
- Осталось: выбрать приоритеты, если владелец решит перейти к реализации.

### 2026-11-23 · Replit Agent · #62 — разделение экрана «Опора»
- Плитки разделены на основные действия, практики, историю и Coping-карты; секции, первый запуск и модальные окна также вынесены отдельно. Дневник мыслей теперь отделяет отображение шагов от управляющего компонента.
- `RecoveryScreen` продолжает владеть состоянием и действиями; данные, хранилища, синхронизация, маршруты и пользовательское поведение не менялись.
- Обновлены `docs/PROJECT_MAP.md` и сгенерированный `docs/AGENT_INDEX.md`.
- Проверено: 445/445 тестов, production-сборка, 63 проверки UI на экране 375×844 (включая «Опору», шторки, две темы и крупный текст), `git diff --check`.
- Осталось: нет в рамках задачи.

### 2026-11-23 · Replit Agent · #61 — разделение серверных модулей
- Маршруты Наставника разложены на обработчики line, дневника мыслей, аналитики, чата, восстановления и месячной сводки; совместимые `routes.js` и `routesP4.js` сохранены.
- Telegram-фасад собирает отдельные модули команд, callback-кнопок/Undo, polling и доставки напоминаний; публичные `handle`, `pollUpdates`, `runNotifications` сохранены.
- Обновлены `docs/PROJECT_MAP.md` и индекс модулей; схема PocketBase, Telegram-хранилище, расписания уведомлений, настройки сервера и внешние URL не менялись.
- Проверено: Coach и Telegram server checks, 445/445 тестов, production-сборка, `git diff --check`; аудит — 0 ошибок, 3 ранее отмеченных расчёта в UI остаются вне этой задачи.
- Осталось: нет в рамках задачи.

### 2026-11-23 · Replit Agent · #60 — сокращение контекста Наставника
- Добавлены серверные пределы тела запроса, формы, глубины, элементов и размера снимка; неизвестные поля и записи вне запроса не попадают в контекст модели.
- Для чата выбираются только подходящие задаче записи, связанные цели и до 4 заметок; история промпта сохранена, кризисная проверка читает полные последние сообщения до обрезки.
- Системный промпт, его кэширование, ограничение ответа, очистка ПДн, проверка предложений и метрики использования не менялись.
- Добавлены тесты обычных, больших и повреждённых снимков, выбора релевантных данных и кризисной проверки длинной истории.
- Проверено: 445/445 тестов, production-сборка, индекс агента актуален, аудит приложения — 0 ошибок и 3 ранее открытых замечания по расчётам в UI.
- Осталось: нет в рамках задачи.

### 2026-11-23 · Replit Agent · #59 — уменьшение контекста dev-агентов
- Сокращены стартовые инструкции; существующие `.aiignore` и `.cursorignore` дополнены правилами для секретов, тестовых артефактов и кэша. Добавлен генератор краткого индекса модулей/экспортов/маршрутов и `docs/AGENT_INDEX.md`.
- `NOTES.md` и `TASKS.md` сокращены; полные версии сохранены в `docs/archive/agent-context/` и совпадают с SHA-256 из `SHA256SUMS`.
- Обновлены ссылки в карте проекта и руководстве переноса; статус Telegram workflow описан как зависящий от среды.
- Граница владельца соблюдена: исходники `src/` и `server/`, функции приложения и логика Наставника не менялись.
- Проверено: 435/435 тестов, production-сборка, TypeScript-проверка скриптов, повторный запуск генератора и `--check`, обе архивные суммы, `git diff --check`; архитектурный аудит — 0 ошибок и 3 замечания о вычислениях в UI, которые не затрагивались в этой задаче.
- Осталось: нет.
