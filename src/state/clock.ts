/** Текущие день и час как подписка: экраны сами обновляются в полночь и при смене часа, даже если приложение не закрывали. */

import { useSyncExternalStore } from 'react'
import { currentHour, today } from '../engine/dates'

const CHECK_MS = 60_000

function currentSlot(): string {
  return `${today()}T${currentHour()}`
}

function subscribe(onChange: () => void): () => void {
  let last = currentSlot()
  const check = () => {
    const now = currentSlot()
    if (now === last) return
    last = now
    onChange()
  }
  const timer = setInterval(check, CHECK_MS)
  document.addEventListener('visibilitychange', check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

/** Текущий час; экран сам обновится, когда он сменится. */
export function useHour(): number {
  return Number(useHourSlot().split('T')[1])
}

/** Ключ «день + час»; меняется не чаще раза в час. */
export function useHourSlot(): string {
  return useSyncExternalStore(subscribe, currentSlot, currentSlot)
}
