/**
 * src/state/coachAi.ts — состояние ИИ-Наставника (Zustand).
 * Кэширование по слотам дня, отсечение ночных часов (00–05),
 * подстановка имени и управление согласием/настройками.
 */

import { create } from 'zustand'
import type { Lever } from '../engine/coach'
import { briefKey, type CoachBriefV1 } from '../engine/coach/brief'
import { detectCrisis } from '../engine/coach/crisis'
import { ru } from '../content/ru'
import {
  deleteCoachSettings,
  fetchCoachLine,
  fetchCoachThought,
  fetchCoachInsights,
  getCoachSettings,
  saveCoachSettings,
  updateCoachState,
  type CoachSettings,
  type CoachThoughtResult,
} from '../db/coach'
import type { WeeklyBriefV1, WeeklyInsightCard } from '../engine/coach/weekly'
import { readJSON, writeJSON } from './local'

const COACH_LINE_KEY = 'stride:coach-line'
const COACH_SETTINGS_KEY = 'stride:coach-settings'
const COACH_NUDGE_DISMISSED_KEY = 'stride:coach-nudge-dismissed'
const COACH_INSIGHTS_KEY = 'stride:coach-insights'
export const THOUGHT_CONSENT_KEY = 'stride:thought-consent'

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
}

interface CoachAiState {
  settings: CoachSettings | null
  line: CachedCoachLine | null
  pendingKey: string | null
  insights: CachedWeeklyInsights | null
  pendingInsightsWeek: string | null
  dismissedSlot: string | null
  hasThoughtConsent: boolean
  setThoughtConsent(accepted: boolean): void
  loadSettings(token: string | null): Promise<void>
  updateSettings(patch: Partial<CoachSettings>, token: string | null): Promise<void>
  disableCoach(token: string | null): Promise<void>
  ensureLine(brief: CoachBriefV1, token: string | null, userName?: string): Promise<void>
  ensureWeeklyInsights(targetWeek: { week: string }, brief: WeeklyBriefV1, token: string | null): Promise<void>
  dismissNudge(slotKey: string): void
  isNudgeDismissed(slotKey: string): boolean
  analyzeThought(thought: string, token: string | null, signal?: AbortSignal): Promise<CoachThoughtResult | null>
  syncPacing(pacing: string | null, token: string | null): void
  reset(): void
}

function isCachedLine(v: unknown): v is CachedCoachLine {
  if (!v || typeof v !== 'object') return false
  const c = v as Partial<CachedCoachLine>
  return (
    typeof c.date === 'string' &&
    typeof c.slot === 'string' &&
    typeof c.key === 'string' &&
    typeof c.text === 'string'
  )
}

function isCachedInsights(v: unknown): v is CachedWeeklyInsights {
  if (!v || typeof v !== 'object') return false
  const c = v as Partial<CachedWeeklyInsights>
  return typeof c.week === 'string' && Array.isArray(c.cards)
}

function isCoachSettings(v: unknown): v is CoachSettings {
  if (!v || typeof v !== 'object') return false
  const s = v as Partial<CoachSettings>
  return typeof s.enabled === 'boolean' && typeof s.push === 'boolean' && typeof s.tone === 'string'
}

let pacingTimeout: ReturnType<typeof setTimeout> | null = null

