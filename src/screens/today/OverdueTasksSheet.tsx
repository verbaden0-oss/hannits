import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck, CalendarDays, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Task } from '../../db/types'
import { formatDate, ru } from '../../content/ru'
import { Button, Card, ConfirmSheet, Icon, Sheet, type ActionMenuItem } from '../../design/components'
import { addDays, today, weekday } from '../../engine/dates'
import { sortTasks } from '../../engine/tasks'
import { usePlanLabels } from '../../state/planView'
import { useTaskStore } from '../../state/tasks'
import { useUiStore } from '../../state/ui'
import { TaskRow } from '../plan/TaskRow'

interface OverdueTasksSheetProps {
  open: boolean
  tasks: readonly Task[]
  onClose: () => void
}

export function OverdueTasksSheet({ open, tasks, onClose }: OverdueTasksSheetProps) {
  const navigate = useNavigate()
  const labels = usePlanLabels()
  const toggleTask = useTaskStore((state) => state.toggle)
  const removeTask = useTaskStore((state) => state.remove)
  const rescheduleTask = useTaskStore((state) => state.reschedule)
  const rescheduleMany = useTaskStore((state) => state.rescheduleMany)
  const restoreSnapshots = useTaskStore((state) => state.restoreSnapshots)
  const updateTask = useTaskStore((state) => state.update)
  const toast = useUiStore((state) => state.toast)
  const [dateTask, setDateTask] = useState<Task | null>(null)
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false)
  const [newDate, setNewDate] = useState('')
  const [deleteTask, setDeleteTask] = useState<Task | null>(null)
  const todayDate = today()
  const tomorrowDate = addDays(todayDate, 1)

  const groups = useMemo(() => {
    const byDate = new Map<string, Task[]>()
    for (const task of tasks) {
      if (task.date === null) continue
      const group = byDate.get(task.date) ?? []
      group.push(task)
      byDate.set(task.date, group)
    }
    return [...byDate.entries()]
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([date, items]) => ({ date, tasks: sortTasks(items) }))
  }, [tasks])

  useEffect(() => {
    if (open && tasks.length === 0) onClose()
  }, [open, tasks.length, onClose])

  useEffect(() => {
    if (!open) {
      setDateTask(null)
      setBulkMoveOpen(false)
      setNewDate('')
    }
  }, [open])

  const safely = (action: () => Promise<unknown>) => {
    void action().catch(() => toast(ru.common.saveError))
  }

  const onToggle = (task: Task) => {
    safely(async () => {
      await toggleTask(task.id)
      toast(ru.plan.task.doneToast, {
        label: ru.common.undo,
        run: () => safely(() => toggleTask(task.id)),
      })
    })
  }

  const moveTask = (task: Task, date: string) => {
    const previousDate = task.date
    if (previousDate === null || date === previousDate) return
    safely(async () => {
      await rescheduleTask(task.id, date)
      setDateTask(null)
      setNewDate('')
      toast(ru.plan.task.moved, {
        label: ru.common.undo,
        run: () => safely(() => updateTask(task.id, { date: previousDate })),
      })
    })
  }

  const openDatePicker = (task: Task) => {
    setBulkMoveOpen(false)
    setDateTask(task)
    setNewDate(tomorrowDate)
  }

  const openBulkDatePicker = () => {
    setDateTask(null)
    setBulkMoveOpen(true)
    setNewDate(todayDate)
  }

  const applySelectedDate = () => {
    if (!dateTask || !newDate || newDate < todayDate) return
    moveTask(dateTask, newDate)
  }

  const applyBulkDate = () => {
    if (!bulkMoveOpen || !newDate || newDate < todayDate || tasks.length < 2) return
    safely(async () => {
      const snapshots = await rescheduleMany(tasks.map((task) => task.id), newDate)
      setBulkMoveOpen(false)
      setNewDate('')
      if (snapshots.length === 0) return
      toast(ru.today.overdueMovedAll(snapshots.length), {
        label: ru.common.undo,
        run: () => safely(() => restoreSnapshots(snapshots)),
      })
    })
  }

  const openTaskEditor = (task: Task) => {
    onClose()
    navigate(`/plan?task=${encodeURIComponent(task.id)}`)
  }

  const taskMenu = (task: Task): ActionMenuItem[] => [
    { id: 'today', icon: CalendarCheck, label: ru.plan.task.rescheduleToday, onSelect: () => moveTask(task, todayDate) },
    { id: 'tomorrow', icon: ChevronRight, label: ru.plan.task.rescheduleTomorrow, onSelect: () => moveTask(task, tomorrowDate) },
    { id: 'date', icon: CalendarDays, label: ru.plan.task.reschedulePick, onSelect: () => openDatePicker(task) },
    { id: 'edit', icon: Pencil, label: ru.today.actionEdit, onSelect: () => openTaskEditor(task) },
    { id: 'delete', icon: Trash2, label: ru.plan.task.delete, danger: true, dividerBefore: true, onSelect: () => setDeleteTask(task) },
  ]

  const deleteConfirmed = () => {
    if (!deleteTask) return
    const target = deleteTask
    setDeleteTask(null)
    safely(async () => {
      await removeTask(target.id)
      toast(ru.plan.task.deleted)
    })
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        label={ru.today.overdueTitle}
        footer={
          dateTask || bulkMoveOpen ? (
            <div className="flex gap-1">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setDateTask(null)
                  setBulkMoveOpen(false)
                }}
              >
                {ru.common.cancel}
              </Button>
              <Button
                className="flex-1"
                disabled={!newDate || newDate < todayDate}
                onClick={bulkMoveOpen ? applyBulkDate : applySelectedDate}
              >
                <Icon icon={CalendarCheck} size={18} />
                {bulkMoveOpen ? ru.today.overdueMoveAll(tasks.length) : ru.today.overdueMove}
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
          <div className="flex items-start justify-between gap-1">
            <div className="min-w-0">
              <h2 className="text-title font-bold">{ru.today.overdueTitle}</h2>
              <p className="text-caption text-label-secondary">{ru.today.overdueHint}</p>
            </div>
            <span className="shrink-0 rounded-full bg-warning/10 px-1.5 py-0.5 text-caption font-semibold text-warning">
              {tasks.length}
            </span>
          </div>

          {tasks.length > 1 && !dateTask && !bulkMoveOpen && (
            <Button variant="secondary" className="w-full" onClick={openBulkDatePicker}>
              <Icon icon={CalendarDays} size={18} />
              {ru.today.overdueMoveAll(tasks.length)}
            </Button>
          )}

          {bulkMoveOpen && (
            <Card padding={1} className="flex flex-col gap-1 border border-accent/20 bg-background">
              <div className="flex items-start gap-1">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Icon icon={CalendarDays} size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-body font-semibold">{ru.today.overdueBulkTitle}</p>
                  <p className="text-caption text-label-secondary">{ru.today.overdueBulkHint}</p>
                </div>
              </div>
              <label className="flex flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.today.overdueBulkDateLabel}</span>
                <input
                  className="field bg-card"
                  type="date"
                  min={todayDate}
                  value={newDate}
                  onChange={(event) => setNewDate(event.target.value)}
                  aria-label={ru.today.overdueBulkDateLabel}
                />
              </label>
            </Card>
          )}

          {dateTask && (
            <Card padding={1} className="flex flex-col gap-1 border border-accent/20 bg-background">
              <div className="flex items-start gap-1">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Icon icon={CalendarDays} size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-body font-semibold">{ru.plan.task.reschedulePick}</p>
                  <p className="truncate text-caption text-label-secondary">{dateTask.title}</p>
                </div>
              </div>
              <label className="flex flex-col gap-0.5">
                <span className="text-caption font-semibold text-label-secondary">{ru.today.overdueDateLabel}</span>
                <input
                  className="field bg-card"
                  type="date"
                  min={todayDate}
                  value={newDate}
                  onChange={(event) => setNewDate(event.target.value)}
                  aria-label={ru.today.overdueDateLabel}
                />
              </label>
              <p className="text-caption text-label-secondary">{ru.today.overdueDateHint}</p>
            </Card>
          )}

          {groups.map((group) => (
            <section key={group.date} className="flex flex-col gap-0.5">
              <div className="flex items-baseline justify-between gap-1 px-1">
                <h3 className="text-caption font-semibold uppercase text-label-secondary">
                  {ru.today.overdueDate(formatDate(group.date, Number(todayDate.slice(0, 4))), ru.weekdaysLong[weekday(group.date) - 1])}
                </h3>
                <span className="text-caption tabular-nums text-label-secondary">{group.tasks.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {group.tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    labels={labels}
                    wide={group.tasks.length === 1}
                    overdue
                    onToggle={() => onToggle(task)}
                    onOpen={() => openTaskEditor(task)}
                    onGoalClick={(goalId) => {
                      onClose()
                      navigate(`/path?goal=${encodeURIComponent(goalId)}`)
                    }}
                    menuItems={taskMenu(task)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </Sheet>

      <ConfirmSheet
        open={deleteTask !== null}
        title={deleteTask ? ru.plan.task.deleteTitle(deleteTask.title) : ru.plan.task.delete}
        message={ru.plan.task.deleteHint}
        confirmLabel={ru.plan.task.deleteAction}
        danger
        onConfirm={deleteConfirmed}
        onClose={() => setDeleteTask(null)}
      />
    </>
  )
}
