/**
 * Safe executor for all SmartBridge & Agentic Coach Chat actions with full Undo support (#114).
 * Strictly mutates through existing Zustand stores (preserving sync outbox & recovery device-only isolation).
 */

import { ru } from '../content/ru'
import type { CheckinStatus, Task } from '../db/types'
import { today } from '../engine/dates'
import type { BridgeAction } from '../engine/coach/bridges'
import { grcsDomainOf } from '../engine/coach/cbtStageMachine'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useRecoveryStore } from './recovery'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useTherapyStore } from './therapy'
import { useCoachMemoryStore } from './coachMemory'
import { addUrge, removeUrgeById } from './urges'

export interface BridgeCreatedTarget {
  kind: 'task' | 'habit' | 'goal' | 'skill' | 'coping' | 'recovery'
  id: string
  route: string
}

export interface BridgeExecutionResult {
  ok: boolean
  label: string
  undo?: () => Promise<void>
  target?: BridgeCreatedTarget
}

export async function executeBridgeAction(
  action: BridgeAction,
  opts: {
    bridgeId?: string
    onNavigate?: (to: string) => void
    onTelemetry?: (event: 'bridge_applied' | 'bridge_undone', actionKind: string) => void
  } = {},
): Promise<BridgeExecutionResult> {
  const markApplied = () => {
    if (opts.bridgeId) {
      useCoachMemoryStore.getState().markBridgeApplied(opts.bridgeId, action.kind)
    }
    opts.onTelemetry?.('bridge_applied', action.kind)
  }

  const wrapUndo = (fn: () => Promise<void>) => async () => {
    await fn()
    if (opts.bridgeId) {
      useCoachMemoryStore.getState().clearBridgeApplied(opts.bridgeId)
    }
    opts.onTelemetry?.('bridge_undone', action.kind)
  }

  switch (action.kind) {
    case 'create_task': {
      const taskStore = useTaskStore.getState()
      const createdId = await taskStore.add({
        title: action.title,
        date: action.date,
        time: action.time ?? null,
        durationMin: action.durationMin ?? null,
        priority: action.priority ?? 2,
        goalId: action.goalId ?? null,
        skillId: action.skillId ?? null,
        practiceKey: action.practiceKey ?? null,
        remind: action.remind ?? Boolean(action.time),
      })
      markApplied()
      const taskDate = action.date ?? today()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_task,
        target: { kind: 'task', id: createdId, route: `/plan?date=${taskDate}&task=${createdId}` },
        undo: wrapUndo(async () => {
          await useTaskStore.getState().remove(createdId)
        }),
      }
    }

    case 'split_task': {
      const taskStore = useTaskStore.getState()
      const original = taskStore.tasks.find((t) => t.id === action.taskId)
      if (!original) return { ok: false, label: ru.common.saveError }
      const originalSnapshot: Task = { ...original }
      const createdIds: string[] = []
      for (const step of action.steps) {
        const id = await useTaskStore.getState().add({
          title: step.title,
          date: step.date,
          durationMin: step.durationMin ?? 10,
          priority: original.priority,
          goalId: original.goalId,
          habitId: original.habitId,
          skillId: original.skillId,
          remind: false,
        })
        createdIds.push(id)
      }
      await useTaskStore.getState().remove(original.id)
      markApplied()
      const firstId = createdIds[0]
      const firstDate = action.steps[0]?.date ?? today()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.split_task,
        ...(firstId ? { target: { kind: 'task' as const, id: firstId, route: `/plan?date=${firstDate}&task=${firstId}` } } : {}),
        undo: wrapUndo(async () => {
          for (const id of createdIds) {
            await useTaskStore.getState().remove(id)
          }
          await useTaskStore.getState().putSnapshot(originalSnapshot)
        }),
      }
    }

    case 'reschedule_tasks': {
      const taskStore = useTaskStore.getState()
      const snapshots: Task[] = []
      for (const id of action.taskIds) {
        const found = taskStore.tasks.find((t) => t.id === id)
        if (!found) continue
        snapshots.push({ ...found })
        if (action.guiltFree !== false) {
          await useTaskStore.getState().rescheduleGuiltFree(id, action.targetDate)
        } else {
          await useTaskStore.getState().reschedule(id, action.targetDate)
        }
      }
      if (snapshots.length === 0) return { ok: false, label: ru.common.saveError }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.reschedule_tasks,
        target: { kind: 'task', id: snapshots[0].id, route: `/plan?date=${action.targetDate}` },
        undo: wrapUndo(async () => {
          for (const snap of snapshots) {
            await useTaskStore.getState().putSnapshot(snap)
          }
        }),
      }
    }

    case 'update_task': {
      const taskStore = useTaskStore.getState()
      const existing = taskStore.tasks.find((task) => task.id === action.taskId && task.status === 'open')
      if (!existing) return { ok: false, label: ru.common.saveError }
      const snapshot: Task = { ...existing }
      const { date, ...fields } = action.patch
      if (date !== undefined) {
        if (date === null) await useTaskStore.getState().update(existing.id, { date: null })
        else await useTaskStore.getState().rescheduleGuiltFree(existing.id, date)
      }
      if (Object.keys(fields).length > 0) await useTaskStore.getState().update(existing.id, fields)
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.update_task,
        target: { kind: 'task', id: existing.id, route: `/plan?date=${date ?? existing.date ?? today()}&task=${existing.id}` },
        undo: wrapUndo(async () => {
          await useTaskStore.getState().putSnapshot(snapshot)
        }),
      }
    }

    case 'mark_mini': {
      const habitStore = useHabitStore.getState()
      const todayStr = today()
      const prevStatus = new Map<string, CheckinStatus | null>()
      for (const id of action.habitIds) {
        const exists = habitStore.habits.some((h) => h.id === id && !h.archived)
        if (!exists) continue
        const existingCheckin = habitStore.checkins.find((c) => c.habitId === id && c.date === todayStr)
        prevStatus.set(id, existingCheckin?.status ?? null)
        await useHabitStore.getState().mark(id, 'mini')
      }
      if (prevStatus.size === 0) return { ok: false, label: ru.common.saveError }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.mark_mini,
        undo: wrapUndo(async () => {
          for (const [habitId, old] of prevStatus.entries()) {
            if (old === null || old === 'progress') {
              await useHabitStore.getState().clearToday(habitId)
            } else {
              await useHabitStore.getState().mark(habitId, old)
            }
          }
        }),
      }
    }

    case 'create_habit': {
      const habitId = await useHabitStore.getState().addCustom({
        title: action.title,
        mini: action.mini,
        full: action.full,
        anchor: action.anchor ?? null,
        fallback: action.fallback ?? null,
        time: action.time ?? null,
        days: [1, 2, 3, 4, 5, 6, 7],
        color: 'blue',
        icon: 'sparkles',
      })
      let prevGoalHabitId: string | null | undefined = undefined
      if (action.goalId) {
        const goal = useGoalStore.getState().goals.find((g) => g.id === action.goalId)
        if (goal) {
          prevGoalHabitId = goal.habitId
          await useGoalStore.getState().update(goal.id, { habitId })
        }
      }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_habit,
        target: { kind: 'habit', id: habitId, route: `/path?habit=${habitId}` },
        undo: wrapUndo(async () => {
          if (action.goalId && prevGoalHabitId !== undefined) {
            await useGoalStore.getState().update(action.goalId, { habitId: prevGoalHabitId })
          }
          await useHabitStore.getState().removeForever(habitId)
        }),
      }
    }

    case 'update_habit': {
      const existing = useHabitStore.getState().habits.find((h) => h.id === action.habitId && !h.archived)
      if (!existing || (action.patch.level !== undefined && action.patch.level >= existing.progression.length)) {
        return { ok: false, label: ru.common.saveError }
      }
      const prevPatch = {
        title: existing.title,
        anchor: existing.anchor,
        time: existing.time,
        level: existing.level,
        fallback: existing.fallback,
        obstacle: existing.obstacle ?? null,
        days: existing.days,
      }
      await useHabitStore.getState().update(existing.id, action.patch)
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.update_habit,
        target: { kind: 'habit', id: existing.id, route: `/path?habit=${existing.id}` },
        undo: wrapUndo(async () => {
          await useHabitStore.getState().update(existing.id, prevPatch)
        }),
      }
    }

    case 'update_goal': {
      const existing = useGoalStore.getState().goals.find((goal) => goal.id === action.goalId && goal.status === 'active')
      if (!existing) return { ok: false, label: ru.common.saveError }
      const previous = {
        title: existing.title,
        why: existing.why,
        targetDate: existing.targetDate,
      }
      await useGoalStore.getState().update(existing.id, action.patch)
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.update_goal,
        target: { kind: 'goal', id: existing.id, route: `/path?goal=${existing.id}` },
        undo: wrapUndo(async () => {
          await useGoalStore.getState().update(existing.id, previous)
        }),
      }
    }

    case 'create_skill': {
      const skillId = await useSkillStore.getState().create({
        kind: action.skillKind,
        title: action.title,
        goal: action.goal,
        startLevel: action.startLevel,
        minutesPerSession: action.minutesPerSession,
        days: action.days,
        stageWeeks: action.stageWeeks,
      })
      for (const card of action.cards) {
        await useSkillStore.getState().addCard(skillId, card.front, card.back)
      }
      let linkedGoalPrevSkill: { goalId: string; skillId: string | null } | null = null
      if (action.goalId) {
        const goal = useGoalStore.getState().goals.find((g) => g.id === action.goalId)
        if (goal) {
          linkedGoalPrevSkill = { goalId: goal.id, skillId: goal.skillId }
          await useGoalStore.getState().update(goal.id, { skillId })
        }
      }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_skill,
        target: { kind: 'skill', id: skillId, route: `/skill/${skillId}` },
        undo: wrapUndo(async () => {
          if (linkedGoalPrevSkill) {
            await useGoalStore.getState().update(linkedGoalPrevSkill.goalId, { skillId: linkedGoalPrevSkill.skillId })
          }
          await useSkillStore.getState().remove(skillId)
        }),
      }
    }

    case 'update_skill': {
      const existing = useSkillStore.getState().skills.find((skill) => skill.id === action.skillId)
      if (!existing) return { ok: false, label: ru.common.saveError }
      const snapshot = { ...existing, days: [...existing.days], stages: existing.stages.map((stage) => ({ ...stage })) }
      await useSkillStore.getState().update(existing.id, action.patch)
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.update_skill,
        target: { kind: 'skill', id: existing.id, route: `/skill/${existing.id}` },
        undo: wrapUndo(async () => {
          await useSkillStore.getState().putSnapshot(snapshot)
        }),
      }
    }

    case 'link_goal': {
      const goal = useGoalStore.getState().goals.find((g) => g.id === action.goalId)
      if (!goal) return { ok: false, label: ru.common.saveError }
      const prev = { habitId: goal.habitId, skillId: goal.skillId }
      await useGoalStore.getState().update(goal.id, {
        ...(action.habitId !== undefined ? { habitId: action.habitId } : {}),
        ...(action.skillId !== undefined ? { skillId: action.skillId } : {}),
      })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.link_goal,
        target: { kind: 'goal', id: goal.id, route: `/path?goal=${goal.id}` },
        undo: wrapUndo(async () => {
          await useGoalStore.getState().update(goal.id, prev)
        }),
      }
    }

    case 'add_skill_cards': {
      const skill = useSkillStore.getState().skills.find((s) => s.id === action.skillId)
      if (!skill) return { ok: false, label: ru.common.saveError }
      const cardIds: string[] = []
      for (const c of action.cards) {
        const id = await useSkillStore.getState().addCard(skill.id, c.front, c.back)
        cardIds.push(id)
      }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.add_skill_cards(cardIds.length),
        target: { kind: 'skill', id: skill.id, route: `/skill/${skill.id}` },
        undo: wrapUndo(async () => {
          for (const id of cardIds) {
            await useSkillStore.getState().removeCard(id)
          }
        }),
      }
    }

    case 'add_recovery_item': {
      const plan = useRecoveryStore.getState().plan
      const currentList = plan[action.field]
      if (currentList.includes(action.text)) {
        markApplied()
        return { ok: true, label: ru.coachAi.bridge.executed.add_recovery_item }
      }
      await useRecoveryStore.getState().update({ [action.field]: [...currentList, action.text] })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.add_recovery_item,
        undo: wrapUndo(async () => {
          const latest = useRecoveryStore.getState().plan[action.field]
          await useRecoveryStore.getState().update({
            [action.field]: latest.filter((x) => x !== action.text),
          })
        }),
      }
    }

    case 'create_goal_plan': {
      const goalId = await useGoalStore.getState().add(
        {
          title: action.title,
          why: action.why ?? null,
          targetDate: action.targetDate ?? null,
        },
        action.milestones ?? [],
      )
      const createdTaskIds: string[] = []
      for (const t of action.tasks) {
        const taskId = await useTaskStore.getState().add({
          title: t.title,
          date: t.date,
          time: t.time ?? null,
          durationMin: t.durationMin ?? null,
          priority: t.priority ?? 2,
          goalId,
          remind: Boolean(t.time),
        })
        createdTaskIds.push(taskId)
      }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_goal_plan(createdTaskIds.length),
        target: { kind: 'goal', id: goalId, route: `/path?goal=${goalId}` },
        undo: wrapUndo(async () => {
          for (const taskId of createdTaskIds) {
            await useTaskStore.getState().remove(taskId)
          }
          await useGoalStore.getState().remove(goalId)
        }),
      }
    }

    case 'create_coping_card': {
      const cardId = await useRecoveryStore.getState().addCopingCard({
        title: action.title,
        trigger: action.trigger,
        thought: action.thought,
        action: action.action,
        color: action.color ?? 'blue',
        icon: action.icon ?? 'shield-check',
        source: 'coach',
      })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_coping_card,
        target: { kind: 'coping', id: cardId, route: `/recovery?open=coping&card=${cardId}` },
        undo: wrapUndo(async () => {
          await useRecoveryStore.getState().removeCopingCard(cardId)
        }),
      }
    }

    case 'update_coping_card': {
      const prevCard = (useRecoveryStore.getState().plan.copingCards ?? []).find((c) => c.id === action.cardId)
      if (!prevCard) return { ok: false, label: ru.common.saveError }
      await useRecoveryStore.getState().updateCopingCard(action.cardId, action.patch)
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.update_coping_card,
        target: { kind: 'coping', id: action.cardId, route: `/recovery?open=coping&card=${action.cardId}` },
        undo: wrapUndo(async () => {
          await useRecoveryStore.getState().updateCopingCard(action.cardId, {
            title: prevCard.title,
            trigger: prevCard.trigger,
            thought: prevCard.thought,
            action: prevCard.action,
          })
        }),
      }
    }

    case 'save_thought_record': {
      const recordId = await useRecoveryStore.getState().saveThought({
        date: today(),
        situation: action.situation,
        automaticThought: action.automaticThought,
        emotions: action.emotions,
        evidenceFor: action.evidenceFor ?? '',
        evidenceAgainst: action.evidenceAgainst ?? '',
        balancedThought: action.balancedThought,
        action: action.action ?? '',
        distortions: action.distortions,
        aiAssisted: true,
        ...(action.convictionBefore !== undefined ? { convictionBefore: action.convictionBefore } : {}),
        ...(action.convictionAfter !== undefined ? { convictionAfter: action.convictionAfter } : {}),
      })
      await useRecoveryStore.getState().completePractice('thought')
      const drop =
        action.convictionBefore !== undefined && action.convictionAfter !== undefined
          ? Math.max(0, action.convictionBefore - action.convictionAfter)
          : null
      for (const distId of action.distortions ?? []) {
        await useTherapyStore.getState().recordDistortionObservation({
          distortionId: distId,
          grcsDomain: action.grcsDomain ?? grcsDomainOf(distId),
          triggerQuote: action.automaticThought,
          severity: drop !== null && drop >= 25 ? 3 : 4,
          technique: 'socratic_reframe',
          convictionDrop: drop,
        })
      }
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.save_thought_record,
        target: { kind: 'recovery', id: recordId, route: '/recovery?open=thought' },
        undo: wrapUndo(async () => {
          await useRecoveryStore.getState().removeThought(recordId)
        }),
      }
    }

    case 'log_urge': {
      const urgeId = addUrge({
        date: today(),
        urge: action.urge,
        intensity: action.intensity,
        intensityAfter: action.intensityAfter ?? null,
        emotion: action.emotion ?? null,
        triggerCategory: action.triggerCategory ?? null,
        haltFlags: action.haltFlags,
        copingUsed: action.copingUsed ?? null,
        outcome: action.outcome ?? 'surf_success',
      })
      useRecoveryStore.getState().refreshUrges()
      await useRecoveryStore.getState().completePractice('urge')
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.log_urge,
        target: { kind: 'recovery', id: urgeId, route: '/recovery' },
        undo: wrapUndo(async () => {
          await removeUrgeById(urgeId)
          useRecoveryStore.getState().refreshUrges()
        }),
      }
    }

    case 'save_lapse_review': {
      const reviewId = await useRecoveryStore.getState().saveLapse({
        date: action.date ?? today(),
        whatHappened: action.whatHappened,
        triggers: action.triggers,
        thoughts: action.thoughts,
        feelings: action.feelings,
        whatHelped: action.whatHelped ?? [],
        nextTime: action.nextTime,
        chain: action.chain,
        breakPoint: action.breakPoint,
        episodeType: action.episodeType ?? 'slip',
        aveChecked: true,
      })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.save_lapse_review,
        target: { kind: 'recovery', id: reviewId, route: '/recovery?open=lapse' },
        undo: wrapUndo(async () => {
          await useRecoveryStore.getState().removeLapse(reviewId)
        }),
      }
    }

    case 'upsert_belief': {
      const res = await useTherapyStore.getState().upsertBelief({
        beliefKind: action.beliefKind,
        statement: action.statement,
        reframe: action.reframe,
        convictionPct: action.convictionPct,
      })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.upsert_belief,
        undo: wrapUndo(res.undo),
      }
    }

    case 'create_experiment': {
      let linkedTaskId: string | null = null
      if (action.taskDate) {
        linkedTaskId = await useTaskStore.getState().add({
          title: action.action,
          date: action.taskDate,
          time: null,
          durationMin: 15,
          priority: 2,
          remind: false,
        })
      }
      const res = await useTherapyStore.getState().addExperiment({
        hypothesis: action.hypothesis,
        action: action.action,
        predictedOutcome: action.predictedOutcome,
        predictedAnxiety: action.predictedAnxiety,
        linkedTaskId,
      })
      markApplied()
      return {
        ok: true,
        label: ru.coachAi.bridge.executed.create_experiment,
        ...(linkedTaskId ? { target: { kind: 'task', id: linkedTaskId, route: `/plan?task=${linkedTaskId}` } } : {}),
        undo: wrapUndo(async () => {
          await res.undo()
          if (linkedTaskId) await useTaskStore.getState().remove(linkedTaskId)
        }),
      }
    }

    case 'navigate': {
      opts.onNavigate?.(action.to)
      opts.onTelemetry?.('bridge_applied', action.kind)
      return { ok: true, label: ru.coachAi.bridge.executed.navigate }
    }
  }
}
