import { ru } from '../../content/ru'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'

function currentTask(id: string) {
  return useTaskStore.getState().tasks.find((task) => task.id === id)
}

/** Отмена относится к одной отметке, даже если на экране уже другая задача. */
export function offerTaskUndo(id: string) {
  const done = currentTask(id)
  if (done?.status !== 'done') return
  const { toast } = useUiStore.getState()
  toast(ru.plan.task.doneToast, {
    label: ru.common.undo,
    run: () => {
      const task = currentTask(id)
      if (!task) return toast(ru.plan.task.missing)
      if (task.status !== 'done' || task.completedAt !== done.completedAt) return
      void useTaskStore.getState().toggle(id).catch(() => toast(ru.common.saveError))
    },
  })
}

export async function completeTodayTask(id: string) {
  const { toast } = useUiStore.getState()
  const task = currentTask(id)
  if (!task) return toast(ru.plan.task.missing)
  if (task.status !== 'open') return
  try {
    await useTaskStore.getState().toggle(id)
    if (currentTask(id)?.status !== 'done') return
    haptic(HAPTIC_SUCCESS)
    offerTaskUndo(id)
  } catch {
    toast(ru.common.saveError)
  }
}
