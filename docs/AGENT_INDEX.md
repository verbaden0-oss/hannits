# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/coach` | 21 | 3658 |
| `server/telegram` | 15 | 2314 |
| `src/` | 4 | 340 |
| `src/content` | 15 | 4243 |
| `src/db` | 13 | 2411 |
| `src/design` | 29 | 2852 |
| `src/engine` | 46 | 7886 |
| `src/screens` | 97 | 20733 |
| `src/state` | 34 | 7348 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/coach/chat-snapshot-schema.js` | 453 | 20.4 KB | parseChatSnapshot, parseClinicalContext |
| `server/coach/deepseek.js` | 320 | 10.9 KB | createDeepSeek |
| `server/coach/routesP4-chat.js` | 555 | 21.9 KB | createCoachChatHandler |
| `server/telegram/assistant-actions.js` | 345 | 12.4 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/content/ru/casino.ts` | 443 | 34.0 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 750 | 50.8 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 46.6 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 34.8 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 411 | 29.4 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 442 | 22.0 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 449 | 12.9 KB | CoachChatMessage, CoachChatResult, CoachChatTurnParams, CoachClientEvent, CoachError, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, coachRequest, deleteCoachSettings, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveCoachSettings, sendCoachChatTurn, sendCoachEvent, streamCoachChatTurn, updateCoachState |
| `src/db/types.ts` | 584 | 20.9 KB | BehavioralExperiment, CaseFormulation, CatalogItem, Category, CdMemoryEntry, Checkin, CheckinStatus, CoachMemoryRecord, CopingCard, CoreBeliefItem, GamblingPathwayId, Goal, GoalMilestone, GrcsDomainId, GsasEntry, Habit, HaltKey, IntermediateRuleItem, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PersistedProposalStatus, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, SchemaModeId, Session, Skill, SkillKind, StageKey, StageOfChange, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, TherapySession, TherapySessionMode, TherapyTurnItem, ThoughtRecord, UrgeEntry, UrgeOutcome, UrgeRecord, UrgeTriggerCategory, Weekday |
| `src/design/components/EntityTile.tsx` | 310 | 12.8 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 426 | 13.2 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 424 | 9.0 KB | AiBridgeProposal, BarrierLayerKey, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, ChatWidgetSpec, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 816 | 33.6 KB | validateAiProposals, validateChatWidgets, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 652 | 21.0 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, RecoveryPhase, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/clinicalContext.ts` | 368 | 11.2 KB | BuildClinicalContextInput, ClinicalContextV1, buildClinicalContext |
| `src/engine/coach/psychology.ts` | 371 | 11.4 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.4 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/engine/recovery.ts` | 328 | 13.8 KB | CumulativeResilience, PracticeTileSummary, RecoveryMilestoneKey, RecoveryProgress, RecoveryRecommendation, RecoveryRecommendationKey, SupportPlanPillars, UrgeCount, UrgePatterns, bestCleanPeriod, cleanStart, cumulativeResilience, haltAdvice, lastRelapse, practiceTileSummaries, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, sortCopingCards, sortThoughtsDesc, supportPlanPillarsCount, thoughtDates, thoughtsForFilter, topThoughtDistortion, urgePatterns |
| `src/screens/builder-habit/index.tsx` | 595 | 21.7 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.6 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 654 | 29.6 KB | PathScreen |
| `src/screens/plan/GoalSheet.tsx` | 429 | 18.1 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 421 | 16.0 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 741 | 29.6 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 729 | 26.8 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/profile/index.tsx` | 339 | 13.1 KB | ProfileScreen |
| `src/screens/progress/index.tsx` | 406 | 18.7 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1098 | 46.3 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 874 | 36.7 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1074 | 45.6 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 512 | 19.9 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 343 | 11.5 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 375 | 13.1 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 463 | 18.5 KB | SkillScreen |
| `src/screens/sos/index.tsx` | 348 | 12.7 KB | SosScreen |
| `src/screens/today/CoachChatSheet.tsx` | 651 | 23.0 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/CoachFormulationPanel.tsx` | 327 | 13.4 KB | CoachFormulationPanel, CoachFormulationPanelProps |
| `src/screens/today/index.tsx` | 647 | 24.1 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 573 | 20.4 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 829 | 29.7 KB | BridgeViewItem, CoachText, CoachView, SmartBridgeView, useCoach |
| `src/state/coachAi.ts` | 710 | 24.3 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 523 | 18.2 KB | MAX_COACH_MEMORY, StoredChatTurn, useCoachMemoryStore |
| `src/state/habits.ts` | 445 | 19.6 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/recovery.ts` | 333 | 11.4 KB | CopingCardInput, defaultRecoveryPlan, useRecoveryStore |
| `src/state/skills.ts` | 352 | 13.8 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |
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
