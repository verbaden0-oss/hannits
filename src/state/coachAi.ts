/**
 * src/state/coachAi.ts — состояние ИИ-Наставника (Zustand).
 * Кэширование по слотам дня, отсечение ночных часов (00–05),
 * подстановка имени и управление согласием/настройками.
 */

import { create } from 'zustand'
import type { Lever, ServerRiskWindow } from '../engine/coach'
import type { MungerTendencyId } from '../engine/coach/munger-tendencies'
import type { GeneratedMungerExample } from '../engine/mungerTraining'
import { briefKey, type CoachBriefV1 } from '../engine/coach/brief'
import { inferChatMode } from '../engine/coach/chatMode'
import { assessCrisisTrajectory, detectCrisis } from '../engine/coach/crisis'
import { ru } from '../content/ru'
import {
  defaultCoachSettings,
  deleteCoachSettings,
  fetchCoachLine,
  fetchCoachLapseAnalysis,
  fetchCoachMonthly,
  fetchCoachThought,
  fetchCoachDistortionExercise,
  fetchCoachInsights,
  fetchHabitSuggestions,
  getCoachSettings,
  saveCoachSettings,
  sendCoachChatTurn,
  sendCoachEvent,
  streamCoachChatTurn,
  updateCoachState,
  type CoachChatResult,
  type CoachChatTurnParams,
  type CoachLapseInput,
  type CoachLapseResult,
  type CoachSettings,
  type CoachSuggestHabitsResult,
  type CoachThoughtResult,
} from '../db/coach'
import type { CoachSource } from '../db/types'
import type { MonthlyBriefV1 } from '../engine/coach/monthly'
import type { WeeklyBriefV1, WeeklyInsightCard } from '../engine/coach/weekly'
import { useCoachAgentStore } from './coachAgent'
import { useCoachMemoryStore } from './coachMemory'
import { readJSON, writeJSON } from './local'

const COACH_LINE_KEY = 'stride:coach-line'
const COACH_SETTINGS_KEY = 'stride:coach-settings'
const COACH_NUDGE_DISMISSED_KEY = 'stride:coach-nudge-dismissed'
const COACH_INSIGHTS_KEY = 'stride:coach-insights'
const COACH_MONTHLY_KEY = 'stride:coach-monthly'
const COACH_OUTCOMES_KEY = 'stride:coach-outcomes'
const COACH_LAST_SHOWN_KEY = 'stride:coach-last-shown'
export const THOUGHT_CONSENT_KEY = 'stride:thought-consent'

const OUTCOME_WINDOW_MS = 60 * 60 * 1000
/** Пауза перед повтором неудачного запроса выводов: иначе он уходил бы после каждой отметки. */
const REVIEW_RETRY_MS = 10 * 60 * 1000

export interface LeverOutcomeStat {
  wins: number
  trials: number
}

export type LeverOutcomeMap = Partial<Record<Lever, LeverOutcomeStat>>

export interface LastCoachImpression {
  slotKey: string
  lever: Lever | null
  pacing: string
  tone: 'soft' | 'direct' | 'hard'
  slot: CoachSlot
  source: 'ai' | 'local'
  shownAt: number
  habitId?: string
  resolved?: boolean
}

export function hasThoughtConsent(): boolean {
  return readJSON<boolean>(THOUGHT_CONSENT_KEY, (v): v is boolean => typeof v === 'boolean') === true
}

export function acceptThoughtConsent(): void {
  writeJSON(THOUGHT_CONSENT_KEY, true)
}

export type CoachSlot = 'morning' | 'day' | 'evening' | 'night'

export function getSlot(hour: number): CoachSlot {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'day'
  if (hour >= 18) return 'evening'
  return 'night'
}

export function formatAiName(text: string, name?: string): string {
  const trimmedName = name?.trim()
  if (trimmedName) {
    return text.replace(/\{name\}/g, trimmedName)
  }
  let cleaned = text
    .replace(/\{name\},\s*/g, '')
    .replace(/,\s*\{name\}/g, '')
    .replace(/\{name\}/g, '')
    .trim()
  if (cleaned.length > 0) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
  }
  return cleaned
}

export interface CachedCoachLine {
  date: string
  slot: CoachSlot
  key: string
  text: string
  lever: Lever | null
}

export interface CachedWeeklyInsights {
  week: string
  cards: WeeklyInsightCard[]
  sources?: CoachSource[]
}

