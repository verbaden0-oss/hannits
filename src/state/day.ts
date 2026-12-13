/** Смена дня: пересчёт серий и планов под новую дату на любом экране, а не только на «Сегодня». */

import { useEffect } from 'react'
import { create } from 'zustand'
import { today } from '../engine/dates'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'

const CHECK_MS = 10_000

/** Дата, под которую пересчитаны хранилища. */
export const useDayStore = create<{ date: string }>()(() => ({ date: today() }))

let refreshing = false

/** Сначала пересчёт хранилищ, потом смена даты — без мгновения со вчерашними отметками. */
export async function refreshDay(): Promise<void> {
  const now = today()
  if (refreshing || now === useDayStore.getState().date) return
  refreshing = true
  try {
    await Promise.all([useHabitStore.getState().load(), useSkillStore.getState().load()])
    useDayStore.setState({ date: now })
  } catch {
    // База занята или недоступна: дата не меняется, следующая проверка повторит пересчёт.
  } finally {
    refreshing = false
  }
}

/** Следит за полночью и возвращением в приложение. */
export function useDayRollover(ready: boolean): void {
  useEffect(() => {
    if (!ready) return
    const check = () => void refreshDay()
    check()
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [ready])
}