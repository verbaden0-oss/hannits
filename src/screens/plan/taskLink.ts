import type { Task } from '../../db/types'

export function todayTaskLink(id: string) {
  return { to: `/plan?task=${encodeURIComponent(id)}`, state: { todayTaskId: id } }
}

/** Пока список не загружен, не сбрасываем ссылку и не объявляем задачу удалённой. */
export function resolveTaskLink(params: URLSearchParams, state: unknown, tasks: readonly Task[], loaded: boolean) {
  const id = params.get('task')
  if (id === null || !loaded) return null
  const task = tasks.find((item) => item.id === id)
  const fromToday = typeof state === 'object' && state !== null && 'todayTaskId' in state && state.todayTaskId === id
  return { task, fromToday }
}