export interface CachedMonthlySummary {
  month: string
  letter: string
  sources?: CoachSource[]
}

interface CoachAiState {
  settings: CoachSettings | null
  /** Идёт запись согласия: другие изменения настроек ждут ответа сервера. */
  consentBusy: boolean
  line: CachedCoachLine | null
  pendingKey: string | null
  insights: CachedWeeklyInsights | null
  pendingInsightsWeek: string | null
  monthly: CachedMonthlySummary | null
  pendingMonthly: string | null
  dismissedSlot: string | null
  hasThoughtConsent: boolean
  outcomes: LeverOutcomeMap
  lastImpression: LastCoachImpression | null
  setThoughtConsent(accepted: boolean): void
  loadSettings(token: string | null): Promise<void>
  /** Сервер выдал новый ключ тому же аккаунту: настройки и готовые выводы остаются. */
  adoptToken(previous: string, next: string): void
  updateSettings(patch: Partial<CoachSettings>, token: string | null): Promise<void>
  /** Разрешить или запретить Наставнику читать заметки и личные записи. true — сервер подтвердил. */
  setNotesConsent(token: string | null, allowed: boolean): Promise<boolean>
  /** Вести «Карту личности» в Obsidian. true — сервер подтвердил. */
  setPersonaMap(token: string | null, enabled: boolean): Promise<boolean>
  /** Выключить Наставника и удалить его данные на сервере. false — сервер не подтвердил, всё осталось как было. */
  disableCoach(token: string | null): Promise<boolean>
  ensureLine(brief: CoachBriefV1, token: string | null, userName?: string): Promise<void>
  ensureWeeklyInsights(targetWeek: { week: string }, brief: WeeklyBriefV1, token: string | null): Promise<void>
  ensureMonthlySummary(month: string, brief: MonthlyBriefV1, token: string | null): Promise<void>
  dismissNudge(slotKey: string): void
  isNudgeDismissed(slotKey: string): boolean
  recordImpression(params: Omit<LastCoachImpression, 'shownAt' | 'resolved'>, token: string | null, nowMs?: number): void
  recordNudgeAction(actionKind: string, token: string | null): void
  recordNudgeDismiss(slotKey: string, token: string | null): void
  recordHabitCheckinOutcome(habitId: string, nowMs?: number): void
  analyzeThought(thought: string, token: string | null, signal?: AbortSignal): Promise<CoachThoughtResult | null>
  analyzeLapse(input: CoachLapseInput, token: string | null, signal?: AbortSignal): Promise<CoachLapseResult | null>
  suggestHabits(goalTitle: string, token: string | null, signal?: AbortSignal): Promise<CoachSuggestHabitsResult | null>
  generateDistortionExercise(
    tendencyId: MungerTendencyId,
    token: string | null,
    signal?: AbortSignal,
  ): Promise<GeneratedMungerExample | null>
  sendChatTurn(
    params: CoachChatTurnParams,
    token: string | null,
    signal?: AbortSignal,
  ): Promise<CoachChatResult | null>
  streamChatTurn(
    params: CoachChatTurnParams,
    token: string | null,
    onDelta: (delta: string, reset?: boolean) => void,
    signal?: AbortSignal,
  ): Promise<CoachChatResult | null>
  recordBridgeEvent(
    event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed',
    actionKind: string,
    token: string | null,
  ): void
  syncPacing(pacing: string | null, token: string | null, riskWindows?: readonly ServerRiskWindow[]): void
  /** `keepMemory` — выход с сохранением данных на устройстве: память Наставника остаётся. */
  reset(options?: { keepMemory?: boolean }): void
}

function isCachedInsights(v: unknown): v is CachedWeeklyInsights {
  if (!v || typeof v !== 'object') return false
  const c = v as Partial<CachedWeeklyInsights>
  return typeof c.week === 'string' && Array.isArray(c.cards)
}

function isCachedMonthly(v: unknown): v is CachedMonthlySummary {
  if (!v || typeof v !== 'object') return false
  const c = v as Partial<CachedMonthlySummary>
  return typeof c.month === 'string' && typeof c.letter === 'string'
}

function isCoachSettings(v: unknown): v is CoachSettings {
  if (!v || typeof v !== 'object') return false
  const s = v as Partial<CoachSettings>
  return typeof s.enabled === 'boolean' && typeof s.push === 'boolean' && typeof s.tone === 'string'
}

