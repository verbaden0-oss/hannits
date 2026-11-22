import { buildChatSnapshot, type ChatSnapshotV2 } from '../engine/coach/chatContext'
import type { PacingMode } from '../engine/coach/pacing'
import { buildTileAdvicePrompt, type TileAdviceTarget } from '../engine/coach/tileAdvice'
import { ru } from '../content/ru'
import { today, weekday } from '../engine/dates'
import type { CoachChatResult } from '../db/coach'
import { useCoachAiStore } from './coachAi'
import { useCoachMemoryStore } from './coachMemory'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { useRecoveryStore } from './recovery'
import { useSkillStore } from './skills'
import { useSyncStore } from './sync'
import { useTaskStore } from './tasks'

export type TileAdviceRequestResult =
  | { status: 'generated'; advice: string }
  | { status: 'disabled' | 'offline' | 'unavailable' }

type TileAdviceChatParams = {
  message: string
  history: []
  brief: null
  snapshot: ChatSnapshotV2
}

interface TileAdviceDependencies {
  enabled: () => boolean
  token: () => string | null
  owner: () => string | null
  online: () => boolean
  snapshot: () => ChatSnapshotV2
  send: (params: TileAdviceChatParams, token: string) => Promise<CoachChatResult | null>
  now?: () => number
}

const TILE_ADVICE_CACHE_TTL_MS = 15 * 60 * 1000
const TILE_ADVICE_CACHE_LIMIT = 32

/** Собирает тот же компактный контекст, что и чат; свободные дневники восстановления не добавляются. */
export function buildCoachTileSnapshot(): ChatSnapshotV2 {
  const habitState = useHabitStore.getState()
  const skillState = useSkillStore.getState()
  const goalState = useGoalStore.getState()
  const profileState = useProfileStore.getState()
  const recoveryPlan = useRecoveryStore.getState().plan
  const tasks = useTaskStore.getState().tasks
  const memoryState = useCoachMemoryStore.getState()
  const settings = useCoachAiStore.getState().settings
  const date = today()
  const savedPacing = settings?.pacing
  const pacing: PacingMode =
    savedPacing === 'afterLapse' || savedPacing === 'overload' || savedPacing === 'momentum' || savedPacing === 'steady'
      ? savedPacing
      : 'steady'

  return buildChatSnapshot({
    today: date,
    weekday: weekday(date),
    hour: new Date().getHours(),
    pacing,
    tone: settings?.tone ?? 'direct',
    habits: habitState.habits.map((habit) => ({
      id: habit.id,
      title: habit.title,
      mini: habit.mini,
      days: habit.weeklyTarget && habit.weeklyTarget >= 1 ? [] : habit.days,
      weeklyTarget: habit.weeklyTarget,
      time: habit.time,
      anchor: habit.anchor,
      fallback: habit.fallback,
      createdAt: habit.createdAt,
      archived: habit.archived,
      level: habit.level,
      levels: habit.progression.length,
      progression: habit.progression,
      current: habitState.streaks[habit.id]?.current ?? 0,
      paused: habitState.streaks[habit.id]?.paused ?? false,
      identity: habit.identity,
    })),
    checkins: habitState.checkins.map((checkin) => ({
      habitId: checkin.habitId,
      date: checkin.date,
      status: checkin.status,
      updatedAt: checkin.updatedAt,
    })),
    tasks: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      date: task.date,
      time: task.time,
      durationMin: task.durationMin,
      priority: task.priority,
      postponedCount: task.postponedCount,
      goalId: task.goalId,
      completedAt: task.completedAt,
      practiceKey: task.practiceKey,
    })),
    goals: goalState.goals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      status: goal.status,
      why: goal.why,
      targetDate: goal.targetDate,
      habitId: goal.habitId,
      skillId: goal.skillId,
      milestones: goal.milestones,
    })),
    skills: skillState.skills.map((skill) => ({
      id: skill.id,
      kind: skill.kind,
      title: skill.title,
      goal: skill.goal,
      minutesPerSession: skill.minutesPerSession,
      days: skill.days,
      stageWeeks: skill.stageWeeks,
      stages: skill.stages,
      currentStage: skill.currentStage,
    })),
    sessions: skillState.sessions.map((session) => ({
      skillId: session.skillId,
      date: session.date,
      minutes: session.minutes,
      focus: null,
      rating: session.rating,
    })),
    reflections: profileState.reflections.map((reflection) => ({
      date: reflection.date,
      mood: reflection.mood,
    })),
    recoveryEnabled: Boolean(recoveryPlan?.enabled),
    riskWindows: [],
    memory: memoryState.notes,
    coachHistory: memoryState.history,
    hourOfMs: (ms) => new Date(ms).getHours(),
  })
}

/** Создаёт кэшируемый запрос; ответы остаются только в памяти устройства и не попадают в историю чата. */
export function createTileAdviceRequester(dependencies: TileAdviceDependencies) {
  const cache = new Map<string, { advice: string; expiresAt: number }>()
  const inFlight = new Map<string, Promise<TileAdviceRequestResult>>()

  return async (target: TileAdviceTarget): Promise<TileAdviceRequestResult> => {
    if (!dependencies.enabled() || !dependencies.token()) return { status: 'disabled' }
    if (!dependencies.online()) return { status: 'offline' }

    const token = dependencies.token()
    if (!token) return { status: 'disabled' }

    let snapshot: ChatSnapshotV2
    try {
      snapshot = dependencies.snapshot()
    } catch {
      return { status: 'unavailable' }
    }

    const key = JSON.stringify([dependencies.owner(), target, snapshot])
    const now = dependencies.now ?? Date.now
    const cached = cache.get(key)
    if (cached && cached.expiresAt > now()) return { status: 'generated', advice: cached.advice }
    if (cached) cache.delete(key)

    const existing = inFlight.get(key)
    if (existing) return existing

    const request = (async (): Promise<TileAdviceRequestResult> => {
      try {
        const result = await dependencies.send(
          {
            message: buildTileAdvicePrompt(target, ru.coachAi.habitAdvice.tileAdvice.prompt),
            history: [],
            brief: null,
            snapshot,
          },
          token,
        )
        const advice = result?.reply?.replace(/\s+/g, ' ').trim()
        if (!result || result.crisis || !advice) return { status: 'unavailable' }

        const normalized = advice.slice(0, 420)
        cache.set(key, { advice: normalized, expiresAt: now() + TILE_ADVICE_CACHE_TTL_MS })
        while (cache.size > TILE_ADVICE_CACHE_LIMIT) {
          const oldestKey = cache.keys().next().value
          if (oldestKey === undefined) break
          cache.delete(oldestKey)
        }
        return { status: 'generated', advice: normalized }
      } catch {
        return { status: 'unavailable' }
      } finally {
        inFlight.delete(key)
      }
    })()

    inFlight.set(key, request)
    return request
  }
}

const requestWithDeepSeek = createTileAdviceRequester({
  enabled: () => Boolean(useCoachAiStore.getState().settings?.enabled),
  token: () => useSyncStore.getState().session?.token ?? null,
  owner: () => useSyncStore.getState().session?.userId ?? null,
  online: () => typeof navigator === 'undefined' || navigator.onLine,
  snapshot: buildCoachTileSnapshot,
  send: (params, token) => useCoachAiStore.getState().sendChatTurn(params, token),
})

export function requestTileAdvice(target: TileAdviceTarget): Promise<TileAdviceRequestResult> {
  return requestWithDeepSeek(target)
}
