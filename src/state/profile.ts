import { create } from 'zustand'
import { db } from '../db/schema'
import type { Profile, Reflection } from '../db/types'
import { today } from '../engine/dates'
import { evaluateAchievements, type AchievementContext } from '../engine/rewards'
import { computeStreak } from '../engine/streak'
import { useUiStore } from './ui'
import { useDeviceStore } from './device'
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

/** Контекст достижений прямо из базы — чтобы не зависеть от других хранилищ. */
async function achievementContext(): Promise<AchievementContext> {
  const [totalCheckins, reflections, skills, habits, checkins] = await Promise.all([
    db.checkins.filter((c) => c.status === 'done' || c.status === 'mini').count(),
    db.reflections.count(),
    db.skills.toArray(),
    db.habits.toArray(),
    db.checkins.toArray(),
  ])

  const date = today()
  let bestStreak = 0
  for (const habit of habits) {
    const entries = checkins.filter((c) => c.habitId === habit.id).map((c) => ({ date: c.date, status: c.status }))
    const streak = computeStreak(habit.days, entries, date, habit.createdAt)
    bestStreak = Math.max(bestStreak, streak.best)
  }

  const profile = await db.profile.get('me')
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
    const updated: Profile = { ...get().profile, ...patch, id: 'me' }
    await db.profile.put(updated)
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
    const stored = await db.profile.get('me')
    const profile = stored ?? get().profile
    const ctx = await achievementContext()
    const fresh = evaluateAchievements(ctx, Object.keys(profile.achievements))
    if (fresh.length === 0) return []

    const date = today()
    const achievements = { ...profile.achievements }
    for (const id of fresh) achievements[id] = date
    const updated = { ...profile, achievements }
    await db.profile.put(updated)
    set({ profile: updated })

    for (const id of fresh) {
      useUiStore.getState().toast(ru.progress.achievementToast(ru.achievements[id].title))
      useUiStore.getState().celebrate()
    }
    return fresh
  },
}))
