import { useEffect } from 'react'
import { startOfWeek, today, weekday } from '../engine/dates'
import { useHabitStore } from './habits'

function applyBadge(count: number): void {
  if (typeof navigator === 'undefined') return
  const nav: { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> } = navigator
  try {
    if (count > 0) void nav.setAppBadge?.(count)?.catch(() => undefined)
    else void nav.clearAppBadge?.()?.catch(() => undefined)
  } catch {
    /* Badging API не поддерживается (работает в установленном PWA на iOS 16.4+) */
  }
}

/**
 * Бейдж на иконке приложения = число невыполненных привычек на сегодня.
 * Работает в установленном PWA без сервера; на неподдерживающих платформах — тихо ничего.
 */
export function useAppBadge(): void {
  const habits = useHabitStore((s) => s.habits)
  const checkins = useHabitStore((s) => s.checkins)
  useEffect(() => {
    const date = today()
    const wd = weekday(date)
    const monday = startOfWeek(date)
    const week = new Map<string, Set<string>>()
    for (const c of checkins) {
      if (c.date < monday || c.date > date || (c.status !== 'done' && c.status !== 'mini')) continue
      const dates = week.get(c.habitId) ?? new Set<string>()
      dates.add(c.date)
      week.set(c.habitId, dates)
    }
    const open = habits.filter((h) => {
      if (h.archived || h.createdAt > date || week.get(h.id)?.has(date)) return false
      // «N раз в неделю»: открыта, пока цель недели не добрана
      if (h.weeklyTarget && h.weeklyTarget >= 1) return (week.get(h.id)?.size ?? 0) < h.weeklyTarget
      return h.days.includes(wd)
    }).length
    applyBadge(open)
  }, [habits, checkins])
}
