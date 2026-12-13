import { create } from 'zustand'
import { db } from '../db/schema'
import type { Profile, Reflection } from '../db/types'
import { today } from '../engine/dates'
import { evaluateAchievements, type AchievementContext } from '../engine/rewards'
import { computeStreak } from '../engine/streak'
import { useUiStore } from './ui'
import { useDeviceStore } from './device'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { ru } from '../content/ru'

const defaultProfile = (): Profile => ({
  id: 'me',
  name: '',
  identity: null,
  achievements: {},
  levelsUpped: 0,
  settings: { reminderTime: null },
  onboarded: false,
  createdAt: today(),
})

/** Контекст достижений: использует уже загруженные сторы без лишних full-table сканов IndexedDB. */
async function achievementContext(): Promise<AchievementContext> {
  const habitState = useHabitStore.getState()
  const skillState = useSkillStore.getState()
  const profileState = useProfileStore.getState()

  const [habits, checkins, skills, reflections] = await Promise.all([
    habitState.loaded ? Promise.resolve(habitState.habits) : db.habits.toArray(),
    habitState.loaded ? Promise.resolve(habitState.checkins) : db.checkins.toArray(),
    skillState.loaded ? Promise.resolve(skillState.skills) : db.skills.toArray(),
    profileState.loaded ? Promise.resolve(profileState.reflections.length) : db.reflections.count(),
  ])

  let totalCheckins = 0
  const checkinsByHabit = new Map<string, Array<{ date: string; status: 'done' | 'mini' | 'miss' | 'freeze' | 'progress' }>>()
  for (const c of checkins) {
    if (c.status === 'done' || c.status === 'mini') totalCheckins++
    let list = checkinsByHabit.get(c.habitId)
    if (!list) {
      list = []
      checkinsByHabit.set(c.habitId, list)
    }
    list.push({ date: c.date, status: c.status })
  }

  const date = today()
  let bestStreak = 0
  for (const habit of habits) {
    const cached = habitState.loaded && !(habit.weeklyTarget && habit.weeklyTarget >= 1)
      ? habitState.streaks[habit.id]
      : undefined
    if (cached) {
      bestStreak = Math.max(bestStreak, cached.best)
    } else {
      const entries = checkinsByHabit.get(habit.id) ?? []
      const streak = computeStreak(habit.days, entries, date, habit.createdAt)
      bestStreak = Math.max(bestStreak, streak.best)
    }
  }

  const profile = profileState.loaded ? profileState.profile : await db.profile.get('me')
  return {
    totalCheckins,
    bestStreak,
    stagesCompleted: skills.filter((s) => s.currentStage >= s.stages.length).length,
    // Старый счётчик профиля (до 2026-11-18) + счётчики привычек: они синхронизируются без потерь.
    levelsUpped: (profile?.levelsUpped ?? 0) + habits.reduce((sum, h) => sum + (h.levelUps ?? 0), 0),
    reflections,
  }
}

interface ProfileState {
  loaded: boolean
  profile: Profile
  reflections: Reflection[]
  load(): Promise<void>
  update(patch: Partial<Profile>): Promise<void>
  /** Личная отметка состояния — одна синхронизируемая запись на дату. */
  recordReflection(
    mood: number,
    note?: string | null,
    metrics?: Partial<Pick<Reflection, 'energy' | 'stress'>>,
  ): Promise<void>
  /** Выдаёт новые достижения по правилам; возвращает их id. */
  grantAchievements(): Promise<string[]>
}

export const useProfileStore = create<ProfileState>()((set, get) => ({
  loaded: false,
  profile: defaultProfile(),
  reflections: [],

  async load() {
    const [profile, reflections] = await Promise.all([db.profile.get('me'), db.reflections.toArray()])
    const current = profile ?? defaultProfile()
    if (!profile) await db.profile.put(current)
    // Миграция: если в профиле остались старые горячие поля (Z3), переносим их в deviceStore.
    // Полей больше нет в типе Profile, но они могут лежать в БД — читаем как unknown и проверяем форму.
    const device = useDeviceStore.getState()
    if (profile) {
      const legacy: Record<string, unknown> = Object.fromEntries(Object.entries(profile))
      if (typeof legacy.lastSurpriseAt === 'string') device.setLastSurpriseAt(legacy.lastSurpriseAt)
      if (typeof legacy.lastRollWon === 'boolean') device.setLastRollWon(legacy.lastRollWon)
    }
    set({ profile: current, reflections, loaded: true })
  },

  async update(patch) {
    const updated = await db.transaction('rw', db.profile, async () => {
      const current = (await db.profile.get('me')) ?? get().profile
      const next: Profile = { ...current, ...patch, id: 'me' }
      await db.profile.put(next)
      return next
    })
    set({ profile: updated })
  },

  async recordReflection(mood, note = null, metrics) {
    const date = today()
    const previous = await db.reflections.get(date)
    const clamp = (value: number) => Math.min(5, Math.max(1, Math.round(value)))
    const reflection: Reflection = {
      ...previous,
      date,
      mood: clamp(mood),
      note,
      ...(metrics?.energy !== undefined
        ? { energy: clamp(metrics.energy) }
        : previous?.energy !== undefined ? { energy: previous.energy } : {}),
      ...(metrics?.stress !== undefined
        ? { stress: clamp(metrics.stress) }
        : previous?.stress !== undefined ? { stress: previous.stress } : {}),
    }
    await db.reflections.put(reflection)
    const reflections = await db.reflections.toArray()
    set({ reflections })
    await get().grantAchievements()
  },

  async grantAchievements() {
    const ctx = await achievementContext()
    // Проверка и запись — одной транзакцией: две отметки подряд не выдают награду дважды и не стирают правки профиля.
    const { fresh, updated } = await db.transaction('rw', db.profile, async () => {
      const profile = (await db.profile.get('me')) ?? get().profile
      const earned = evaluateAchievements(ctx, Object.keys(profile.achievements))
      if (earned.length === 0) return { fresh: earned, updated: profile }
      const date = today()
      const achievements = { ...profile.achievements }
      for (const id of earned) achievements[id] = date
      const next = { ...profile, achievements }
      await db.profile.put(next)
      return { fresh: earned, updated: next }
    })
    if (fresh.length === 0) return []
    set({ profile: updated })

    for (const id of fresh) {
      useUiStore.getState().toast(ru.progress.achievementToast(ru.achievements[id].title))
      useUiStore.getState().celebrate()
    }
    return fresh
  },
}))
