import type {
  GrcsDomainId,
  HaltKey,
  PracticeKey,
  UrgeOutcome,
  UrgeTriggerCategory,
  Weekday,
} from '../../../db/types'

export type BridgeDomain = 'today' | 'plan' | 'path' | 'recovery'

export type BridgeNavigateTarget =
  | '/sos'
  | '/recovery?open=thought'
  | '/recovery?open=lapse'
  | '/recovery?open=halt'
  | '/recovery?open=coping'
  | '/recovery?open=distortions'
  | '/recovery?open=casino'
  | '/recovery?open=logic'
  | '/recovery?open=safety'
  | '/plan'
  | '/path'

export type BridgeAction =
  | {
      kind: 'create_task'
      title: string
      date: string | null
      time?: string | null
      durationMin?: number | null
      priority?: 1 | 2 | 3
      goalId?: string | null
      skillId?: string | null
      practiceKey?: PracticeKey | null
      remind?: boolean
    }
  | {
      kind: 'split_task'
      taskId: string
      steps: Array<{ title: string; date: string; durationMin?: number }>
    }
  | {
      kind: 'reschedule_tasks'
      taskIds: string[]
      targetDate: string
      guiltFree?: boolean
    }
  | {
      kind: 'mark_mini'
      habitIds: string[]
    }
  | {
      kind: 'create_habit'
      title: string
      mini: string
      full: string
      anchor?: string | null
      fallback?: string | null
      time?: string | null
      goalId?: string | null
    }
  | {
      kind: 'update_habit'
      habitId: string
      patch: {
        title?: string
        anchor?: string | null
        time?: string | null
        level?: number
        fallback?: string | null
        obstacle?: string | null
        days?: Weekday[]
      }
    }
  | {
      kind: 'update_task'
      taskId: string
      patch: {
        title?: string
        date?: string | null
        time?: string | null
        durationMin?: number | null
        priority?: 1 | 2 | 3
        goalId?: string | null
      }
    }
  | {
      kind: 'update_goal'
      goalId: string
      patch: {
        title?: string
        why?: string | null
        targetDate?: string | null
      }
    }
  | {
      kind: 'create_skill'
      skillKind: 'skill' | 'hobby'
      title: string
      goal: string
      startLevel: number
      minutesPerSession: number
      days: Weekday[]
      stageWeeks: number
      goalId?: string | null
      cards: Array<{ front: string; back: string }>
    }
  | {
      kind: 'update_skill'
      skillId: string
      patch: {
        title?: string
        goal?: string
        days?: Weekday[]
        minutesPerSession?: number
        stageWeeks?: number
      }
    }
  | {
      kind: 'link_goal'
      goalId: string
      habitId?: string | null
      skillId?: string | null
    }
  | {
      kind: 'add_skill_cards'
      skillId: string
      cards: Array<{ front: string; back: string }>
    }
  | {
      kind: 'add_recovery_item'
      field: 'values' | 'barriers' | 'triggers' | 'warningSigns'
      text: string
    }
  | {
      kind: 'save_thought_record'
      situation: string
      automaticThought: string
      emotions: string
      distortions?: string[]
      grcsDomain?: GrcsDomainId | null
      evidenceFor?: string
      evidenceAgainst?: string
      balancedThought: string
      action?: string
      convictionBefore?: number
      convictionAfter?: number
    }
  | {
      kind: 'log_urge'
      urge: string
      intensity: number
      intensityAfter?: number | null
      emotion?: string | null
      triggerCategory?: UrgeTriggerCategory | null
      haltFlags?: HaltKey[]
      copingUsed?: string | null
      outcome?: UrgeOutcome | null
    }
  | {
      kind: 'save_lapse_review'
      date?: string | null
      whatHappened: string
      triggers: string[]
      thoughts: string[]
      feelings: string[]
      whatHelped?: string[]
      nextTime: string
      chain?: string[]
      breakPoint?: string
      episodeType?: 'slip' | 'binge'
    }
  | {
      kind: 'upsert_belief'
      beliefKind: 'core' | 'rule'
      statement: string
      reframe?: string | null
      convictionPct?: number
    }
  | {
      kind: 'create_experiment'
      hypothesis: string
      action: string
      predictedOutcome: string
      predictedAnxiety: number
      taskDate?: string | null
    }
  | {
      kind: 'update_coping_card'
      cardId: string
      patch: {
        title?: string
        trigger?: string
        thought?: string
        action?: string
      }
    }
  | {
      kind: 'create_goal_plan'
      title: string
      why?: string | null
      targetDate?: string | null
      milestones?: string[]
      tasks: Array<{
        title: string
        date: string | null
        time?: string | null
        durationMin?: number | null
        priority?: 1 | 2 | 3
      }>
    }
  | {
      kind: 'create_coping_card'
      title: string
      trigger: string
      thought: string
      action: string
      color?: string
      icon?: string
    }
  | {
      kind: 'navigate'
      to: BridgeNavigateTarget
    }

