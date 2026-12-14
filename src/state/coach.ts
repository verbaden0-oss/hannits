import { lapseDates } from '../engine/coach/riskWindows'
/**
 * «Наставник» — состояние. Собирает данные из хранилищ, прогоняет через движок (engine/coach)
 * и отдаёт готовую реплику дня и карточки-выводы. Экран ничего не считает (слой screens → state → engine).
 *
 * Языковой слой сейчас — встроенный движок: офлайн, без ключей и загрузок (см. renderLocal).
 *
 * АПГРЕЙД ДО ВНЕШНЕЙ МОДЕЛИ (когда понадобится):
 *   движок уже отдаёт структурированные сообщения (CoachMessage) — это готовый промпт.
 *   Чтобы включить внешнюю модель, добавить асинхронный провайдер, который шлёт эти сообщения
 *   (только агрегаты, без сырых записей) через PocketBase-прокси и возвращает текст, и переключить
 *   `provider` по настройке/ключу. UI уже потребляет готовый текст — менять его не придётся.
 */

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { currentHour, today, diffDays, type Weekday } from '../engine/dates'
import {
  analyzeCoach,
  analyzePsychology,
  buildChatSnapshot,
  buildClinicalContext,
  coachLine,
  coachMessages,
  deriveAutoMemoryFacts,
  detectFriction,
  detectHabitPairs,
  detectRiskWindows,
  detectStreakRisks,
  pick,
  planCoach,
  selectDailyBridges,
  TONE,
  toServerRiskWindows,
  type BridgeAction,
  type BridgeCandidate,
  type BridgeDomain,
  type ChatChipKind,
  type ChatSnapshotV2,
  type ClinicalContextV1,
  type CoachInput,
  type CoachMessage,
  type CoachPlan,
  type CoachTone,
  type FrictionItem,
  type HabitPair,
  type PacingSignals,
  type StreakRiskItem,
} from '../engine/coach'
import { buildBrief, briefKey, type CoachBriefV1 } from '../engine/coach/brief'
import { buildMonthlyBrief, getInsightTargetMonth } from '../engine/coach/monthly'
import { buildWeeklyBrief, getInsightTargetWeek } from '../engine/coach/weekly'
import { selectAgentDesk, type AgentDesk, type AgentInstrument } from '../engine/coach/agentDesk'
import { ru } from '../content/ru'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'
import { useRecoveryStore } from './recovery'
import { useTherapyStore } from './therapy'
import { useTaskStore } from './tasks'
import { useSyncStore } from './sync'
import { useCoachAiStore, getSlot, type CachedMonthlySummary, type CachedWeeklyInsights } from './coachAi'
import { useCoachAgentStore } from './coachAgent'
import { useCoachMemoryStore, withoutPrivateNotes } from './coachMemory'
import { useHourSlot } from './clock'
import type { BridgeExecutionResult } from './bridgeExecutor'

export interface CoachText {
  text: string
  tone: CoachTone
}

export interface BridgeViewItem {
  id: string
  domain: BridgeDomain
  title: string
  ctaLabel: string
  action: BridgeAction
  /** If present and AI chat is enabled, tapping CTA opens chat pre-seeded with this request. */
  chatSeedPrompt?: string
}

export interface SmartBridgeView {
  primary: BridgeViewItem | null
  inbox: BridgeViewItem[]
  chips: ChatChipKind[]
}

