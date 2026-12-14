import { useEffect } from 'react'
import type { Checkin, Habit } from '../db/types'
import { startOfWeek, today, weekday } from '../engine/dates'
import { useHabitStore } from './habits'
import { isNativeIos, setNativeAppBadge } from './nativeIos'

/** Число невыполненных привычек на указанный день (учитывает недельные цели). */
export function countOpenTodayHabits(habits: readonly Habit[], checkins: readonly Checkin[], date: string): number {
  const wd = weekday(date)
  const monday = startOfWeek(date)
  const week = new Map<string, Set<string>>()
  for (const c of checkins) {
    if (c.date < monday || c.date > date || (c.status !== 'done' && c.status !== 'mini')) continue
    const dates = week.get(c.habitId) ?? new Set<string>()
    dates.add(c.date)
    week.set(c.habitId, dates)
  }
  return habits.filter((h) => {
    if (h.archived || h.createdAt > date || week.get(h.id)?.has(date)) return false
    // «N раз в неделю»: открыта, пока цель недели не добрана
    if (h.weeklyTarget && h.weeklyTarget >= 1) return (week.get(h.id)?.size ?? 0) < h.weeklyTarget
    return h.days.includes(wd)
  }).length
}

export function applyBadge(count: number): void {
  const safeCount = Math.max(0, Math.floor(count))
  if (isNativeIos()) {
    void setNativeAppBadge(safeCount)
    return
  }
  if (typeof navigator === 'undefined') return
  const nav: { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> } = navigator
  try {
    if (safeCount > 0) void nav.setAppBadge?.(safeCount)?.catch(() => undefined)
    else void nav.clearAppBadge?.()?.catch(() => undefined)
  } catch {
    /* Badging API не поддерживается (работает в установленном PWA на iOS 16.4+) */
  }
}

/**
 * Бейдж на иконке приложения = число невыполненных привычек на сегодня.
 * Работает и в установленном PWA, и в нативном iOS-приложении (через StrideNative.setBadge).
 */
export function useAppBadge(): void {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)

  useEffect(() => {
    const sync = () => applyBadge(countOpenTodayHabits(habits, checkins, today()))
    sync()
    if (typeof document === 'undefined') return
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [habits, checkins])
}
