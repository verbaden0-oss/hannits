# Индекс исходников Stride

<!-- Сгенерировано scripts/dev_tools/gen_agent_map.ts; не редактировать вручную. -->
Исходники только читаются; индекс содержит метаданные, экспорты крупных модулей и статические серверные маршруты.

## Области

| Область | Файлов | Строк кода |
| --- | ---: | ---: |
| `server/brain` | 4 | 247 |
| `server/bridge` | 3 | 492 |
| `server/coach` | 42 | 8267 |
| `server/mcp` | 4 | 1123 |
| `server/shared` | 5 | 420 |
| `server/telegram` | 15 | 2472 |
| `src/` | 4 | 367 |
| `src/content` | 16 | 4536 |
| `src/db` | 15 | 2834 |
| `src/design` | 33 | 3319 |
| `src/engine` | 52 | 8504 |
| `src/screens` | 110 | 21930 |
| `src/state` | 45 | 9282 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/bridge/layout.js` | 307 | 17.5 KB | buildMirror |
| `server/coach/agent-core.js` | 772 | 36.2 KB | readRecentObsidianNotes, runAgentTick |
| `server/coach/chat-snapshot-schema.js` | 310 | 12.5 KB | parseChatSnapshot, parseClinicalContext |
| `server/coach/claims.js` | 330 | 14.1 KB | sweepClaims |
| `server/coach/db.js` | 973 | 41.0 KB | openCoachDb |
| `server/coach/deepseek.js` | 470 | 17.4 KB | createDeepSeek |
| `server/coach/persona-map.js` | 332 | 14.1 KB | buildPersonaMap |
| `server/coach/personal-context.js` | 357 | 15.0 KB | createPersonalContext |
| `server/coach/prompts.js` | 307 | 50.6 KB | DISTORTION_EXERCISE_PROMPT_VERSION, KNOWLEDGE_PROMPT, MUNGER_EXERCISE_PROMPT_VERSION, PROMPT_VERSION, SYSTEM_PROMPTS, userFor |
| `server/coach/routes.js` | 484 | 19.3 KB | createCoachRoutes |
| `server/coach/routesP4-chat.js` | 653 | 28.0 KB | createCoachChatHandler |
| `server/coach/weekly-brief.js` | 306 | 13.1 KB | maybeRunWeeklyBrief |
| `server/mcp/stride-mcp.js` | 460 | 18.4 KB | STRIDE_MCP_TOOLS, createStrideMcp |
| `server/mcp/vault-index.js` | 560 | 22.1 KB | openVaultIndex |
| `server/telegram/assistant-actions.js` | 345 | 12.4 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/App.tsx` | 301 | 13.1 KB | App |
| `src/content/ru/casino.ts` | 443 | 34.0 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 854 | 59.0 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 46.6 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 34.8 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 423 | 30.2 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 445 | 22.2 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 609 | 20.4 KB | AgentDecisionInput, AgentFeedback, CoachChatMessage, CoachChatResult, CoachChatTurnParams, CoachClientEvent, CoachError, CoachFollowUp, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSettingsPatch, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, chatPayload, coachRequest, defaultCoachSettings, deleteCoachSettings, fetchAgentState, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveAgentDecision, saveCoachSettings, sendAgentFeedback, sendCoachChatTurn, sendCoachEvent, streamCoachChatTurn, updateCoachState |
| `src/db/types.ts` | 608 | 21.6 KB | BehavioralExperiment, CaseFormulation, CatalogItem, Category, CdMemoryEntry, Checkin, CheckinStatus, CoachMemoryRecord, CoachSource, CopingCard, CoreBeliefItem, GamblingPathwayId, Goal, GoalMilestone, GrcsDomainId, GsasEntry, Habit, HaltKey, IntermediateRuleItem, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PersistedProposalStatus, PersonaClaim, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, SchemaModeId, Session, Skill, SkillKind, StageKey, StageOfChange, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, TherapySession, TherapySessionMode, TherapyTurnItem, ThoughtRecord, UrgeEntry, UrgeOutcome, UrgeRecord, UrgeTriggerCategory, Weekday |
| `src/design/components/EntityTile.tsx` | 318 | 13.3 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 426 | 13.2 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 444 | 9.5 KB | AiBridgeProposal, BarrierLayerKey, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, ChatWidgetSpec, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 847 | 36.1 KB | validateAiProposals, validateChatWidgets, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 654 | 21.1 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, RecoveryPhase, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/clinicalContext.ts` | 368 | 11.2 KB | BuildClinicalContextInput, ClinicalContextV1, buildClinicalContext |
| `src/engine/coach/psychology.ts` | 371 | 11.4 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.4 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/engine/recovery.ts` | 328 | 13.8 KB | CumulativeResilience, PracticeTileSummary, RecoveryMilestoneKey, RecoveryProgress, RecoveryRecommendation, RecoveryRecommendationKey, SupportPlanPillars, UrgeCount, UrgePatterns, bestCleanPeriod, cleanStart, cumulativeResilience, haltAdvice, lastRelapse, practiceTileSummaries, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, sortCopingCards, sortThoughtsDesc, supportPlanPillarsCount, thoughtDates, thoughtsForFilter, topThoughtDistortion, urgePatterns |
| `src/screens/builder-habit/index.tsx` | 595 | 21.6 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.6 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 493 | 21.9 KB | PathSections |
| `src/screens/plan/GoalSheet.tsx` | 429 | 18.1 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 421 | 15.9 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 729 | 29.7 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 696 | 26.3 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/progress/index.tsx` | 413 | 18.9 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1098 | 46.3 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 874 | 36.7 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1074 | 45.5 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 527 | 20.4 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 343 | 11.5 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 349 | 12.3 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 463 | 18.5 KB | SkillScreen |
| `src/screens/sos/index.tsx` | 335 | 12.4 KB | SosScreen |
| `src/screens/today/CoachChatSheet.tsx` | 623 | 22.4 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/CoachFormulationPanel.tsx` | 327 | 13.4 KB | CoachFormulationPanel, CoachFormulationPanelProps |
| `src/screens/today/index.tsx` | 643 | 23.9 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 604 | 21.5 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 951 | 35.5 KB | BridgeViewItem, CoachProvider, CoachText, CoachView, SmartBridgeView, useCoach, useComputeCoach, useHasCoachInbox |
| `src/state/coachAi.ts` | 794 | 30.6 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 552 | 19.7 KB | MAX_COACH_MEMORY, StoredChatTurn, dropPrivateMemory, useCoachMemoryStore, withoutPrivateNotes |
| `src/state/habits.ts` | 506 | 22.5 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/recovery.ts` | 352 | 12.6 KB | CopingCardInput, defaultRecoveryPlan, useRecoveryStore |
| `src/state/skills.ts` | 352 | 13.8 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |
| `src/state/sync.ts` | 301 | 12.9 KB | LoginOutcome, LogoutOutcome, SyncStatus, describeSyncError, syncErrorText, syncLatest, useSyncScheduler, useSyncStore |
| `src/state/therapy.ts` | 706 | 26.8 KB | OpenExperimentView, defaultFormulation, selectActiveSession, selectOpenExperiments, selectRankedCdTargets, useTherapyStore |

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
