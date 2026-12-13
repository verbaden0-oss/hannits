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
| `src/content` | 16 | 4526 |
| `src/db` | 15 | 2834 |
| `src/design` | 32 | 3173 |
| `src/engine` | 52 | 8504 |
| `src/screens` | 110 | 21891 |
| `src/state` | 45 | 9282 |

## Крупные модули

Показаны файлы больше 300 строк; сначала читай только нужные экспорты и сигнатуры.

| Файл | Строк | Размер | Экспорты |
| --- | ---: | ---: | --- |
| `server/bridge/layout.js` | 307 | 17.8 KB | buildMirror |
| `server/coach/agent-core.js` | 772 | 36.9 KB | readRecentObsidianNotes, runAgentTick |
| `server/coach/chat-snapshot-schema.js` | 310 | 12.8 KB | parseChatSnapshot, parseClinicalContext |
| `server/coach/claims.js` | 330 | 14.4 KB | sweepClaims |
| `server/coach/db.js` | 973 | 41.9 KB | openCoachDb |
| `server/coach/deepseek.js` | 470 | 17.8 KB | createDeepSeek |
| `server/coach/persona-map.js` | 332 | 14.5 KB | buildPersonaMap |
| `server/coach/personal-context.js` | 357 | 15.3 KB | createPersonalContext |
| `server/coach/prompts.js` | 307 | 50.9 KB | DISTORTION_EXERCISE_PROMPT_VERSION, KNOWLEDGE_PROMPT, MUNGER_EXERCISE_PROMPT_VERSION, PROMPT_VERSION, SYSTEM_PROMPTS, userFor |
| `server/coach/routes.js` | 484 | 19.8 KB | createCoachRoutes |
| `server/coach/routesP4-chat.js` | 653 | 28.6 KB | createCoachChatHandler |
| `server/coach/weekly-brief.js` | 306 | 13.4 KB | maybeRunWeeklyBrief |
| `server/mcp/stride-mcp.js` | 460 | 18.8 KB | STRIDE_MCP_TOOLS, createStrideMcp |
| `server/mcp/vault-index.js` | 560 | 22.6 KB | openVaultIndex |
| `server/telegram/assistant-actions.js` | 345 | 12.7 KB | applyTelegramCoachAction, undoTelegramCoachAction |
| `src/App.tsx` | 301 | 13.4 KB | App |
| `src/content/ru/casino.ts` | 443 | 34.4 KB | CasinoBridgeStepCopy, CasinoDrillCopy, CasinoTrapCopy, ReframeBeliefCopy, TapeStageCopy, ruCasino |
| `src/content/ru/coach-ai.ts` | 854 | 59.9 KB | ruCoachAi |
| `src/content/ru/logic.ts` | 614 | 47.2 KB | LogicConceptCopy, LogicDeductionCaseCopy, LogicFallacyDrillCopy, LogicRazorItemCopy, LogicSchemaCopy, LogicSchemaSideCopy, ruLogic |
| `src/content/ru/munger.ts` | 456 | 35.3 KB | CbtReframeExerciseCopy, LollapaloozaCaseCopy, ruMunger |
| `src/content/ru/recovery.ts` | 423 | 30.6 KB | recoveryStrings, ruRecovery |
| `src/db/backup.ts` | 445 | 22.6 KB | Backup, BackupError, BackupErrorCode, exportBackup, importBackup, isValidRecord, persistStorage, validateBackup |
| `src/db/coach.ts` | 609 | 21.0 KB | AgentDecisionInput, AgentFeedback, CoachChatMessage, CoachChatResult, CoachChatTurnParams, CoachClientEvent, CoachError, CoachFollowUp, CoachInsightsResult, CoachLapseInput, CoachLapseResult, CoachLineResult, CoachMonthlyResult, CoachSettings, CoachSettingsPatch, CoachSuggestHabitsResult, CoachThoughtPayload, CoachThoughtResult, SuggestedHabitDraft, chatPayload, coachRequest, defaultCoachSettings, deleteCoachSettings, fetchAgentState, fetchCoachDistortionExercise, fetchCoachInsights, fetchCoachLapseAnalysis, fetchCoachLine, fetchCoachMonthly, fetchCoachThought, fetchHabitSuggestions, getCoachSettings, saveAgentDecision, saveCoachSettings, sendAgentFeedback, sendCoachChatTurn, sendCoachEvent, streamCoachChatTurn, updateCoachState |
| `src/db/types.ts` | 608 | 22.2 KB | BehavioralExperiment, CaseFormulation, CatalogItem, Category, CdMemoryEntry, Checkin, CheckinStatus, CoachMemoryRecord, CoachSource, CopingCard, CoreBeliefItem, GamblingPathwayId, Goal, GoalMilestone, GrcsDomainId, GsasEntry, Habit, HaltKey, IntermediateRuleItem, LapseReview, MotivationFollowUp, MotivationInterviewSession, MotivationNextStep, PersistedProposalStatus, PersonaClaim, PlanStage, PracticeKey, Profile, ProfileSettings, RecoveryPlan, RecoveryPracticeEvent, Reflection, RepCard, SchemaModeId, Session, Skill, SkillKind, StageKey, StageOfChange, SupportContact, Task, TaskRepeat, TaskStatus, ThemeSetting, TherapySession, TherapySessionMode, TherapyTurnItem, ThoughtRecord, UrgeEntry, UrgeOutcome, UrgeRecord, UrgeTriggerCategory, Weekday |
| `src/design/components/EntityTile.tsx` | 318 | 13.6 KB | EntityAdvice, EntityAdviceRequestResult, EntityTile, EntityTileProps |
| `src/engine/coach/bridges/select.ts` | 426 | 13.6 KB | selectChatChips, selectDailyBridges |
| `src/engine/coach/bridges/types.ts` | 444 | 9.9 KB | AiBridgeProposal, BarrierLayerKey, BridgeAction, BridgeCandidate, BridgeDomain, BridgeNavigateTarget, ChatChipKind, ChatWidgetSpec, DailyBridgesResult |
| `src/engine/coach/bridges/validate.ts` | 847 | 37.0 KB | validateAiProposals, validateChatWidgets, validateMemoryNote, validateMemoryUpdates |
| `src/engine/coach/chatContext.ts` | 654 | 21.8 KB | AutoMemoryFact, ChatSnapshotInput, ChatSnapshotV2, CoachMemoryAction, CoachMemoryCategory, CoachMemoryItem, CoachMemoryUpdate, RecoveryPhase, SnapshotGoal, SnapshotHabit, SnapshotSkill, SnapshotTask, buildChatSnapshot, deriveAutoMemoryFacts |
| `src/engine/coach/clinicalContext.ts` | 368 | 11.6 KB | BuildClinicalContextInput, ClinicalContextV1, buildClinicalContext |
| `src/engine/coach/psychology.ts` | 371 | 11.7 KB | PracticeCadence, PsychContradictionKind, PsychTacticKind, PsychologyDigest, PsychologyFactSeed, PsychologyInput, TherapyPracticeKey, analyzePsychology |
| `src/engine/coach/weekly.ts` | 365 | 10.8 KB | WeeklyBriefInput, WeeklyBriefRecovery, WeeklyBriefV1, WeeklyHabitStat, WeeklyInsightCard, buildWeeklyBrief, extractBriefNumbers, formatIsoWeek, getInsightTargetWeek, validateWeeklyInsights |
| `src/engine/recovery.ts` | 328 | 14.1 KB | CumulativeResilience, PracticeTileSummary, RecoveryMilestoneKey, RecoveryProgress, RecoveryRecommendation, RecoveryRecommendationKey, SupportPlanPillars, UrgeCount, UrgePatterns, bestCleanPeriod, cleanStart, cumulativeResilience, haltAdvice, lastRelapse, practiceTileSummaries, recentHighUrges, recoveryProgress, recoveryRecommendation, savedMoney, sobrietyDays, sortCopingCards, sortThoughtsDesc, supportPlanPillarsCount, thoughtDates, thoughtsForFilter, topThoughtDistortion, urgePatterns |
| `src/screens/builder-habit/index.tsx` | 595 | 22.3 KB | HabitBuilderScreen |
| `src/screens/builder-skill/index.tsx` | 310 | 11.9 KB | SkillBuilderScreen |
| `src/screens/path/index.tsx` | 493 | 22.3 KB | PathSections |
| `src/screens/plan/GoalSheet.tsx` | 429 | 18.6 KB | GoalForm, GoalFormProps, GoalSheet, GoalSheetProps |
| `src/screens/plan/TaskSheet.tsx` | 421 | 16.4 KB | TaskForm, TaskFormProps, TaskSheet, TaskSheetProps |
| `src/screens/plan/index.tsx` | 729 | 30.4 KB | PlanScreen |
| `src/screens/profile/ProfileSettingsSheet.tsx` | 696 | 27.0 KB | ProfileSettingsSheet, ProfileSettingsSheetProps, SettingsSectionId |
| `src/screens/progress/index.tsx` | 408 | 19.2 KB | ProgressScreen |
| `src/screens/recovery/CasinoDeconstructorSheet.tsx` | 1098 | 47.3 KB | CasinoDeconstructorSheet, CasinoDeconstructorSheetProps |
| `src/screens/recovery/CognitiveDistortionsSheet.tsx` | 874 | 37.6 KB | CognitiveDistortionsSheet, CognitiveDistortionsSheetProps, GeneratedMungerExample, MungerQuizQuestion, MungerTendencyId, MungerTrainingItem |
| `src/screens/recovery/LogicTrainerSheet.tsx` | 1074 | 46.6 KB | LogicTrainerSheet, LogicTrainerSheetProps |
| `src/screens/recovery/RecoveryScreen.tsx` | 527 | 20.9 KB | RecoveryScreen |
| `src/screens/recovery/ThoughtRecordSheet.tsx` | 343 | 11.8 KB | ThoughtRecordSheet, ThoughtRecordSheetProps |
| `src/screens/session/index.tsx` | 349 | 12.6 KB | SessionScreen |
| `src/screens/skills/SkillScreen.tsx` | 463 | 19.0 KB | SkillScreen |
| `src/screens/sos/index.tsx` | 335 | 12.7 KB | SosScreen |
| `src/screens/today/CoachChatSheet.tsx` | 623 | 22.9 KB | CoachChatPanel, CoachChatPanelProps, CoachChatSheet, CoachChatSheetProps |
| `src/screens/today/CoachFormulationPanel.tsx` | 327 | 13.7 KB | CoachFormulationPanel, CoachFormulationPanelProps |
| `src/screens/today/index.tsx` | 684 | 26.1 KB | TodayScreen |
| `src/state/bridgeExecutor.ts` | 604 | 22.1 KB | BridgeCreatedTarget, BridgeExecutionResult, executeBridgeAction |
| `src/state/coach.ts` | 951 | 36.4 KB | BridgeViewItem, CoachProvider, CoachText, CoachView, SmartBridgeView, useCoach, useComputeCoach, useHasCoachInbox |
| `src/state/coachAi.ts` | 794 | 31.4 KB | CachedCoachLine, CachedMonthlySummary, CachedWeeklyInsights, CoachSlot, LastCoachImpression, LeverOutcomeMap, LeverOutcomeStat, THOUGHT_CONSENT_KEY, acceptThoughtConsent, formatAiName, getSlot, hasThoughtConsent, useCoachAiStore |
| `src/state/coachMemory.ts` | 552 | 20.2 KB | MAX_COACH_MEMORY, StoredChatTurn, dropPrivateMemory, useCoachMemoryStore, withoutPrivateNotes |
| `src/state/habits.ts` | 506 | 23.0 KB | NewCustomHabit, afterCheckin, checkinId, useHabitStore |
| `src/state/recovery.ts` | 352 | 12.9 KB | CopingCardInput, defaultRecoveryPlan, useRecoveryStore |
| `src/state/skills.ts` | 352 | 14.2 KB | NewSessionInput, NewSkillInput, SkillEdit, previewPlan, useSkillStore |
| `src/state/sync.ts` | 301 | 13.2 KB | LoginOutcome, LogoutOutcome, SyncStatus, describeSyncError, syncErrorText, syncLatest, useSyncScheduler, useSyncStore |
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