export interface CoachView {
  /** Реплика дня для «Сегодня» (null — пока сказать нечего). */
  line: CoachText | null
  /** До трёх выводов для блока «Наставник» на «Прогрессе». */
  cards: CoachText[]
  /** ИИ-инсайты прошедшей недели (роли: trap, lever, record) или null. */
  aiInsights: CachedWeeklyInsights | null
  /** Итоговое письмо месяца («Письмо себе») или null. */
  aiMonthly: CachedMonthlySummary | null
  /** Текущий агрегированный бриф для контекста диалога. */
  brief: CoachBriefV1 | null
  /** Компактный срез всех таблиц и 7-дневного лога для Чат-Диспетчера. */
  chatSnapshot: ChatSnapshotV2
  /** Расширенный клинический контекст КПТ (передаётся только при наличии согласия на дневник). */
  clinicalContext: ClinicalContextV1 | null
  /** Единый движок проактивных предложений SmartBridge. */
  smartBridge: SmartBridgeView
  /** Скрыть предложение SmartBridge на 7 дней. */
  dismissBridge: (item: BridgeViewItem) => void
  /** Телеметрия применения/отмены карточки SmartBridge. */
  recordBridgeEvent: (event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed', actionKind: string) => void
  /** Детерминированный план Наставника V2. */
  plan: CoachPlan | null
  /** Источник реплики: 'ai' или локальный движок 'local'. */
  source: 'ai' | 'local'
  /** Срочность реплики (требует отображения плашки наверху экрана). */
  urgent: boolean
  /** Скрыта ли плашка пользователем в текущем слоте. */
  dismissed: boolean
  /** Скрыть плашку до конца текущего слота. */
  dismissNudge: () => void
  /** Зафиксировать клик по кнопке действия плашки Наставника (телеметрия и обучение рычагов). */
  onNudgeAction: (actionKind: string) => void
  /** Прогноз риска срыва серии на сегодня. */
  streakRisks: StreakRiskItem[]
  /** Привычки и задачи с высоким трением. */
  frictionItems: FrictionItem[]
  /** Устойчивые связки привычек (co-occurrence). */
  habitPairs: HabitPair[]
  /** «Стол» Наставника: вопрос, фокус или инструмент момента; null — показывать нечего. */
  agentDesk: AgentDesk | null
  markAgentLoopShown: (loopId: string) => void
  /** Скрыть вопрос; возвращает отмену. */
  dismissAgentLoop: (loopId: string) => () => Promise<void>
  applyAgentInstrument: (instrument: AgentInstrument, onNavigate: (to: string) => void) => Promise<BridgeExecutionResult>
  dismissAgentInstrument: (actionId: string) => void
  undoAgentAutoAction: (actionId: string) => Promise<boolean>
  dismissWeeklyBrief: (weekKey: string) => void
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** Варианты формулировок для сообщения — из ru.coach (тексты только там). */
function variantsOf(m: CoachMessage): string[] {
  switch (m.kind) {
    case 'firstSteps':
      return ru.coach.firstSteps()
    case 'allDone':
      return ru.coach.allDone()
    case 'risk':
      return ru.coach.risk(m.title, m.streak)
    case 'starter':
      return ru.coach.starter(m.title)
    case 'autopilot':
      return ru.coach.autopilot(m.title)
    case 'struggling':
      return ru.coach.struggling(m.title)
    case 'bestDay':
      return ru.coach.bestDay(capitalize(ru.weekdaysLong[(m.weekday as Weekday) - 1]))
    case 'momentum':
      return m.delta > 0 ? ru.coach.momentumUp(m.delta) : m.delta < 0 ? ru.coach.momentumDown(-m.delta) : ru.coach.momentumSame()
    case 'moodPractice':
      return m.higher ? ru.coach.moodHigher() : ru.coach.moodLower()
    case 'care':
      return ru.coach.care()
    case 'reset':
      return ru.coach.reset()
    case 'pattern':
      return ru.coach.pattern(capitalize(ru.weekdaysLong[(m.weekday as Weekday) - 1]), m.misses, m.taskTitle)
    case 'identity':
      return ru.coach.identity(m.title, m.identity)
    case 'future':
      return ru.coach.future()
  }
}

/** Встроенный рендер: структурированное сообщение → человеческий текст. Здесь же — точка апгрейда до внешней модели. */
function renderLocal(m: CoachMessage, seed: number): CoachText {
  return { text: pick(variantsOf(m), seed), tone: TONE[m.kind] }
}

function renderBridgeCandidate(c: BridgeCandidate): BridgeViewItem {
  const b = ru.coachAi.bridge
  switch (c.reasonKind) {
    case 'gentleDay':
      return {
        id: c.id,
        domain: c.domain,
        title: b.gentleDayTitle(c.nonUrgentTasksCount, c.openHabitsCount),
        ctaLabel: b.gentleDayCta(c.nonUrgentTasksCount),
        action: c.action,
      }
    case 'riskShield':
      return {
        id: c.id,
        domain: c.domain,
        title: b.riskShieldTitle(c.riskHour, c.shieldTime, c.skillTitle),
        ctaLabel: b.riskShieldCta,
        action: c.action,
      }
    case 'stuckTask':
      return {
        id: c.id,
        domain: c.domain,
        title: b.stuckTaskTitle(c.taskTitle, c.postponedCount),
        ctaLabel: b.stuckTaskCta,
        action: c.action,
        chatSeedPrompt: b.stuckTaskPrompt(c.taskTitle),
      }
    case 'simplifyHabit':
      return {
        id: c.id,
        domain: c.domain,
        title: b.simplifyHabitTitle(c.habitTitle, c.miniRate),
        ctaLabel: b.simplifyHabitCta,
        action: c.action,
      }
    case 'orphanGoalMilestone':
      return {
        id: c.id,
        domain: c.domain,
        title: b.orphanGoalMsTitle(c.goalTitle, c.milestoneTitle),
        ctaLabel: b.orphanGoalMsCta,
        action: c.action,
      }
    case 'orphanGoalHabit':
      return {
        id: c.id,
        domain: c.domain,
        title: b.orphanGoalHabitTitle(c.goalTitle),
        ctaLabel: b.orphanGoalHabitCta,
        action: c.action,
        chatSeedPrompt: b.orphanGoalHabitPrompt(c.goalTitle),
      }
    case 'pairAnchor':
      return {
        id: c.id,
        domain: c.domain,
        title: b.pairAnchorTitle(c.anchorTitle, c.targetTitle, c.ratePct),
        ctaLabel: b.pairAnchorCta,
        action: c.action,
      }
    case 'timeDrift':
      return {
        id: c.id,
        domain: c.domain,
        title: b.timeDriftTitle(c.habitTitle, c.oldTime, c.newTime),
        ctaLabel: b.timeDriftCta(c.newTime),
        action: c.action,
      }
    case 'skillCards':
      return {
        id: c.id,
        domain: c.domain,
        title: b.skillCardsTitle(c.skillTitle),
        ctaLabel: b.skillCardsCta,
        action: c.action,
        chatSeedPrompt: b.skillCardsPrompt(c.skillTitle, c.lastFocus),
      }
    case 'suggestCopingCard':
      return {
        id: c.id,
        domain: c.domain,
        title: b.suggestCopingTitle,
        ctaLabel: b.suggestCopingCta,
        action: c.action,
        chatSeedPrompt: b.suggestCopingPrompt,
      }
    case 'therapyCasino':
      return {
        id: c.id,
        domain: c.domain,
        title: b.therapyCasinoTitle(c.daysAgo, c.hasUrgeSignal),
        ctaLabel: b.therapyCasinoCta,
        action: c.action,
      }
    case 'therapyDistortions': {
      const distName =
        c.topDistortionId && c.topDistortionId in ru.coachAi.distortions
          ? ru.coachAi.distortions[c.topDistortionId as keyof typeof ru.coachAi.distortions].name
          : null
      return {
        id: c.id,
        domain: c.domain,
        title: b.therapyDistortionsTitle(c.daysAgo, distName),
        ctaLabel: b.therapyDistortionsCta,
        action: c.action,
      }
    }
    case 'therapyThought':
      return {
        id: c.id,
        domain: c.domain,
        title: b.therapyThoughtTitle(c.daysAgo),
        ctaLabel: b.therapyThoughtCta,
        action: c.action,
      }
    case 'therapyHalt':
      return {
        id: c.id,
        domain: c.domain,
        title: b.therapyHaltTitle(c.daysAgo),
        ctaLabel: b.therapyHaltCta,
        action: c.action,
      }
    case 'therapyLogic':
      return {
        id: c.id,
        domain: c.domain,
        title: b.therapyLogicTitle(c.daysAgo),
        ctaLabel: b.therapyLogicCta,
        action: c.action,
      }
  }
}

/** Внутренний вычисляющий хук Наставника (вызывается ровно один раз в CoachProvider). */
export function useComputeCoach(): CoachView {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  const streaks = useHabitStore((s) => s.streaks)
  const skills = useSkillStore((s) => s.skills)
  const sessions = useSkillStore((s) => s.sessions)
  const goals = useGoalStore((s) => s.goals)
  const reflections = useProfileStore((s) => s.reflections)
  const userName = useProfileStore((s) => s.profile.name)
  const recoveryPlan = useRecoveryStore((s) => s.plan)
  const reviews = useRecoveryStore((s) => s.reviews)
  const thoughts = useRecoveryStore((s) => s.thoughts)
  const urges = useRecoveryStore((s) => s.urges)
  const tasks = useTaskStore((s) => s.tasks)
  const token = useSyncStore((s) => s.session?.token ?? null)

  const aiSettings = useCoachAiStore((s) => s.settings)
  const aiLine = useCoachAiStore((s) => s.line)
  const aiInsights = useCoachAiStore((s) => s.insights)
  const aiMonthly = useCoachAiStore((s) => s.monthly)
  const outcomes = useCoachAiStore((s) => s.outcomes)
  const ensureLine = useCoachAiStore((s) => s.ensureLine)
  const ensureWeeklyInsights = useCoachAiStore((s) => s.ensureWeeklyInsights)
  const ensureMonthlySummary = useCoachAiStore((s) => s.ensureMonthlySummary)
  const isNudgeDismissed = useCoachAiStore((s) => s.isNudgeDismissed)
  const recordImpression = useCoachAiStore((s) => s.recordImpression)
  const recordNudgeAction = useCoachAiStore((s) => s.recordNudgeAction)
  const recordNudgeDismiss = useCoachAiStore((s) => s.recordNudgeDismiss)
  const recordBridgeEventRaw = useCoachAiStore((s) => s.recordBridgeEvent)
  const syncPacing = useCoachAiStore((s) => s.syncPacing)

  const memoryNotes = useCoachMemoryStore((s) => s.notes)
  const bridgeDismissedMap = useCoachMemoryStore((s) => s.dismissed)
  const bridgeAppliedMap = useCoachMemoryStore((s) => s.applied)
  const bridgeHistory = useCoachMemoryStore((s) => s.history)
  const syncAutoFacts = useCoachMemoryStore((s) => s.syncAutoFacts)
  const dismissBridgeStore = useCoachMemoryStore((s) => s.dismissBridge)
  const formulation = useTherapyStore((s) => s.formulation)
  const therapySessions = useTherapyStore((s) => s.sessions)
  const activeSessionId = useTherapyStore((s) => s.activeSessionId)
  const activeMode = useTherapyStore((s) => s.activeMode)
  const hasThoughtConsent = useCoachAiStore((s) => s.hasThoughtConsent)
  const agentState = useCoachAgentStore((s) => s.agentState)
  const dismissedLoopIds = useCoachAgentStore((s) => s.dismissedLoopIds)
  const dismissedActionIds = useCoachAgentStore((s) => s.dismissedActionIds)
  const appliedAutoActions = useCoachAgentStore((s) => s.appliedAutoActions)
  const syncAgent = useCoachAgentStore((s) => s.sync)
  const markLoopShownRaw = useCoachAgentStore((s) => s.markLoopShown)
  const dismissLoopRaw = useCoachAgentStore((s) => s.dismissLoop)
  const applyInstrumentRaw = useCoachAgentStore((s) => s.applyInstrument)
  const dismissInstrumentRaw = useCoachAgentStore((s) => s.dismissInstrument)
  const undoAutoActionRaw = useCoachAgentStore((s) => s.undoAutoAction)
  const dismissWeeklyBriefRaw = useCoachAgentStore((s) => s.dismissWeeklyBrief)
  const notesConsentAt = aiSettings?.notesConsentAt ?? null
  // Дата и час читаются внутри расчёта; подписка пересчитывает его в полночь и при смене часа.
  const hourSlot = useHourSlot()

  const toneSetting = aiSettings?.tone ?? 'direct'

  const { facts, plan, primary, cards, seed, date, hour, streakRisks, frictionItems, habitPairs } = useMemo(() => {
    const d = today()
    const input: CoachInput = {
      habits: habits.map((h) => ({
        id: h.id,
        title: h.title,
        // «N раз в неделю» не имеет фиксированных дней — исключаем из дневного анализа Наставника.
        days: h.weeklyTarget && h.weeklyTarget >= 1 ? [] : h.days,
        createdAt: h.createdAt,
        archived: h.archived,
        level: h.level,
        levels: h.progression.length,
        current: streaks[h.id]?.current ?? 0,
        paused: Boolean(streaks[h.id]?.paused),
        identity: h.identity ?? null,
      })),
      checkins,
      sessions,
      reflections: reflections.map((r) => ({ date: r.date, mood: r.mood })),
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, postponedCount: t.postponedCount })),
    }

    const pausedHabitsCount = habits.filter((h) => streaks[h.id]?.paused).length
    const lapses = lapseDates(recoveryPlan?.relapses ?? [], reviews)

    const signals: PacingSignals = {
      recoveryEnabled: Boolean(recoveryPlan?.enabled),
      urges: urges.map((u) => ({ date: u.date, hour: u.hour ?? null, intensity: u.intensity })),
      lapses,
      moods: reflections.map((r) => ({ date: r.date, mood: r.mood })),
      pausedHabitsCount,
    }

    const f = analyzeCoach(input, d)
    const s = diffDays('2026-01-01', d)
    const h = currentHour()

    const p = planCoach({
      facts: f,
      signals,
      today: d,
      hour: h,
      tone: toneSetting,
      seed: s,
      habits: input.habits,
      checkins: input.checkins,
      outcomes,
    })

    const prim = p?.message ?? coachLine(f, s, { evening: h >= 18 })

    // Карточки для «Прогресса»: разные выводы, у каждого своя формулировка (seed + индекс).
    const c = coachMessages(f)
      .filter((m) => m.kind !== 'firstSteps')
      .slice(0, 3)
      .map((m, i) => renderLocal(m, s + i))

    const streakRisks = detectStreakRisks(input.checkins, f, input.reflections, d)
    const frictionItems = detectFriction(input.habits, input.checkins, input.tasks ?? [], d)
    const habitPairs = detectHabitPairs(input.habits, input.checkins, d)

    return { facts: f, plan: p, primary: prim, cards: c, seed: s, date: d, hour: h, streakRisks, frictionItems, habitPairs }
  }, [hourSlot, habits, checkins, streaks, sessions, reflections, recoveryPlan, reviews, urges, tasks, toneSetting, outcomes])

  const brief = useMemo(() => {
    if (!plan) return null
    return buildBrief(plan, facts, {
      date,
      hour,
      tone: toneSetting,
    })
  }, [plan, facts, date, hour, toneSetting])

  const targetWeek = useMemo(() => getInsightTargetWeek(date, hour), [date, hour])
  const targetMonth = useMemo(() => getInsightTargetMonth(date), [date])

  const weeklyBrief = useMemo(() => {
    if (!aiSettings?.enabled) return null
    return buildWeeklyBrief({
      today: date,
      targetDate: targetWeek.endDate,
      habits: habits.filter((h) => !h.archived).map((h) => ({
        id: h.id,
        title: h.title,
        createdAt: h.createdAt,
        weeklyTarget: h.weeklyTarget,
        schedule: h.weeklyTarget && h.weeklyTarget >= 1 ? [] : h.days,
        targetCount: h.targetCount,
      })),
      checkins,
      streaks,
      recovery: recoveryPlan?.enabled
        ? {
            enabled: true,
            urges: urges.map((u) => ({ date: u.date, intensity: u.intensity, hour: u.hour })),
            lapses: lapseDates(recoveryPlan.relapses ?? [], reviews).map(date => ({ date })),
            thoughts: thoughts.map((t) => ({ date: t.date, distortions: t.distortions })),
          }
        : undefined,
    })
  }, [aiSettings?.enabled, date, targetWeek.endDate, habits, checkins, streaks, recoveryPlan, reviews, thoughts, urges])

  const monthlyBrief = useMemo(() => {
    if (!aiSettings?.enabled) return null
    const brief = buildMonthlyBrief({
      today: date,
      targetMonth: targetMonth.month,
      habits: habits.map((h) => ({
        id: h.id,
        title: h.title,
        createdAt: h.createdAt,
        weeklyTarget: h.weeklyTarget,
        schedule: h.weeklyTarget && h.weeklyTarget >= 1 ? [] : h.days,
        archived: h.archived,
      })),
      checkins,
      streaks,
      sessions,
      tasks: tasks.map((t) => ({ status: t.status, completedAt: t.completedAt })),
      reflections: reflections.map((r) => ({ date: r.date, mood: r.mood })),
    })
    return brief.daysCompleted > 0 || brief.practiceMinutes > 0 || brief.tasksDone > 0 ? brief : null
  }, [aiSettings?.enabled, date, targetMonth.month, habits, checkins, streaks, sessions, tasks, reflections])

  // Автоматический запрос ИИ-реплики при изменении брифа или возврате из фона
  useEffect(() => {
    if (!brief || !token || !aiSettings?.enabled) return
    void ensureLine(brief, token, userName)

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void ensureLine(brief, token, userName)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [brief, token, userName, aiSettings?.enabled, notesConsentAt, ensureLine])

  // Автоматический запрос инсайтов недели (начиная с воскресенья 18:00)
  useEffect(() => {
    if (!weeklyBrief || !token || !aiSettings?.enabled) return
    void ensureWeeklyInsights(targetWeek, weeklyBrief, token)
  }, [targetWeek, weeklyBrief, token, aiSettings?.enabled, notesConsentAt, ensureWeeklyInsights])

  // Автоматический запрос итога месяца (раз в месяц, на deep-модели)
  useEffect(() => {
    if (!monthlyBrief || !token || !aiSettings?.enabled) return
    void ensureMonthlySummary(targetMonth.month, monthlyBrief, token)
  }, [targetMonth.month, monthlyBrief, token, aiSettings?.enabled, notesConsentAt, ensureMonthlySummary])

  const detectedRiskWindows = useMemo(() => {
    if (!recoveryPlan?.enabled) return []
    return detectRiskWindows(
      {
        urges: urges.map((u) => ({ date: u.date, hour: u.hour ?? null, intensity: u.intensity })),
        lapses: lapseDates(recoveryPlan.relapses ?? [], reviews),
      },
      date,
    )
  }, [recoveryPlan, urges, reviews, date])

  const serverRiskWindows = useMemo(() => toServerRiskWindows(detectedRiskWindows), [detectedRiskWindows])

  const copingCardsCount = recoveryPlan?.copingCards?.length ?? 0

  const psychologyDigest = useMemo(
    () =>
      analyzePsychology({
        today: date,
        pacing: plan?.pacing ?? 'steady',
        habits: habits.map((h) => ({ id: h.id, time: h.time, archived: h.archived })),
        checkins,
        tasks: tasks.map((t) => ({ status: t.status, postponedCount: t.postponedCount ?? 0, time: t.time })),
        goals: goals.map((g) => ({ status: g.status })),
        thoughts: thoughts.map((t) => ({
          date: t.date,
          distortions: t.distortions ?? [],
          hasBalancedThought: Boolean(t.balancedThought.trim()),
          hasAction: Boolean(t.action.trim()),
        })),
        urges: urges.map((u) => ({ date: u.date, intensity: u.intensity, hour: u.hour })),
        copingCardsCount,
        riskWindows: detectedRiskWindows,
        memory: memoryNotes,
        eveningKeywords: ru.coachAi.chat.eveningKeywords,
        ...(recoveryPlan?.enabled
          ? { practiceHistory: recoveryPlan.practiceHistory ?? [] }
          : {}),
      }),
    [
      date,
      plan?.pacing,
      habits,
      checkins,
      tasks,
      goals,
      thoughts,
      urges,
      copingCardsCount,
      detectedRiskWindows,
      memoryNotes,
      recoveryPlan?.enabled,
      recoveryPlan?.practiceHistory,
    ],
  )

  const chatSnapshot = useMemo(
    () =>
      buildChatSnapshot({
        today: date,
        weekday: facts.todayWeekday,
        hour,
        pacing: plan?.pacing ?? 'steady',
        tone: toneSetting,
        habits: habits.map((h) => ({
          id: h.id,
          title: h.title,
          mini: h.mini,
          days: h.weeklyTarget && h.weeklyTarget >= 1 ? [] : h.days,
          weeklyTarget: h.weeklyTarget,
          time: h.time,
          anchor: h.anchor,
          fallback: h.fallback,
          createdAt: h.createdAt,
          archived: h.archived,
          level: h.level,
          levels: h.progression.length,
          progression: h.progression,
          current: streaks[h.id]?.current ?? 0,
          paused: streaks[h.id]?.paused ?? false,
          identity: h.identity,
        })),
        checkins,
        tasks: tasks.map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          date: t.date,
          time: t.time,
          durationMin: t.durationMin,
          priority: t.priority,
          postponedCount: t.postponedCount,
          goalId: t.goalId,
          completedAt: t.completedAt,
          practiceKey: t.practiceKey,
        })),
        goals: goals.map((g) => ({
          id: g.id,
          title: g.title,
          status: g.status,
          why: g.why,
          targetDate: g.targetDate,
          habitId: g.habitId,
          skillId: g.skillId,
          milestones: g.milestones,
        })),
        skills: skills.map((s) => ({
          id: s.id,
          kind: s.kind,
          title: s.title,
          goal: s.goal,
          minutesPerSession: s.minutesPerSession,
          days: s.days,
          stageWeeks: s.stageWeeks,
          stages: s.stages,
          currentStage: s.currentStage,
        })),
        sessions,
        reflections: reflections.map((r) => ({
          date: r.date,
          mood: r.mood,
          ...(typeof r.energy === 'number' ? { energy: r.energy } : {}),
          ...(typeof r.stress === 'number' ? { stress: r.stress } : {}),
        })),
        recoveryEnabled: Boolean(recoveryPlan?.enabled),
        recoveryPlan,
        riskWindows: detectedRiskWindows,
        memory: withoutPrivateNotes(memoryNotes),
        coachHistory: bridgeHistory,
        psychology: psychologyDigest,
        hourOfMs: (ms) => new Date(ms).getHours(),
      }),
    [
      date,
      facts.todayWeekday,
      hour,
      plan?.pacing,
      toneSetting,
      habits,
      streaks,
      checkins,
      tasks,
      goals,
      skills,
      sessions,
      reflections,
      recoveryPlan,
      detectedRiskWindows,
      memoryNotes,
      bridgeHistory,
      psychologyDigest,
    ],
  )

  const clinicalContext = useMemo<ClinicalContextV1 | null>(() => {
    if (!hasThoughtConsent && !notesConsentAt) return null
    let activeUserTurns = 0
    for (const session of therapySessions) {
      if (session.id === activeSessionId) {
        for (const t of session.turns) {
          if (t.role === 'user') activeUserTurns += 1
        }
        break
      }
    }
    return buildClinicalContext({
      today: date,
      mode: activeMode,
      userTurnCount: activeUserTurns,
      afterLapse: plan?.pacing === 'afterLapse',
      recoveryPlan,
      formulation,
      urges,
      thoughts,
      reviews,
      reflections,
      sessions: therapySessions,
      activeSessionId,
    })
  }, [
    hasThoughtConsent,
    notesConsentAt,
    date,
    activeMode,
    plan?.pacing,
    recoveryPlan,
    formulation,
    urges,
    thoughts,
    reviews,
    reflections,
    therapySessions,
    activeSessionId,
  ])

  useEffect(() => {
    const autoFacts = deriveAutoMemoryFacts({
      snapshot: chatSnapshot,
      pairs: habitPairs,
      bestWeekday: facts.bestWeekday,
      worstWeekday: facts.worstWeekday,
      weekdayRate: facts.weekdayRate,
      psychology: psychologyDigest,
    })
    syncAutoFacts(autoFacts)
  }, [chatSnapshot, habitPairs, facts.bestWeekday, facts.worstWeekday, facts.weekdayRate, psychologyDigest, syncAutoFacts])

  const smartBridge = useMemo<SmartBridgeView>(() => {
    const nowMs = Date.now()
    const dismissedSet = new Set(Object.entries(bridgeDismissedMap).filter(([, exp]) => exp > nowMs).map(([k]) => k))
    const appliedSet = new Set(Object.entries(bridgeAppliedMap).filter(([, exp]) => exp > nowMs).map(([k]) => k))
    const highUrgeToday = urges.some((u) => u.date === date && u.intensity >= 7)
    const raw = selectDailyBridges({
      snapshot: chatSnapshot,
      pairs: habitPairs,
      highUrgeToday,
      dismissedIds: dismissedSet,
      appliedIds: appliedSet,
      shieldDefaultTitle: ru.coachAi.bridge.shieldDefaultTitle,
      pairAnchorText: ru.coachAi.bridge.pairAnchor,
    })
    return {
      primary: raw.primary ? renderBridgeCandidate(raw.primary) : null,
      inbox: raw.inbox.map(renderBridgeCandidate),
      chips: raw.chips,
    }
  }, [chatSnapshot, habitPairs, urges, date, bridgeDismissedMap, bridgeAppliedMap])

  const recordBridgeEvent = useCallback(
    (
      event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed',
      actionKind: string,
    ) => recordBridgeEventRaw(event, actionKind, token),
    [recordBridgeEventRaw, token],
  )

  const dismissBridge = useCallback(
    (item: BridgeViewItem) => {
      dismissBridgeStore(item.id, item.action.kind)
      recordBridgeEvent('bridge_dismissed', item.action.kind)
    },
    [dismissBridgeStore, recordBridgeEvent],
  )

  // Синхронизация ритма (pacing) и обезличенных окон риска для упреждающих push-уведомлений с дебаунсом 10 с
  useEffect(() => {
    const pacing = plan?.pacing ?? null
    syncPacing(pacing, token, serverRiskWindows)
  }, [plan?.pacing, token, serverRiskWindows, syncPacing])

  // «Стол» Наставника обновляется при открытии и возвращении в приложение.
  useEffect(() => {
    if (!token || !aiSettings?.enabled) return
    const refresh = () => void syncAgent(token, { onTelemetry: recordBridgeEvent })
    refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [token, aiSettings?.enabled, syncAgent, recordBridgeEvent])

  const slot = getSlot(hour)
  const bKey = brief ? briefKey(brief) : ''
  const fullKey = brief ? `${date}:${slot}:${bKey}` : ''
  const isAi = Boolean(
    aiSettings?.enabled &&
    aiLine &&
    aiLine.key === fullKey &&
    aiLine.date === date
  )

  const line: CoachText | null = useMemo(
    () =>
      isAi && aiLine
        ? { text: aiLine.text, tone: primary ? TONE[primary.kind] : 'calm' }
        : primary
          ? renderLocal(primary, seed)
          : null,
    [isAi, aiLine, primary, seed],
  )

  const source: 'ai' | 'local' = isAi ? 'ai' : 'local'
  const slotKey = `${date}:${slot}`
  const dismissed = isNudgeDismissed(slotKey)
  const dismiss = useCallback(() => recordNudgeDismiss(slotKey, token), [recordNudgeDismiss, slotKey, token])
  const onNudgeAction = useCallback((actionKind: string) => recordNudgeAction(actionKind, token), [recordNudgeAction, token])
  const urgent = Boolean(plan?.urgent)
  const aiInsightsCards = (token && aiSettings?.enabled && aiInsights && aiInsights.week === targetWeek.week)
    ? aiInsights
    : null
  const aiMonthlyCard = (token && aiSettings?.enabled && aiMonthly && aiMonthly.month === targetMonth.month)
    ? aiMonthly
    : null

  const urgentShown = urgent && !dismissed && primary?.kind !== 'firstSteps' && primary?.kind !== 'allDone'
  const agentDesk = useMemo(
    () =>
      aiSettings?.enabled
        ? selectAgentDesk({
            agentState,
            nowMs: Date.now(),
            afterLapse: plan?.pacing === 'afterLapse',
            urgentActive: urgentShown,
            dismissedLoopIds: new Set(dismissedLoopIds),
            dismissedActionIds: new Set(dismissedActionIds),
            appliedAutoActions,
          })
        : null,
    [hourSlot, aiSettings?.enabled, agentState, plan?.pacing, urgentShown, dismissedLoopIds, dismissedActionIds, appliedAutoActions],
  )
  const markAgentLoopShown = useCallback((loopId: string) => markLoopShownRaw(loopId, token), [markLoopShownRaw, token])
  const dismissAgentLoop = useCallback((loopId: string) => dismissLoopRaw(loopId, token), [dismissLoopRaw, token])
  const applyAgentInstrument = useCallback(
    (instrument: AgentInstrument, onNavigate: (to: string) => void) =>
      applyInstrumentRaw(instrument, token, { onNavigate, onTelemetry: recordBridgeEvent }),
    [applyInstrumentRaw, token, recordBridgeEvent],
  )
  const dismissAgentInstrument = useCallback((actionId: string) => dismissInstrumentRaw(actionId, token), [dismissInstrumentRaw, token])
  const undoAgentAutoAction = useCallback((actionId: string) => undoAutoActionRaw(actionId, token), [undoAutoActionRaw, token])
  const dismissWeeklyBrief = useCallback((weekKey: string) => dismissWeeklyBriefRaw(weekKey, token), [dismissWeeklyBriefRaw, token])

  // Фиксируем показ активной срочной плашки один раз за слот для расчёта конверсии рычагов
  useEffect(() => {
    if (!urgent || dismissed || !line || !plan) return
    const actionHabitId =
      plan.action && 'habitId' in plan.action ? plan.action.habitId : undefined
    recordImpression(
      {
        slotKey,
        lever: plan.lever,
        pacing: plan.pacing,
        tone: toneSetting,
        slot,
        source,
        habitId: actionHabitId,
      },
      token,
    )
  }, [urgent, dismissed, line, plan, slotKey, toneSetting, slot, source, token, recordImpression])

  return useMemo(
    () => ({
      line,
      cards,
      aiInsights: aiInsightsCards,
      aiMonthly: aiMonthlyCard,
      brief,
      chatSnapshot,
      clinicalContext,
      smartBridge,
      dismissBridge,
      recordBridgeEvent,
      plan,
      source,
      urgent,
      dismissed,
      dismissNudge: dismiss,
      onNudgeAction,
      streakRisks,
      frictionItems,
      habitPairs,
      agentDesk,
      markAgentLoopShown,
      dismissAgentLoop,
      applyAgentInstrument,
      dismissAgentInstrument,
      undoAgentAutoAction,
      dismissWeeklyBrief,
    }),
    [
      line,
      cards,
      aiInsightsCards,
      aiMonthlyCard,
      brief,
      chatSnapshot,
      clinicalContext,
      smartBridge,
      dismissBridge,
      recordBridgeEvent,
      plan,
      source,
      urgent,
      dismissed,
      dismiss,
      onNudgeAction,
      streakRisks,
      frictionItems,
      habitPairs,
      agentDesk,
      markAgentLoopShown,
      dismissAgentLoop,
      applyAgentInstrument,
      dismissAgentInstrument,
      undoAgentAutoAction,
      dismissWeeklyBrief,
    ],
  )
}

const CoachContext = createContext<CoachView | null>(null)
const CoachInboxContext = createContext<boolean | null>(null)

/** Единый провайдер состояния Наставника для всех экранов и кнопок. */
export function CoachProvider({ children }: { children: ReactNode }) {
  const view = useComputeCoach()
  const hasInbox = view.smartBridge.inbox.length > 0
  return createElement(
    CoachContext.Provider,
    { value: view },
    createElement(CoachInboxContext.Provider, { value: hasInbox }, children),
  )
}

/** Узкая подписка только на наличие непрочитанных предложений Наставника (для кнопки в шапке). */
export function useHasCoachInbox(): boolean {
  const ctx = useContext(CoachInboxContext)
  if (ctx === null) throw new Error('useHasCoachInbox must be used within CoachProvider')
  return ctx
}

/** Готовая реплика дня и выводы Наставника из общего контекста. */
export function useCoach(): CoachView {
  const ctx = useContext(CoachContext)
  if (ctx === null) throw new Error('useCoach must be used within CoachProvider')
  return ctx
}
