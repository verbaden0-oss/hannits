# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/brain` | 4 | 261 |
| `server/bridge` | 3 | 539 |
| `server/coach` | 42 | 8270 |
| `server/mcp` | 4 | 1203 |
| `server/shared` | 5 | 428 |
| `server/telegram` | 15 | 2472 |
| `src/` | 4 | 420 |
| `src/content` | 16 | 4649 |
| `src/db` | 15 | 2936 |
| `src/design` | 37 | 3761 |
| `src/engine` | 52 | 8596 |
| `src/screens` | 131 | 22831 |
| `src/state` | 47 | 10255 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/bridge/layout.js` | 322 | 18.3 KB | buildMirror |
| `server/coach/agent-core.js` | 772 | 36.9 KB | readRecentObsidianNotes, runAgentTick |
| `server/coach/chat-snapshot-schema.js` | 310 | 12.8 KB | parseChatSnapshot, parseClinicalContext |
| `server/coach/claims.js` | 330 | 14.4 KB | sweepClaims |
| `server/coach/db.js` | 973 | 41.9 KB | openCoachDb |
| `server/coach/deepseek.js` | 470 | 17.8 KB | createDeepSeek |
| `server/coach/persona-map.js` | 332 | 14.5 KB | buildPersonaMap |
| `server/coach/personal-context.js` | 357 | 15.3 KB | createPersonalContext |
| `server/coach/prompts.js` | 307 | 50.9 KB | DISTORTION_EXERCISE_PROMPT_VERSION, KNOWLEDGE_PROMPT, MUNGER_EXERCISE_PROMPT_VERSION, PROMPT_VERSION, SYSTEM_PROMPTS, userFor |
| `server/coach/routes.js` | 484 | 19.8 KB | createCoachRoutes |
| `server/coach/routesP4-chat.js` | 656 | 28.7 KB | createCoachChatHandler |
| `server/coach/weekly-brief.js` | 306 | 13.4 KB | maybeRunWeeklyBrief |
| `server/mcp/stride-mcp.js` | 513 | 20.8 KB | STRIDE_MCP_TOOLS, createStrideMcp |
| `server/mcp/vault-index.js` | 579 | 23.4 KB | openVaultIndex |
| `server/telegram/assistant-actions.js` | 345 | 12.7 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/App.tsx` | 354 | 14.9 KB | App |
| `src/content/ru/casino.ts` | 443 | 34.4 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 866 | 60.7 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 47.2 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 35.3 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/profile.ts` | 337 | 23.2 KB | ruProfile |
| `src/content/ru/recovery.ts` | 447 | 31.9 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 521 | 26.9 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 613 | 21.1 KB | AgentDecisionInput, AgentFeedback, CoachChatMessage, CoachChatResult, CoachChatTurnParams, CoachClientEvent, CoachError, CoachFollowUp, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSettingsPatch, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, chatPayload, coachRequest, defaultCoachSettings, deleteCoachSettings, fetchAgentState, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveAgentDecision, saveCoachSettings, sendAgentFeedback, sendCoachChatTurn, sendCoachEvent, streamCoachChatTurn, updateCoachState |
| `src/db/types.ts` | 612 | 22.5 KB | BehavioralExperiment, CaseFormulation, CatalogItem, Category, CdMemoryEntry, Checkin, CheckinStatus, CoachMemoryRecord, CoachSource, CopingCard, CoreBeliefItem, GamblingPathwayId, Goal, GoalMilestone, GrcsDomainId, GsasEntry, Habit, HaltKey, IntermediateRuleItem, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PersistedProposalStatus, PersonaClaim, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, SchemaModeId, Session, Skill, SkillKind, StageKey, StageOfChange, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, TherapySession, TherapySessionMode, TherapyTurnItem, ThoughtRecord, UrgeEntry, UrgeOutcome, UrgeRecord, UrgeTriggerCategory, Weekday |
| `src/design/components/EntityTile.tsx` | 325 | 14.0 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 426 | 13.6 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 444 | 9.9 KB | AiBridgeProposal, BarrierLayerKey, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, ChatWidgetSpec, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 847 | 37.0 KB | validateAiProposals, validateChatWidgets, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 675 | 22.6 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, RecoveryPhase, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/clinicalContext.ts` | 368 | 11.6 KB | BuildClinicalContextInput, ClinicalContextV1, buildClinicalContext |
| `src/engine/coach/psychology.ts` | 372 | 11.8 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 374 | 11.3 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/engine/recovery.ts` | 323 | 14.1 KB | CumulativeResilience, PracticeTileSummary, RecoveryMilestoneKey, RecoveryProgress, RecoveryRecommendation, RecoveryRecommendationKey, SupportPlanPillars, UrgeCount, UrgePatterns, bestCleanPeriod, cleanStart, cumulativeResilience, haltAdvice, lastRelapse, practiceTileSummaries, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, sortCopingCards, sortThoughtsDesc, supportPlanPillarsCount, thoughtDates, thoughtsForFilter, topThoughtDistortion, urgePatterns |
| `src/screens/builder-habit/index.tsx` | 595 | 22.2 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.9 KB | SkillBuilderScreen |
| `src/screens/journal/JournalComposer.tsx` | 350 | 12.8 KB | JournalComposer, JournalComposerStart |
| `src/screens/path/index.tsx` | 495 | 22.5 KB | PathSections |
| `src/screens/plan/GoalSheet.tsx` | 421 | 18.0 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 540 | 19.8 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 668 | 29.1 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 748 | 29.1 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1077 | 46.9 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 872 | 37.5 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1055 | 46.2 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 513 | 20.4 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 343 | 11.8 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 349 | 12.6 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 415 | 17.4 KB | SkillScreen |
| `src/screens/today/CoachChatSheet.tsx` | 616 | 22.9 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/CoachFormulationPanel.tsx` | 319 | 13.6 KB | CoachFormulationPanel, CoachFormulationPanelProps |
| `src/screens/today/index.tsx` | 688 | 26.5 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 604 | 22.1 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 952 | 36.5 KB | BridgeViewItem, CoachProvider, CoachText, CoachView, SmartBridgeView, useCoach, useComputeCoach, useHasCoachInbox |
| `src/state/coachAi.ts` | 794 | 31.5 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 552 | 20.2 KB | MAX_COACH_MEMORY, StoredChatTurn, dropPrivateMemory, useCoachMemoryStore, withoutPrivateNotes |
| `src/state/habits.ts` | 540 | 24.4 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/nativeReminders.ts` | 433 | 15.8 KB | ACTION_TYPE_COACH, ACTION_TYPE_HABIT, ACTION_TYPE_HABIT_COUNTER, ACTION_TYPE_TASK, enableNativeNotifications, getNativeNotificationStatus, handleNativeNotificationAction, isNativeRemindersPlatform, refreshNativeNotificationStatus, registerNativeNotificationActions, reminderActionDate, resolveReminderScheduledDate, showNativeInstantNotification, syncNativeReminderSchedule, toNotification, useNativeNotificationActions, useNativeReminderSync |
| `src/state/recovery.ts` | 352 | 12.9 KB | CopingCardInput, defaultRecoveryPlan, useRecoveryStore |
| `src/state/skills.ts` | 388 | 15.9 KB | NewSessionInput, NewSkillInput, SkillEdit, isCurrentStageSession, previewPlan, useSkillStore |
| `src/state/sync.ts` | 313 | 13.7 KB | LoginOutcome, LogoutOutcome, SyncStatus, describeSyncError, syncErrorText, syncLatest, useSyncScheduler, useSyncStore |
| `src/state/therapy.ts` | 706 | 27.5 KB | OpenExperimentView, defaultFormulation, selectActiveSession, selectOpenExperiments, selectRankedCdTargets, useTherapyStore |

## Маршруты и серверные dispatch-пути

Для API/dispatch указан путь без HTTP-метода; динамически собранные пути могут не отображаться.

| Маршрут | Файл |
| --- | --- |
| `COACH /api/telegram/coach/agent/decisions` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/agent/feedback` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/agent/state` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/chat` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/claims` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/claims/themes` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/distortion-exercise` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/events` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/insights` | `server/coach/routes.js` |
| `COACH /api/telegram/coach/journal` | `server/coach/routes.js` |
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