/** Deterministic offline proposal descriptor rendered via src/content/ru.ts. */
export type BridgeCandidate =
  | {
      id: string
      domain: 'today'
      priority: number
      reasonKind: 'gentleDay'
      openHabitsCount: number
      nonUrgentTasksCount: number
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'riskShield'
      riskHour: number
      shieldTime: string
      skillTitle: string | null
      action: BridgeAction
    }
  | {
      id: string
      domain: 'plan'
      priority: number
      reasonKind: 'stuckTask'
      taskId: string
      taskTitle: string
      postponedCount: number
      /** Opens chat pre-seeded with split request when AI available, or reschedules locally. */
      chatPromptKind: 'splitTask'
      action: BridgeAction
    }
  | {
      id: string
      domain: 'today'
      priority: number
      reasonKind: 'simplifyHabit'
      habitTitle: string
      miniRate: number
      action: BridgeAction
    }
  | {
      id: string
      domain: 'path'
      priority: number
      reasonKind: 'orphanGoalMilestone'
      goalTitle: string
      milestoneTitle: string
      action: BridgeAction
    }
  | {
      id: string
      domain: 'path'
      priority: number
      reasonKind: 'orphanGoalHabit'
      goalId: string
      goalTitle: string
      chatPromptKind: 'habitForGoal'
      action: BridgeAction
    }
  | {
      id: string
      domain: 'today'
      priority: number
      reasonKind: 'pairAnchor'
      anchorTitle: string
      targetTitle: string
      ratePct: number
      action: BridgeAction
    }
  | {
      id: string
      domain: 'today'
      priority: number
      reasonKind: 'timeDrift'
      habitTitle: string
      oldTime: string
      newTime: string
      action: BridgeAction
    }
  | {
      id: string
      domain: 'path'
      priority: number
      reasonKind: 'skillCards'
      skillId: string
      skillTitle: string
      lastFocus: string | null
      chatPromptKind: 'skillCards'
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'suggestCopingCard'
      chatPromptKind: 'makeCopingCard'
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'therapyCasino'
      daysAgo: number | null
      hasUrgeSignal: boolean
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'therapyDistortions'
      daysAgo: number | null
      topDistortionId: string | null
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'therapyThought'
      daysAgo: number | null
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'therapyHalt'
      daysAgo: number | null
      action: BridgeAction
    }
  | {
      id: string
      domain: 'recovery'
      priority: number
      reasonKind: 'therapyLogic'
      daysAgo: number | null
      action: BridgeAction
    }

export interface AiBridgeProposal {
  id: string
  domain: BridgeDomain
  title: string
  ctaLabel: string
  action: BridgeAction
}

export type BarrierLayerKey =
  | 'self_exclusion'
  | 'blocker_app'
  | 'bank_limit'
  | 'trusted_contact'
  | 'promo_unsubscribe'

export type ChatWidgetSpec =
  | {
      kind: 'reframe_slider'
      situation: string
      automaticThought: string
      emotions: string
      grcsDomain: GrcsDomainId
      distortions: string[]
      balancedThought: string
      action: string
      initialConviction: number
    }
  | {
      kind: 'rng_simulator'
      beliefTested: string
      rtpPct: number
    }
  | {
      kind: 'urge_wave'
      trigger: string
      initialIntensity: number
    }
  | {
      kind: 'barrier_checklist'
      contextNote: string
      recommended: BarrierLayerKey[]
    }
  | {
      kind: 'decision_matrix'
      title: string
      options: Array<{ label: string; upside: string; risk: string }>
      premortem: string
      expectedOutcome: string
      reviewDays: 14 | 30
    }

export type ChatChipKind =
  | 'lightenDay'
  | 'splitStuckTask'
  | 'protectEvening'
  | 'habitForGoal'
  | 'skillCards'
  | 'anchorRoutine'
  | 'reviewDay'
  | 'planGoal'
  | 'makeCopingCard'
  | 'analyzeThought'
  | 'cbtTherapyPlan'
  | 'antiCasinoDrill'
  | 'trainDistortions'
  | 'surfUrgeNow'
  | 'unpackTrigger'
  | 'challengeBelief'
  | 'reviewLapseChain'

export interface DailyBridgesResult {
  primary: BridgeCandidate | null
  inbox: BridgeCandidate[]
  chips: ChatChipKind[]
}
