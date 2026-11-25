# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/coach` | 21 | 2973 |
| `server/telegram` | 15 | 2313 |
| `src/` | 4 | 338 |
| `src/content` | 14 | 3389 |
| `src/db` | 13 | 2062 |
| `src/design` | 29 | 2807 |
| `src/engine` | 43 | 6513 |
| `src/screens` | 88 | 17572 |
| `src/state` | 33 | 6344 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/telegram/assistant-actions.js` | 344 | 12.3 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/content/ru/casino.ts` | 443 | 34.0 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 526 | 36.8 KB | ruCoachAi |
| `src/content/ru/munger.ts` | 456 | 34.8 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 402 | 28.4 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 404 | 19.0 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 317 | 8.5 KB | CoachChatMessage, CoachChatResult, CoachClientEvent, CoachError, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, coachRequest, deleteCoachSettings, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveCoachSettings, sendCoachChatTurn, sendCoachEvent, updateCoachState |
| `src/db/types.ts` | 416 | 16.4 KB | CatalogItem, Category, Checkin, CheckinStatus, CoachMemoryRecord, CopingCard, Goal, GoalMilestone, Habit, HaltKey, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, Session, Skill, SkillKind, StageKey, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, ThoughtRecord, UrgeEntry, Weekday |
| `src/design/components/EntityTile.tsx` | 310 | 12.8 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 404 | 12.6 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 306 | 6.5 KB | AiBridgeProposal, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 547 | 22.3 KB | validateAiProposals, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 601 | 18.7 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/psychology.ts` | 362 | 11.1 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.4 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/screens/builder-habit/index.tsx` | 595 | 21.6 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.5 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 577 | 25.7 KB | PathScreen |
| `src/screens/plan/GoalSheet.tsx` | 427 | 18.1 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 418 | 15.9 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 602 | 26.5 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 729 | 26.8 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/profile/index.tsx` | 339 | 13.1 KB | ProfileScreen |
| `src/screens/progress/index.tsx` | 378 | 17.6 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1095 | 46.0 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 870 | 36.4 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/RecoveryScreen.tsx` | 479 | 18.7 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 308 | 10.2 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 306 | 11.1 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 375 | 16.0 KB | SkillScreen |
| `src/screens/today/CoachChatSheet.tsx` | 478 | 16.7 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/index.tsx` | 621 | 23.5 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 412 | 14.6 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 764 | 27.8 KB | BridgeViewItem, CoachText, CoachView, SmartBridgeView, useCoach |
| `src/state/coachAi.ts` | 681 | 23.0 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 522 | 18.2 KB | MAX_COACH_MEMORY, StoredChatTurn, useCoachMemoryStore |
| `src/state/habits.ts` | 443 | 19.4 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/skills.ts` | 352 | 13.8 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |

## Маршруты и серверные dispatch-пути

Для API/dispatch указан путь без HTTP-метода; динамически собранные пути могут не отображаться.

| Маршрут | Файл |
| --- | --- |
| `COACH /api/telegram/coach/chat` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/distortion-exercise` | `server/coach/routes.js` |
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
