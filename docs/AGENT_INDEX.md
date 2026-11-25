# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/coach` | 21 | 2976 |
| `server/telegram` | 15 | 2314 |
| `src/` | 4 | 338 |
| `src/content` | 15 | 4017 |
| `src/db` | 13 | 2064 |
| `src/design` | 29 | 2849 |
| `src/engine` | 44 | 6734 |
| `src/screens` | 90 | 19373 |
| `src/state` | 33 | 6354 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/telegram/assistant-actions.js` | 345 | 12.4 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/content/ru/casino.ts` | 443 | 34.0 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 531 | 37.2 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 46.6 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 34.8 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 404 | 28.7 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 405 | 19.0 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 317 | 8.5 KB | CoachChatMessage, CoachChatResult, CoachClientEvent, CoachError, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, coachRequest, deleteCoachSettings, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveCoachSettings, sendCoachChatTurn, sendCoachEvent, updateCoachState |
| `src/db/types.ts` | 417 | 16.5 KB | CatalogItem, Category, Checkin, CheckinStatus, CoachMemoryRecord, CopingCard, Goal, GoalMilestone, Habit, HaltKey, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, Session, Skill, SkillKind, StageKey, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, ThoughtRecord, UrgeEntry, Weekday |
| `src/design/components/EntityTile.tsx` | 310 | 12.8 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 418 | 13.0 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 315 | 6.7 KB | AiBridgeProposal, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 549 | 22.3 KB | validateAiProposals, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 605 | 18.9 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/psychology.ts` | 371 | 11.4 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.4 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/screens/builder-habit/index.tsx` | 595 | 21.7 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.6 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 654 | 29.6 KB | PathScreen |
| `src/screens/plan/GoalSheet.tsx` | 429 | 18.1 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 421 | 16.0 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 741 | 29.6 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 729 | 26.8 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/profile/index.tsx` | 339 | 13.1 KB | ProfileScreen |
| `src/screens/progress/index.tsx` | 406 | 18.7 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1095 | 46.0 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 870 | 36.4 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1074 | 45.6 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 511 | 19.9 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 314 | 10.3 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 375 | 13.1 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 463 | 18.5 KB | SkillScreen |
| `src/screens/sos/index.tsx` | 348 | 12.7 KB | SosScreen |
| `src/screens/today/CoachChatSheet.tsx` | 478 | 16.7 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/index.tsx` | 647 | 24.1 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 412 | 14.6 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 772 | 28.0 KB | BridgeViewItem, CoachText, CoachView, SmartBridgeView, useCoach |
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
