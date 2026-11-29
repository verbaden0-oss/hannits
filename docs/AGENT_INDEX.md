# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/coach` | 21 | 3649 |
| `server/telegram` | 15 | 2314 |
| `src/` | 4 | 340 |
| `src/content` | 14 | 4093 |
| `src/db` | 13 | 2346 |
| `src/design` | 29 | 2852 |
| `src/engine` | 45 | 7843 |
| `src/screens` | 92 | 19931 |
| `src/state` | 34 | 7269 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/coach/chat-snapshot-schema.js` | 453 | 20.8 KB | parseChatSnapshot, parseClinicalContext |
| `server/coach/deepseek.js` | 320 | 11.2 KB | createDeepSeek |
| `server/coach/routesP4-chat.js` | 554 | 21.9 KB | createCoachChatHandler |
| `server/telegram/assistant-actions.js` | 345 | 12.7 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/content/ru/casino.ts` | 443 | 34.4 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 750 | 51.5 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 47.2 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 35.3 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 411 | 29.8 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 407 | 20.7 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 449 | 13.4 KB | CoachChatMessage, CoachChatResult, CoachChatTurnParams, CoachClientEvent, CoachError, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, coachRequest, deleteCoachSettings, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveCoachSettings, sendCoachChatTurn, sendCoachEvent, streamCoachChatTurn, updateCoachState |
| `src/db/types.ts` | 554 | 20.5 KB | BehavioralExperiment, CaseFormulation, CatalogItem, Category, CdMemoryEntry, Checkin, CheckinStatus, CoachMemoryRecord, CopingCard, CoreBeliefItem, GamblingPathwayId, Goal, GoalMilestone, GrcsDomainId, GsasEntry, Habit, HaltKey, IntermediateRuleItem, LapseReview, PersistedProposalStatus, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, SchemaModeId, Session, Skill, SkillKind, StageKey, StageOfChange, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, TherapySession, TherapySessionMode, TherapyTurnItem, ThoughtRecord, UrgeEntry, UrgeOutcome, UrgeRecord, UrgeTriggerCategory, Weekday |
| `src/design/components/EntityTile.tsx` | 310 | 13.1 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 426 | 13.6 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 424 | 9.4 KB | AiBridgeProposal, BarrierLayerKey, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, ChatWidgetSpec, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 816 | 34.4 KB | validateAiProposals, validateChatWidgets, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 652 | 21.6 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, RecoveryPhase, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/clinicalContext.ts` | 368 | 11.2 KB | BuildClinicalContextInput, ClinicalContextV1, buildClinicalContext |
| `src/engine/coach/psychology.ts` | 371 | 11.7 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.8 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/engine/recovery.ts` | 328 | 14.1 KB | CumulativeResilience, PracticeTileSummary, RecoveryMilestoneKey, RecoveryProgress, RecoveryRecommendation, RecoveryRecommendationKey, SupportPlanPillars, UrgeCount, UrgePatterns, bestCleanPeriod, cleanStart, cumulativeResilience, haltAdvice, lastRelapse, practiceTileSummaries, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, sortCopingCards, sortThoughtsDesc, supportPlanPillarsCount, thoughtDates, thoughtsForFilter, topThoughtDistortion, urgePatterns |
| `src/screens/builder-habit/index.tsx` | 595 | 22.3 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.9 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 654 | 30.2 KB | PathScreen |
| `src/screens/plan/GoalSheet.tsx` | 429 | 18.6 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 421 | 16.4 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 741 | 30.3 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 729 | 27.5 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/profile/index.tsx` | 339 | 13.4 KB | ProfileScreen |
| `src/screens/progress/index.tsx` | 406 | 19.1 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1098 | 47.3 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 874 | 37.6 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1074 | 46.6 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 470 | 18.6 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 343 | 11.8 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 375 | 13.4 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 463 | 19.0 KB | SkillScreen |
| `src/screens/sos/index.tsx` | 348 | 13.0 KB | SosScreen |
| `src/screens/today/CoachChatSheet.tsx` | 651 | 23.0 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/CoachFormulationPanel.tsx` | 327 | 13.4 KB | CoachFormulationPanel, CoachFormulationPanelProps |
| `src/screens/today/index.tsx` | 647 | 24.7 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 573 | 20.9 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 829 | 30.6 KB | BridgeViewItem, CoachText, CoachView, SmartBridgeView, useCoach |
| `src/state/coachAi.ts` | 710 | 25.0 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 523 | 18.7 KB | MAX_COACH_MEMORY, StoredChatTurn, useCoachMemoryStore |
| `src/state/habits.ts` | 445 | 20.0 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/skills.ts` | 352 | 14.2 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |
| `src/state/therapy.ts` | 650 | 22.9 KB | OpenExperimentView, defaultFormulation, selectActiveSession, selectOpenExperiments, selectRankedCdTargets, useTherapyStore |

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
