import { addDays } from '../../dates'
import type { ChatSnapshotV2 } from '../chatContext'
import type { HabitPair } from '../friction'
import type { BridgeCandidate, ChatChipKind, DailyBridgesResult } from './types'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function circularHourDiff(a: number, b: number): number {
  const diff = Math.abs(a - b)
  return Math.min(diff, 24 - diff)
}

/**
 * Select the single best proactive proposal of the day, inbox queue (<= 2), and quick chat chips (<= 3).
 * Safety invariant: afterLapse, overload, or high urge (>=7) suppress all productivity/optimization proposals.
 */
export function selectDailyBridges(params: {
  snapshot: ChatSnapshotV2
  pairs: readonly HabitPair[]
  highUrgeToday?: boolean
  dismissedIds?: ReadonlySet<string>
  appliedIds?: ReadonlySet<string>
  shieldDefaultTitle: string
  pairAnchorText: (anchorTitle: string) => string
}): DailyBridgesResult {
  const { snapshot, pairs, highUrgeToday = false, dismissedIds = new Set(), appliedIds = new Set() } = params
  const todayStr = snapshot.now.date
  const tomorrowStr = addDays(todayStr, 1)
  const isSafetyMode =
    snapshot.now.pacing === 'afterLapse' || snapshot.now.pacing === 'overload' || highUrgeToday

  const openHabits = snapshot.habits.filter((h) => h.openToday)
  const todayOpenTasks = snapshot.tasks.filter((t) => t.date !== null && t.date <= todayStr)
  const nonUrgentTasks = todayOpenTasks.filter((t) => t.priority > 1)
  const recentLowMood = snapshot.mood7d.some((m) => m.date >= addDays(todayStr, -1) && m.mood <= 2)

  const candidates: BridgeCandidate[] = []

  // Tier 0 (Safety / Gentle Day)
  if (isSafetyMode || recentLowMood) {
    if (nonUrgentTasks.length > 0) {
      candidates.push({
        id: `gentle_tasks:${todayStr}`,
        domain: 'today',
        priority: isSafetyMode ? 100 : 82,
        reasonKind: 'gentleDay',
        openHabitsCount: openHabits.length,
        nonUrgentTasksCount: nonUrgentTasks.length,
        action: {
          kind: 'reschedule_tasks',
          taskIds: nonUrgentTasks.map((t) => t.id),
          targetDate: tomorrowStr,
          guiltFree: true,
        },
      })
    } else if (openHabits.length > 0) {
      candidates.push({
        id: `gentle_mini:${todayStr}`,
        domain: 'today',
        priority: isSafetyMode ? 100 : 82,
        reasonKind: 'gentleDay',
        openHabitsCount: openHabits.length,
        nonUrgentTasksCount: 0,
        action: {
          kind: 'mark_mini',
          habitIds: openHabits.slice(0, 3).map((h) => h.id),
        },
      })
    }
  }

  // Tier 1 (Risk Window Shield) — allowed even in safety mode!
  if (
    snapshot.recoveryMeta.enabled &&
    snapshot.recoveryMeta.riskWindowHourToday !== null &&
    snapshot.recoveryMeta.hasRiskWindowGap
  ) {
    const riskH = snapshot.recoveryMeta.riskWindowHourToday
    const shieldMin = Math.max(0, riskH * 60 - 15)
    const shieldTime = `${pad2(Math.floor(shieldMin / 60))}:${pad2(shieldMin % 60)}`
    const topSkill = snapshot.skills[0] ?? null
    candidates.push({
      id: `shield:${todayStr}:${riskH}`,
      domain: 'recovery',
      priority: 90,
      reasonKind: 'riskShield',
      riskHour: riskH,
      shieldTime,
      skillTitle: topSkill ? topSkill.title : null,
      action: {
        kind: 'create_task',
        title: topSkill ? topSkill.title : params.shieldDefaultTitle,
        date: todayStr,
        time: shieldTime,
        durationMin: topSkill ? Math.min(20, topSkill.minutes) : 15,
        priority: 1,
        skillId: topSkill ? topSkill.id : null,
        practiceKey: topSkill ? null : 'halt',
        remind: true,
      },
    })
  }

  // Tier 1b (Coping card suggestion when urge/distortions recorded and zero cards exist)
  if (
    snapshot.recoveryMeta.enabled &&
    snapshot.psychology &&
    snapshot.psychology.copingCardsCount === 0 &&
    (highUrgeToday || snapshot.psychology.contradictions.includes('high_urge_no_coping'))
  ) {
    candidates.push({
      id: 'suggest_coping_card',
      domain: 'recovery',
      priority: 82,
      reasonKind: 'suggestCopingCard',
      chatPromptKind: 'makeCopingCard',
      action: {
        kind: 'navigate',
        to: '/recovery?open=coping',
      },
    })
  }

  // Tier 1c (CBT Therapy Cadence: overdue Anti-Casino, Cognitive Distortions, Thought Record, HALT)
  if (snapshot.recoveryMeta.enabled && snapshot.psychology?.practiceCadence) {
    const cadence = snapshot.psychology.practiceCadence
    const due = snapshot.psychology.duePractices ?? []
    const hasUrgeSignal = highUrgeToday || cadence.urges7d > 0

    if (due.includes('casinoDeconstructor') && (!isSafetyMode || hasUrgeSignal)) {
      candidates.push({
        id: `therapy_casino:${todayStr}`,
        domain: 'recovery',
        priority: hasUrgeSignal ? 85 : 75,
        reasonKind: 'therapyCasino',
        daysAgo: cadence.casinoDaysAgo,
        hasUrgeSignal,
        action: {
          kind: 'navigate',
          to: '/recovery?open=casino',
        },
      })
    }

    if (!isSafetyMode && due.includes('cognitiveDistortions')) {
      candidates.push({
        id: `therapy_distortions:${todayStr}`,
        domain: 'recovery',
        priority: snapshot.psychology.topDistortions.length > 0 ? 73 : 66,
        reasonKind: 'therapyDistortions',
        daysAgo: cadence.distortionsDaysAgo,
        topDistortionId: snapshot.psychology.topDistortions[0] ?? null,
        action: {
          kind: 'navigate',
          to: '/recovery?open=distortions',
        },
      })
    }

    if (!isSafetyMode && due.includes('logicTrainer')) {
      candidates.push({
        id: `therapy_logic:${todayStr}`,
        domain: 'recovery',
        priority: 64,
        reasonKind: 'therapyLogic',
        daysAgo: cadence.logicDaysAgo ?? null,
        action: {
          kind: 'navigate',
          to: '/recovery?open=logic',
        },
      })
    }

    if (!isSafetyMode && due.includes('thought')) {
      candidates.push({
        id: `therapy_thought:${todayStr}`,
        domain: 'recovery',
        priority: hasUrgeSignal || recentLowMood ? 71 : 63,
        reasonKind: 'therapyThought',
        daysAgo: cadence.thoughtDaysAgo,
        action: {
          kind: 'navigate',
          to: '/recovery?open=thought',
        },
      })
    }

    if (!isSafetyMode && due.includes('halt')) {
      candidates.push({
        id: `therapy_halt:${todayStr}`,
        domain: 'recovery',
        priority: 61,
        reasonKind: 'therapyHalt',
        daysAgo: cadence.haltDaysAgo,
        action: {
          kind: 'navigate',
          to: '/recovery?open=halt',
        },
      })
    }
  }

  // Productivity & Synergy tiers strictly gated off during safety mode
  if (!isSafetyMode) {
    // Tier 2a: Stuck task (postponedCount >= 3)
    const stuck = snapshot.tasks.find((t) => t.postponedCount >= 3)
    if (stuck) {
      candidates.push({
        id: `stuck_task:${stuck.id}`,
        domain: 'plan',
        priority: 84,
        reasonKind: 'stuckTask',
        taskId: stuck.id,
        taskTitle: stuck.title,
        postponedCount: stuck.postponedCount,
        chatPromptKind: 'splitTask',
        action: {
          kind: 'reschedule_tasks',
          taskIds: [stuck.id],
          targetDate: tomorrowStr,
          guiltFree: true,
        },
      })
    }

    // Tier 2b: Habit with >60% mini rate & level > 0 -> gently simplify level
    const heavyHabit = snapshot.habits.find((h) => h.miniRate14d !== null && h.miniRate14d > 60 && h.level > 0)
    if (heavyHabit) {
      candidates.push({
        id: `simplify_habit:${heavyHabit.id}:${heavyHabit.level}`,
        domain: 'today',
        priority: 78,
        reasonKind: 'simplifyHabit',
        habitTitle: heavyHabit.title,
        miniRate: heavyHabit.miniRate14d ?? 65,
        action: {
          kind: 'update_habit',
          habitId: heavyHabit.id,
          patch: { level: Math.max(0, heavyHabit.level - 1) },
        },
      })
    }

    // Tier 3a: Orphan active goal (no habit, no skill, 0 open tasks)
    const orphanGoal = snapshot.goals.find((g) => !g.hasHabit && !g.hasSkill && g.openTasksCount === 0)
    if (orphanGoal) {
      if (orphanGoal.nextMilestone) {
        candidates.push({
          id: `orphan_goal_ms:${orphanGoal.id}`,
          domain: 'path',
          priority: 72,
          reasonKind: 'orphanGoalMilestone',
          goalTitle: orphanGoal.title,
          milestoneTitle: orphanGoal.nextMilestone,
          action: {
            kind: 'create_task',
            title: orphanGoal.nextMilestone,
            date: todayStr,
            priority: 2,
            goalId: orphanGoal.id,
          },
        })
      } else {
        candidates.push({
          id: `orphan_goal_habit:${orphanGoal.id}`,
          domain: 'path',
          priority: 70,
          reasonKind: 'orphanGoalHabit',
          goalId: orphanGoal.id,
          goalTitle: orphanGoal.title,
          chatPromptKind: 'habitForGoal',
          action: {
            kind: 'navigate',
            to: '/path',
          },
        })
      }
    }

    // Tier 3b: Habit pair anchor suggestion (rate >= 80%, target has no anchor)
    for (const pair of pairs) {
      if (pair.ratePct < 80) continue
      const target = snapshot.habits.find((h) => h.id === pair.targetHabitId)
      if (target && !target.anchor) {
        candidates.push({
          id: `pair_anchor:${pair.anchorHabitId}:${pair.targetHabitId}`,
          domain: 'today',
          priority: 68,
          reasonKind: 'pairAnchor',
          anchorTitle: pair.anchorTitle,
          targetTitle: pair.targetTitle,
          ratePct: pair.ratePct,
          action: {
            kind: 'update_habit',
            habitId: target.id,
            patch: { anchor: params.pairAnchorText(pair.anchorTitle) },
          },
        })
        break
      }
    }

    // Tier 3c: Habit reminder time drift >= 4 hours
    for (const h of snapshot.habits) {
      if (!h.time || h.actualHour === null) continue
      const setHour = Number(h.time.slice(0, 2))
      if (!Number.isInteger(setHour)) continue
      if (circularHourDiff(setHour, h.actualHour) >= 4) {
        const newTime = `${pad2(h.actualHour)}:00`
        candidates.push({
          id: `time_drift:${h.id}:${h.actualHour}`,
          domain: 'today',
          priority: 65,
          reasonKind: 'timeDrift',
          habitTitle: h.title,
          oldTime: h.time,
          newTime,
          action: {
            kind: 'update_habit',
            habitId: h.id,
            patch: { time: newTime },
          },
        })
        break
      }
    }

    // Tier 3d: Skill with recent focus or stalled 7d -> suggest AI flashcards
    const skillForCards = snapshot.skills.find((s) => s.lastFocus || s.sessions7d === 0)
    if (skillForCards) {
      candidates.push({
        id: `skill_cards:${skillForCards.id}`,
        domain: 'path',
        priority: 60,
        reasonKind: 'skillCards',
        skillId: skillForCards.id,
        skillTitle: skillForCards.title,
        lastFocus: skillForCards.lastFocus,
        chatPromptKind: 'skillCards',
        action: {
          kind: 'navigate',
          to: '/path',
        },
      })
    }
  }

  const eligible = candidates
    .filter((c) => !dismissedIds.has(c.id) && !appliedIds.has(c.id))
    .sort((a, b) => b.priority - a.priority)

  const chips = selectChatChips(snapshot, pairs, isSafetyMode)

  return {
    primary: eligible[0] ?? null,
    inbox: eligible.slice(0, 4),
    chips,
  }
}