export const useCoachAiStore = create<CoachAiState>()((set, get) => {
  const initialCache = readJSON<CachedCoachLine>(COACH_LINE_KEY, isCachedLine)
  const initialInsights = readJSON<CachedWeeklyInsights>(COACH_INSIGHTS_KEY, isCachedInsights)
  const initialSettings = readJSON<CoachSettings>(COACH_SETTINGS_KEY, isCoachSettings)
  const initialDismissed = readJSON<string>(COACH_NUDGE_DISMISSED_KEY, (v): v is string => typeof v === 'string')
  const initialThoughtConsent = hasThoughtConsent()

  return {
    settings: initialSettings,
    line: initialCache,
    pendingKey: null,
    insights: initialInsights,
    pendingInsightsWeek: null,
    dismissedSlot: initialDismissed,
    hasThoughtConsent: initialThoughtConsent,

    setThoughtConsent(accepted: boolean) {
      writeJSON(THOUGHT_CONSENT_KEY, accepted)
      set({ hasThoughtConsent: accepted })
    },

    async loadSettings(token: string | null) {
      if (!token) return
      try {
        const settings = await getCoachSettings(token)
        writeJSON(COACH_SETTINGS_KEY, settings)
        set({ settings })
      } catch {
        // Ошибки соединения обрабатываются молча
      }
    },

    async updateSettings(patch: Partial<CoachSettings>, token: string | null) {
      const current = get().settings ?? {
        enabled: false,
        push: false,
        tone: 'direct',
        consent_at: null,
        pacing: null,
        pacing_at: null,
      }
      const updated: CoachSettings = {
        ...current,
        ...patch,
      }
      set({ settings: updated })
      writeJSON(COACH_SETTINGS_KEY, updated)

      if (token) {
        try {
          const saved = await saveCoachSettings(patch, token)
          writeJSON(COACH_SETTINGS_KEY, saved)
          set({ settings: saved })
        } catch {
          // Локальное состояние уже обновлено
        }
      }
    },

    async disableCoach(token: string | null) {
      const resetSettings: CoachSettings = {
        enabled: false,
        push: false,
        tone: 'direct',
        consent_at: null,
        pacing: null,
        pacing_at: null,
      }
      set({ settings: resetSettings, line: null, insights: null })
      writeJSON(COACH_SETTINGS_KEY, resetSettings)
      writeJSON(COACH_LINE_KEY, null)
      writeJSON(COACH_INSIGHTS_KEY, null)

      if (token) {
        try {
          await deleteCoachSettings(token)
        } catch {
          // Игнорируем сетевые ошибки при выключении
        }
      }
    },

    dismissNudge(slotKey: string) {
      set({ dismissedSlot: slotKey })
      writeJSON(COACH_NUDGE_DISMISSED_KEY, slotKey)
    },

    isNudgeDismissed(slotKey: string) {
      return get().dismissedSlot === slotKey
    },

    reset() {
      if (pacingTimeout) {
        clearTimeout(pacingTimeout)
        pacingTimeout = null
      }
      writeJSON(COACH_SETTINGS_KEY, null)
      writeJSON(COACH_LINE_KEY, null)
      writeJSON(COACH_INSIGHTS_KEY, null)
      writeJSON(COACH_NUDGE_DISMISSED_KEY, null)
      set({
        settings: null,
        line: null,
        pendingKey: null,
        insights: null,
        pendingInsightsWeek: null,
        dismissedSlot: null,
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

      // 7. Проверка кэша на диске
      const cached = readJSON<CachedCoachLine>(COACH_LINE_KEY, isCachedLine)
      if (cached && cached.key === fullKey && cached.date === brief.date) {
        set({ line: cached })
        return
      }

      // 8. Вызов API
      set({ pendingKey: fullKey })

      try {
        const result = await fetchCoachLine(brief, token)
        if (result && result.text) {
          const formatted = formatAiName(result.text, userName)
          const newLine: CachedCoachLine = {
            date: brief.date,
            slot,
            key: fullKey,
            text: formatted,
            lever: result.lever,
          }
          writeJSON(COACH_LINE_KEY, newLine)
          set({ line: newLine, pendingKey: null })
        } else {
          set({ pendingKey: null })
        }
      } catch {
        set({ pendingKey: null })
      }
    },

    async ensureWeeklyInsights(targetWeek: { week: string }, brief: WeeklyBriefV1, token: string | null) {
      const settings = get().settings
      if (!settings?.enabled) return
      if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) return

      const current = get().insights
      if (current && current.week === targetWeek.week) return

      if (get().pendingInsightsWeek === targetWeek.week) return
      set({ pendingInsightsWeek: targetWeek.week })

      try {
        const res = await fetchCoachInsights(targetWeek.week, brief, token)
        if (res && Array.isArray(res.cards) && res.cards.length === 3) {
          const cached: CachedWeeklyInsights = { week: targetWeek.week, cards: res.cards }
          writeJSON(COACH_INSIGHTS_KEY, cached)
          set({ insights: cached, pendingInsightsWeek: null })
        } else {
          set({ pendingInsightsWeek: null })
        }
      } catch {
        set({ pendingInsightsWeek: null })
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

    syncPacing(pacing: string | null, token: string | null) {
      if (pacingTimeout) {
        clearTimeout(pacingTimeout)
        pacingTimeout = null
      }
      if (!token) return
      const settings = get().settings
      const targetPacing = (settings?.enabled && settings?.push) ? pacing : null

      pacingTimeout = setTimeout(() => {
        void updateCoachState(targetPacing, token).catch(() => {})
      }, 10_000)
    },
  }
})