function isOutcomeMap(v: unknown): v is LeverOutcomeMap {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function isLastImpression(v: unknown): v is LastCoachImpression {
  if (!v || typeof v !== 'object') return false
  const o = v as Partial<LastCoachImpression>
  return typeof o.slotKey === 'string' && typeof o.shownAt === 'number' && typeof o.pacing === 'string'
}

function recordLocalLeverStat(current: LeverOutcomeMap, lever: Lever | null, won: boolean): LeverOutcomeMap {
  if (!lever) return current
  const prev = current[lever] ?? { wins: 0, trials: 0 }
  const next: LeverOutcomeMap = {
    ...current,
    [lever]: {
      wins: prev.wins + (won ? 1 : 0),
      trials: prev.trials + 1,
    },
  }
  writeJSON(COACH_OUTCOMES_KEY, next)
  return next
}

let pacingTimeout: ReturnType<typeof setTimeout> | null = null
let lastKnownToken: string | null = null

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/** Кризис проверяем на устройстве до любого обращения к сети. */
function crisisCheck(params: CoachChatTurnParams): CoachChatResult | null {
  const thoughtPieces = params.thoughtContext
    ? [params.thoughtContext.situation, params.thoughtContext.automaticThought, params.thoughtContext.emotions]
    : []
  const check = assessCrisisTrajectory({
    currentText: [params.message, ...thoughtPieces].join(' '),
    recentUserTexts: params.history.filter((m) => m.role === 'user').map((m) => m.text),
    directPhrases: ru.coachAi.lexicon.crisis,
    urgentPhrases: ru.coachAi.lexicon.cssrsUrgent,
    hopelessnessPhrases: ru.coachAi.lexicon.cssrsHopelessness,
    acuteLossPhrases: ru.coachAi.lexicon.cssrsAcuteLoss,
  })
  return check.crisis ? { crisis: true, crisisLevel: check.level } : null
}

function withChatMode(params: CoachChatTurnParams): CoachChatTurnParams {
  if (!params.clinicalContext) return params
  const mode = inferChatMode(params.message, Boolean(params.thoughtContext), ru.coachAi.lexicon.chatModes)
  return { ...params, clinicalContext: { ...params.clinicalContext, mode } }
}

export const useCoachAiStore = create<CoachAiState>()((set, get) => {
  // Реплика дня может опираться на личные записи — на диске её не держим.
  writeJSON(COACH_LINE_KEY, null)
  const initialInsights = readJSON<CachedWeeklyInsights>(COACH_INSIGHTS_KEY, isCachedInsights)
  const initialMonthly = readJSON<CachedMonthlySummary>(COACH_MONTHLY_KEY, isCachedMonthly)
  const initialSettings = readJSON<CoachSettings>(COACH_SETTINGS_KEY, isCoachSettings)
  const initialDismissed = readJSON<string>(COACH_NUDGE_DISMISSED_KEY, (v): v is string => typeof v === 'string')
  const initialThoughtConsent = hasThoughtConsent()
  const initialOutcomes = readJSON<LeverOutcomeMap>(COACH_OUTCOMES_KEY, isOutcomeMap) ?? {}
  const initialImpression = readJSON<LastCoachImpression>(COACH_LAST_SHOWN_KEY, isLastImpression)

  /** Токен, для которого загружены настройки: ответы для прежнего аккаунта отбрасываются. */
  let settingsToken: string | null = null
  /** Токен, чьи настройки подтвердил сервер (а не кэш устройства). */
  let confirmedToken: string | null = null
  let settingsRequest = 0
  /** Растёт при смене согласия или выходе: ответы ИИ, начатые раньше, не показываем. */
  let epoch = 0
  /** До какого времени не повторять запрос выводов недели или месяца. */
  const reviewRetryAt = new Map<string, number>()
  const reviewPaused = (key: string) => (reviewRetryAt.get(key) ?? 0) > Date.now()
  const pauseReview = (key: string) => reviewRetryAt.set(key, Date.now() + REVIEW_RETRY_MS)

  /** Убрать всё, что ИИ написал при прежнем согласии. */
  const dropAiResults = () => {
    epoch++
    reviewRetryAt.clear()
    for (const key of [COACH_LINE_KEY, COACH_INSIGHTS_KEY, COACH_MONTHLY_KEY]) writeJSON(key, null)
    set({ line: null, pendingKey: null, insights: null, pendingInsightsWeek: null, monthly: null, pendingMonthly: null })
    useCoachAgentStore.getState().clear()
  }

  const applySettings = (next: CoachSettings) => {
    const prev = get().settings
    if ((prev?.notesConsentAt ?? null) !== next.notesConsentAt || (prev?.enabled && !next.enabled)) dropAiResults()
    writeJSON(COACH_SETTINGS_KEY, next)
    set({ settings: next })
  }

  /** Согласие меняется только по ответу сервера: до него на экране прежнее значение. */
  const saveConsent = async (
    token: string,
    patch: { notesConsent: boolean } | { personaMap: boolean },
    confirmed: (saved: CoachSettings) => boolean,
  ): Promise<boolean> => {
    const request = ++settingsRequest
    set({ consentBusy: true })
    try {
      const saved = await saveCoachSettings(patch, token)
      // Смена аккаунта и выход увеличивают номер запроса; новый ключ того же аккаунта — нет.
      if (request !== settingsRequest) return false
      applySettings(saved)
      return confirmed(saved)
    } catch {
      return false
    } finally {
      if (request === settingsRequest) set({ consentBusy: false })
    }
  }

  /** Письма и выводы с личными источниками живут только в памяти, без записи на диск. */
  const canCache = (settings: CoachSettings, sources: CoachSource[] | undefined) =>
    confirmedToken !== null && confirmedToken === settingsToken && !settings.notesConsentAt && !sources?.length

  return {
    // Из кэша нельзя узнать, действует ли согласие сейчас: ждём ответа сервера.
    settings: initialSettings && { ...defaultCoachSettings, ...initialSettings, notesAvailable: false, notesConsentAt: null },
    consentBusy: false,
    line: null,
    pendingKey: null,
    insights: initialInsights,
    pendingInsightsWeek: null,
    monthly: initialMonthly,
    pendingMonthly: null,
    dismissedSlot: initialDismissed,
    hasThoughtConsent: initialThoughtConsent,
    outcomes: initialOutcomes,
    lastImpression: initialImpression,

    setThoughtConsent(accepted: boolean) {
      writeJSON(THOUGHT_CONSENT_KEY, accepted)
      set({ hasThoughtConsent: accepted })
    },

    adoptToken(previous, next) {
      if (settingsToken === previous) settingsToken = next
      if (confirmedToken === previous) confirmedToken = next
      if (lastKnownToken === previous) lastKnownToken = next
    },

    async loadSettings(token: string | null) {
      if (token !== settingsToken) {
        settingsRequest++
        confirmedToken = null
        if (settingsToken || !token) {
          dropAiResults()
          set({ settings: null, consentBusy: false })
          writeJSON(COACH_SETTINGS_KEY, null)
        }
        settingsToken = token
      }
      if (!token || get().consentBusy) return
      lastKnownToken = token
      const request = ++settingsRequest
      try {
        const settings = await getCoachSettings(token)
        if (request !== settingsRequest) return
        confirmedToken = settingsToken
        applySettings(settings)
      } catch {
        // Ошибки соединения обрабатываются молча
      }
    },

    async updateSettings(patch: Partial<CoachSettings>, token: string | null) {
      if (get().consentBusy || (settingsToken && token !== settingsToken)) return
      const request = ++settingsRequest
      applySettings({ ...(get().settings ?? defaultCoachSettings), ...patch })
      if (!token) return
      try {
        const saved = await saveCoachSettings(patch, token)
        if (request === settingsRequest) applySettings(saved)
      } catch {
        // Локальное состояние уже обновлено
      }
    },

    async setNotesConsent(token, allowed) {
      const settings = get().settings
      if (!token || token !== settingsToken || !settings?.notesAvailable || (allowed && !settings.enabled) || get().consentBusy) return false
      return saveConsent(token, { notesConsent: allowed }, (saved) => saved.notesAvailable && Boolean(saved.notesConsentAt) === allowed)
    },

    async setPersonaMap(token, enabled) {
      const settings = get().settings
      if (!token || token !== settingsToken || (enabled && !settings?.notesConsentAt) || get().consentBusy) return false
      return saveConsent(token, { personaMap: enabled }, (saved) => saved.personaMap === enabled)
    },

    async disableCoach(token: string | null) {
      if (get().consentBusy || (settingsToken && token !== settingsToken)) return false
      const request = ++settingsRequest
      set({ consentBusy: true })
      try {
        if (token) await deleteCoachSettings(token)
        if (request !== settingsRequest) return true
        dropAiResults()
        applySettings({ ...defaultCoachSettings, notesAvailable: get().settings?.notesAvailable === true })
        set({ outcomes: {}, lastImpression: null })
        writeJSON(COACH_OUTCOMES_KEY, null)
        writeJSON(COACH_LAST_SHOWN_KEY, null)
        return true
      } catch {
        return false
      } finally {
        if (request === settingsRequest) set({ consentBusy: false })
      }
    },

    dismissNudge(slotKey: string) {
      set({ dismissedSlot: slotKey })
      writeJSON(COACH_NUDGE_DISMISSED_KEY, slotKey)
    },

    isNudgeDismissed(slotKey: string) {
      return get().dismissedSlot === slotKey
    },

    recordImpression(params, token, nowMs = Date.now()) {
      if (token) lastKnownToken = token
      const current = get().lastImpression
      if (current && current.slotKey === params.slotKey && current.lever === params.lever && current.source === params.source) {
        return
      }
      const next: LastCoachImpression = { ...params, shownAt: nowMs, resolved: false }
      writeJSON(COACH_LAST_SHOWN_KEY, next)
      set({ lastImpression: next })
      if (token && get().settings?.enabled) {
        void sendCoachEvent(
          {
            event: 'nudge_shown',
            lever: params.lever,
            pacing: params.pacing,
            tone: params.tone,
            slot: params.slot,
            source: params.source,
          },
          token,
        )
      }
    },

    recordNudgeAction(actionKind: string, token: string | null) {
      if (token) lastKnownToken = token
      const imp = get().lastImpression
      if (!imp) return
      const outcomes = imp.resolved ? get().outcomes : recordLocalLeverStat(get().outcomes, imp.lever, true)
      const resolvedImp: LastCoachImpression = { ...imp, resolved: true }
      writeJSON(COACH_LAST_SHOWN_KEY, resolvedImp)
      set({ outcomes, lastImpression: resolvedImp })
      const activeToken = token ?? lastKnownToken
      if (activeToken && get().settings?.enabled) {
        void sendCoachEvent(
          {
            event: 'nudge_action',
            lever: imp.lever,
            pacing: imp.pacing,
            tone: imp.tone,
            slot: imp.slot,
            source: imp.source,
            outcome: actionKind,
          },
          activeToken,
        )
      }
    },

    recordNudgeDismiss(slotKey: string, token: string | null) {
      if (token) lastKnownToken = token
      get().dismissNudge(slotKey)
      const imp = get().lastImpression
      if (!imp) return
      const outcomes = imp.resolved ? get().outcomes : recordLocalLeverStat(get().outcomes, imp.lever, false)
      const resolvedImp: LastCoachImpression = { ...imp, resolved: true }
      writeJSON(COACH_LAST_SHOWN_KEY, resolvedImp)
      set({ outcomes, lastImpression: resolvedImp })
      const activeToken = token ?? lastKnownToken
      if (activeToken && get().settings?.enabled) {
        void sendCoachEvent(
          {
            event: 'nudge_dismissed',
            lever: imp.lever,
            pacing: imp.pacing,
            tone: imp.tone,
            slot: imp.slot,
            source: imp.source,
            outcome: 'dismissed',
          },
          activeToken,
        )
      }
    },

    recordHabitCheckinOutcome(habitId: string, nowMs = Date.now()) {
      const imp = get().lastImpression
      if (!imp || imp.resolved) return
      if (nowMs - imp.shownAt > OUTCOME_WINDOW_MS || nowMs < imp.shownAt) return
      if (imp.habitId && imp.habitId !== habitId) return
      const outcomes = recordLocalLeverStat(get().outcomes, imp.lever, true)
      const resolvedImp: LastCoachImpression = { ...imp, resolved: true }
      writeJSON(COACH_LAST_SHOWN_KEY, resolvedImp)
      set({ outcomes, lastImpression: resolvedImp })
      if (lastKnownToken && get().settings?.enabled) {
        void sendCoachEvent(
          {
            event: 'nudge_outcome',
            lever: imp.lever,
            pacing: imp.pacing,
            tone: imp.tone,
            slot: imp.slot,
            source: imp.source,
            outcome: 'completed_1h',
          },
          lastKnownToken,
        )
      }
    },

    reset(options) {
      settingsRequest++
      epoch++
      reviewRetryAt.clear()
      settingsToken = null
      confirmedToken = null
      if (pacingTimeout) {
        clearTimeout(pacingTimeout)
        pacingTimeout = null
      }
      lastKnownToken = null
      writeJSON(COACH_SETTINGS_KEY, null)
      writeJSON(COACH_LINE_KEY, null)
      writeJSON(COACH_INSIGHTS_KEY, null)
      writeJSON(COACH_MONTHLY_KEY, null)
      writeJSON(COACH_NUDGE_DISMISSED_KEY, null)
      writeJSON(COACH_OUTCOMES_KEY, null)
      writeJSON(COACH_LAST_SHOWN_KEY, null)
      writeJSON(THOUGHT_CONSENT_KEY, null)
      if (!options?.keepMemory) useCoachMemoryStore.getState().resetAll()
      useCoachAgentStore.getState().clear()
      set({
        settings: null,
        consentBusy: false,
        line: null,
        pendingKey: null,
        insights: null,
        pendingInsightsWeek: null,
        monthly: null,
        pendingMonthly: null,
        dismissedSlot: null,
        outcomes: {},
        lastImpression: null,
        hasThoughtConsent: hasThoughtConsent(),
      })
    },

    async ensureLine(brief: CoachBriefV1, token: string | null, userName?: string) {
      // 1. Проверка ночных часов (00-05) — ночью ИИ не вызывается
      const slot = getSlot(brief.hour)
      if (slot === 'night') return

      // 2. Проверка включения в настройках
      const settings = get().settings
      if (!settings?.enabled) return

      // 3. Проверка сети и токена сессии
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return
      if (!token) return

      // 4. Формирование составного ключа слота
      const bKey = briefKey(brief)
      const fullKey = `${brief.date}:${slot}:${bKey}`

      // 5. Проверка текущей строки в памяти
      const currentLine = get().line
      if (currentLine && currentLine.key === fullKey && currentLine.date === brief.date) {
        return
      }

      // 6. Проверка in-flight запроса
      if (get().pendingKey === fullKey) return

      // 7. Вызов API
      const started = epoch
      const isCurrent = () => started === epoch && get().pendingKey === fullKey
      set({ pendingKey: fullKey })

      try {
        const result = await fetchCoachLine(brief, token)
        if (!isCurrent()) return
        if (result && result.text) {
          const formatted = formatAiName(result.text, userName)
          const newLine: CachedCoachLine = {
            date: brief.date,
            slot,
            key: fullKey,
            text: formatted,
            lever: result.lever,
          }
          set({ line: newLine, pendingKey: null })
        } else {
          set({ pendingKey: null })
        }
      } catch {
        if (isCurrent()) set({ pendingKey: null })
      }
    },

    async ensureWeeklyInsights(targetWeek: { week: string }, brief: WeeklyBriefV1, token: string | null) {
      const settings = get().settings
      if (!settings?.enabled) return
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) return

      const current = get().insights
      if (current && current.week === targetWeek.week) return

      const retryKey = `week:${targetWeek.week}`
      if (get().pendingInsightsWeek === targetWeek.week || reviewPaused(retryKey)) return
      const started = epoch
      set({ pendingInsightsWeek: targetWeek.week })

      try {
        const res = await fetchCoachInsights(targetWeek.week, brief, token)
        if (started !== epoch) return
        if (res && Array.isArray(res.cards) && res.cards.length === 3) {
          const cached: CachedWeeklyInsights = { week: targetWeek.week, cards: res.cards, sources: res.sources }
          writeJSON(COACH_INSIGHTS_KEY, canCache(settings, res.sources) ? cached : null)
          set({ insights: cached, pendingInsightsWeek: null })
        } else {
          pauseReview(retryKey)
          set({ pendingInsightsWeek: null })
        }
      } catch {
        if (started !== epoch) return
        pauseReview(retryKey)
        set({ pendingInsightsWeek: null })
      }
    },

    async ensureMonthlySummary(month: string, brief: MonthlyBriefV1, token: string | null) {
      const settings = get().settings
      if (!settings?.enabled) return
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) return

      const current = get().monthly
      if (current && current.month === month) return
      const retryKey = `month:${month}`
      if (get().pendingMonthly === month || reviewPaused(retryKey)) return
      const started = epoch
      set({ pendingMonthly: month })

      try {
        const res = await fetchCoachMonthly(month, brief, token)
        if (started !== epoch) return
        if (res && res.letter) {
          const cached: CachedMonthlySummary = { month, letter: res.letter, sources: res.sources }
          writeJSON(COACH_MONTHLY_KEY, canCache(settings, res.sources) ? cached : null)
          set({ monthly: cached, pendingMonthly: null })
        } else {
          pauseReview(retryKey)
          set({ pendingMonthly: null })
        }
      } catch {
        if (started !== epoch) return
        pauseReview(retryKey)
        set({ pendingMonthly: null })
      }
    },

    async analyzeThought(thought: string, token: string | null, signal?: AbortSignal): Promise<CoachThoughtResult | null> {
      // 1. Проверка кризиса на устройстве до любого обращения к сети
      if (detectCrisis(thought, ru.coachAi.lexicon.crisis)) {
        return { crisis: true }
      }

      // 2. Если нет токена или офлайн — сетевой запрос не отправляется
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return null
      }

      return fetchCoachThought(thought, token, signal)
    },

    async analyzeLapse(input: CoachLapseInput, token: string | null, signal?: AbortSignal): Promise<CoachLapseResult | null> {
      const joined = [input.whatHappened, input.triggers, input.thoughts, input.feelings, input.whatHelped]
        .filter(Boolean)
        .join(' ')
      if (detectCrisis(joined, ru.coachAi.lexicon.crisis)) {
        return { crisis: true }
      }
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return null
      }
      return fetchCoachLapseAnalysis(input, token, signal)
    },

    async suggestHabits(goalTitle: string, token: string | null, signal?: AbortSignal): Promise<CoachSuggestHabitsResult | null> {
      if (detectCrisis(goalTitle, ru.coachAi.lexicon.crisis)) {
        return { crisis: true, habits: [] }
      }
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return null
      }
      return fetchHabitSuggestions(goalTitle, token, signal)
    },

    async generateDistortionExercise(
      tendencyId: MungerTendencyId,
      token: string | null,
      signal?: AbortSignal,
    ): Promise<GeneratedMungerExample | null> {
      if (!get().settings?.enabled || !token || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return null
      }
      return fetchCoachDistortionExercise(tendencyId, token, signal)
    },

    async sendChatTurn(
      params: CoachChatTurnParams,
      token: string | null,
      signal?: AbortSignal,
    ): Promise<CoachChatResult | null> {
      const crisis = crisisCheck(params)
      if (crisis) return crisis
      if (!token || (settingsToken && settingsToken !== token) || !get().settings?.enabled || isOffline()) return null
      const started = epoch
      const result = await sendCoachChatTurn(withChatMode(params), token, signal)
      return started === epoch ? result : null
    },

    async streamChatTurn(
      params: CoachChatTurnParams,
      token: string | null,
      onDelta: (delta: string, reset?: boolean) => void,
      signal?: AbortSignal,
    ): Promise<CoachChatResult | null> {
      const crisis = crisisCheck(params)
      if (crisis) return crisis
      if (!token || (settingsToken && settingsToken !== token) || !get().settings?.enabled || isOffline()) return null
      const started = epoch
      const onCurrentDelta = (delta: string, reset?: boolean) => {
        if (started === epoch) onDelta(delta, reset)
      }
      const result = await streamCoachChatTurn(withChatMode(params), token, onCurrentDelta, signal)
      return started === epoch ? result : null
    },

    recordBridgeEvent(
      event: 'bridge_applied' | 'bridge_undone' | 'bridge_dismissed',
      actionKind: string,
      token: string | null,
    ) {
      const activeToken = token ?? lastKnownToken
      if (!activeToken || !get().settings?.enabled) return
      void sendCoachEvent(
        {
          event,
          outcome: actionKind,
          source: 'ai',
        },
        activeToken,
      )
    },

    syncPacing(pacing: string | null, token: string | null, riskWindows?: readonly ServerRiskWindow[]) {
      if (pacingTimeout) {
        clearTimeout(pacingTimeout)
        pacingTimeout = null
      }
      if (!token) return
      const settings = get().settings
      const active = Boolean(settings?.enabled && settings?.push)
      const targetPacing = active ? pacing : null
      const targetWindows = active ? (riskWindows ?? []) : []

      pacingTimeout = setTimeout(() => {
        void updateCoachState(targetPacing, token, targetWindows).catch(() => {})
      }, 10_000)
    },
  }
})