/** Pick up to 4 contextual quick chips under the Coach message based on today's activity. */
export function selectChatChips(
  snapshot: ChatSnapshotV2,
  pairs: readonly HabitPair[],
  isSafetyMode: boolean,
): ChatChipKind[] {
  const chips: ChatChipKind[] = []
  const push = (c: ChatChipKind) => {
    if (!chips.includes(c) && chips.length < 4) chips.push(c)
  }

  if (snapshot.recoveryMeta.enabled && isSafetyMode) {
    push('surfUrgeNow')
    push('reviewLapseChain')
  }
  if (
    isSafetyMode ||
    snapshot.habits.some((h) => h.openToday) ||
    snapshot.tasks.some((task) => task.date === null || task.date <= snapshot.now.date)
  ) {
    push('lightenDay')
  }
  if (snapshot.recoveryMeta.enabled && !isSafetyMode) {
    push('unpackTrigger')
    push('challengeBelief')
  }
  if (!isSafetyMode && snapshot.tasks.some((t) => t.postponedCount >= 2)) {
    push('splitStuckTask')
  }
  if (snapshot.recoveryMeta.enabled && snapshot.recoveryMeta.hasRiskWindowGap) {
    push('protectEvening')
  }
  const duePractices = snapshot.psychology?.duePractices ?? []
  if (snapshot.recoveryMeta.enabled && duePractices.length > 0) {
    push('cbtTherapyPlan')
    if (duePractices.includes('casinoDeconstructor')) {
      push('antiCasinoDrill')
    }
    if (duePractices.includes('cognitiveDistortions')) {
      push('trainDistortions')
    }
  }
  if (snapshot.completedTasks7d.count > 0 || snapshot.now.hour >= 12) {
    push('reviewDay')
  }
  push('analyzeThought')
  if (!isSafetyMode) {
    push('planGoal')
  }
  if (!isSafetyMode && snapshot.goals.some((g) => !g.hasHabit)) {
    push('habitForGoal')
  }
  if (snapshot.recoveryMeta.enabled) {
    push('makeCopingCard')
  }
  if (!isSafetyMode && snapshot.skills.length > 0) {
    push('skillCards')
  }
  if (!isSafetyMode && (pairs.length > 0 || snapshot.habits.length >= 2)) {
    push('anchorRoutine')
  }

  return chips
}
