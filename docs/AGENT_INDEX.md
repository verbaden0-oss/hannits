# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/coach` | 13 | 2816 |
| `server/telegram` | 10 | 2154 |
| `src/` | 4 | 338 |
| `src/content` | 11 | 2255 |
| `src/db` | 13 | 1955 |
| `src/design` | 29 | 2737 |
| `src/engine` | 39 | 5761 |
| `src/screens` | 67 | 13402 |
| `src/state` | 32 | 6089 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/coach/routes.js` | 750 | 23.2 KB | createCoachRoutes |
| `server/coach/routesP4.js` | 680 | 24.8 KB | createCoachP4Handlers |
| `server/telegram/assistant-actions.js` | 333 | 12.1 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `server/telegram/service.js` | 648 | 28.9 KB | createService |
| `src/content/ru/coach-ai.ts` | 485 | 33.5 KB | ruCoachAi |
| `src/content/ru/recovery.ts` | 400 | 28.0 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 355 | 17.2 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/types.ts` | 377 | 15.3 KB | CatalogItem, Category, Checkin, CheckinStatus, CoachMemoryRecord, CopingCard, Goal, GoalMilestone, Habit, HaltKey, LapseReview, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, Session, Skill, SkillKind, StageKey, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, ThoughtRecord, UrgeEntry, Weekday |
| `src/engine/coach/bridges/select.ts` | 329 | 10.3 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/validate.ts` | 536 | 22.2 KB | validateAiProposals, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 579 | 17.6 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/weekly.ts` | 365 | 10.4 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/screens/builder-habit/index.tsx` | 595 | 21.6 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.5 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 577 | 25.7 KB | PathScreen |
| `src/screens/plan/GoalSheet.tsx` | 427 | 18.1 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 410 | 15.9 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 587 | 25.8 KB | PlanScreen |
| `src/screens/progress/index.tsx` | 378 | 17.6 KB | ProgressScreen |
| `src/screens/recovery/RecoveryScreen.tsx` | 458 | 17.1 KB | RecoveryScreen |
| `src/screens/recovery/RecoveryTiles.tsx` | 586 | 19.9 KB | AddCopingTile, AddCopingTileProps, CopingCardTile, CopingCardTileProps, CopingHubTile, CopingHubTileProps, EnableRecoveryTile, EnableRecoveryTileProps, HistoryTileGrid, HistoryTileGridProps, NextStepTile, NextStepTileProps, PracticeTile, PracticeTileProps, RecoveryHistoryTab, RhythmTile, RhythmTileProps, SosTile, SosTileProps, SupportPlanTile, SupportPlanTileProps |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 418 | 15.3 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 306 | 11.1 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 375 | 16.0 KB | SkillScreen |
| `src/screens/today/CoachChatSheet.tsx` | 466 | 16.2 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/index.tsx` | 621 | 23.5 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 412 | 14.6 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 722 | 26.6 KB | BridgeViewItem, CoachText, CoachView, SmartBridgeView, useCoach |
| `src/state/coachAi.ts` | 662 | 22.3 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 522 | 18.2 KB | MAX_COACH_MEMORY, StoredChatTurn, useCoachMemoryStore |
| `src/state/habits.ts` | 443 | 19.4 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/skills.ts` | 352 | 13.8 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |

## Маршруты и серверные dispatch-пути

Для API/dispatch указан путь без HTTP-метода; динамически собранные пути могут не отображаться.

| Маршрут | Файл |
| --- | --- |
| `COACH /api/telegram/coach/chat` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/events` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/insights` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/lapse` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/line` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/monthly` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/settings` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/state` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/suggest-habits` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/thought` | `server/coach/routes.js` |
| `API /api/telegram/connection` | `server/telegram/service.js` |
| `API /api/telegram/health` | `server/telegram/service.js` |
| `API /api/telegram/history` | `server/telegram/service.js` |
| `API /api/telegram/link` | `server/telegram/service.js` |
| `API /api/telegram/push-subscription` | `server/telegram/service.js` |
| `API /api/telegram/settings` | `server/telegram/service.js` |
| `API /api/telegram/status` | `server/telegram/service.js` |
| `API /api/telegram/test` | `server/telegram/service.js` |
| `API /api/telegram/test-push` | `server/telegram/service.js` |
