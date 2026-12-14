import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { todayTaskLink } from '../plan/taskLink'

export const planButtonId = 'today-open-plan'
export const taskButtonId = (id: string) => `today-open-task-${encodeURIComponent(id)}`

// Screen помнит прокрутку вкладки. Фокус возвращаем только в ту же запись истории.
let returnFocus: { key: string; button: string } | null = null

export function useTodayTaskLink() {
  const { key } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (returnFocus?.key !== key) return
    const button = document.getElementById(returnFocus.button) ?? document.getElementById(planButtonId)
    returnFocus = null
    button?.focus({ preventScroll: true })
  }, [key])

  return (id: string) => {
    returnFocus = { key, button: taskButtonId(id) }
    const { to, state } = todayTaskLink(id)
    navigate(to, { state })
  }
}
