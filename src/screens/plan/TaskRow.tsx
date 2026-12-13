import { useMemo } from 'react'
import { CalendarCheck, Check, Clock3, Target } from 'lucide-react'
import type { Task } from '../../db/types'
import { ru } from '../../content/ru'
import { EntityTile, Icon, type ActionMenuItem } from '../../design/components'
import { HAPTIC_SUCCESS, haptic } from '../../design/haptics'
import type { PlanLabels } from '../../state/planView'
import { agendaTaskDetails } from '../../state/agenda'
import { generateTaskTileAdvice } from '../../engine/coach/tileAdvice'
import { requestTileAdvice } from '../../state/coachTileAdvice'

export interface TaskRowProps {
  task: Task
  labels: PlanLabels
  wide?: boolean
  overdue?: boolean
  /** 'strike' — остаётся перечёркнутой и приглушённой на месте; 'history' — чёткий вид во вкладке «Выполнено». */
  completedVariant?: 'strike' | 'history'
  onToggle: () => void
  onOpen: () => void
  onGoalClick: (goalId: string) => void
  menuItems: ActionMenuItem[]
}

/**
 * Плитка задачи во вкладке «План» на базе единого EntityTile:
 * 1 тап — отметка выполнения с зачёркиванием и приглушением на месте; «…» — меню переноса, цели, правки и удаления.
 */
export function TaskRow({
  task,
  labels,
  wide = false,
  overdue = false,
  completedVariant = 'strike',
  onToggle,
  onGoalClick,
  menuItems,
}: TaskRowProps) {
  const done = task.status === 'done'
  const strikeDone = done && completedVariant === 'strike'
  const goalTitle = task.goalId ? labels.goalTitles[task.goalId] : null
  const details = agendaTaskDetails(task, labels)
  const color = done ? 'var(--color-ring-green)' : overdue ? 'var(--color-warning)' : 'var(--color-accent)'
  const badgeTone = done
    ? 'bg-ring-green/15 text-ring-green-label'
    : overdue
      ? 'bg-warning/15 text-warning'
      : details.hasTime
        ? 'bg-accent/15 text-accent'
        : 'bg-ring-green/15 text-ring-green-label'
  const LeadingIcon = done ? Check : overdue ? Clock3 : details.hasTime ? Clock3 : CalendarCheck

  const hasLinkedMeta = Boolean(task.habitId || task.skillId || task.practiceKey)
  const tileMeta = hasLinkedMeta
    ? details.text
    : task.time && task.durationMin
      ? `${task.time} · ${ru.plan.minutes(task.durationMin)}`
      : task.time
        ? task.time
        : task.durationMin
          ? ru.plan.minutes(task.durationMin)
          : (goalTitle ?? ru.agenda.noTime)

  const fullMenuItems: ActionMenuItem[] = [
    ...(task.goalId && goalTitle
      ? [{ id: 'goal', icon: Target, label: ru.agenda.goalContext(goalTitle), onSelect: () => onGoalClick(task.goalId!) }]
      : []),
    ...menuItems,
  ]

  const advice = useMemo(
    () =>
      generateTaskTileAdvice({
        task,
        overdue,
        lexicon: ru.coachAi.taskAdvice,
      }),
    [task, overdue],
  )
  const adviceTarget = {
    id: task.id,
    kind: 'task' as const,
    title: task.title,
    details: {
      date: task.date,
      time: task.time,
      duration: task.durationMin,
      goal: goalTitle,
      postponed: task.postponedCount,
    },
  }

  return (
    <EntityTile
      flipped={false}
      toggle
      pressed={done}
      muted={strikeDone}
      strikethrough={strikeDone}
      wide={wide}
      color={color}
      advice={advice}
      requestAdvice={() => requestTileAdvice(adviceTarget)}
      requestAdviceKey={JSON.stringify(adviceTarget)}
      label={done ? ru.agenda.reopenLabel(task.title) : ru.agenda.doneLabel(task.title)}
      onPress={() => {
        haptic(done ? 10 : HAPTIC_SUCCESS)
        onToggle()
      }}
      leading={
        <div className="flex w-full items-center justify-between gap-1">
          <div className="flex shrink-0 items-center gap-1">
            <span className={['flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full', badgeTone].join(' ')}>
              <Icon icon={LeadingIcon} size={20} />
            </span>
            {!wide && task.goalId && (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent" aria-hidden="true">
                <Icon icon={Target} size={13} />
              </span>
            )}
          </div>
          {wide && task.goalId ? (
            goalTitle ? (
              <span className="truncate rounded-full bg-accent/10 px-1 py-0.5 text-caption font-semibold text-accent">{goalTitle}</span>
            ) : (
              <span className="truncate text-caption text-label-secondary">{ru.agenda.missingGoal}</span>
            )
          ) : null}
        </div>
      }
      title={task.title}
      meta={<span className="truncate tabular-nums">{tileMeta}</span>}
      doneMeta={<span className="truncate">{goalTitle ? `${ru.today.tileDone} · ${goalTitle}` : ru.today.tileDone}</span>}
      menu={{ label: ru.today.tileMore(task.title), items: fullMenuItems }}
    />
  )
}
