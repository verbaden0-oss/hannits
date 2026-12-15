import { useNavigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, OrbitDial } from '../../design/components'
import { openAddSheet } from '../../design/navigation'
import type { NowStep, NowStepKind } from '../../engine/nowStep'
import type { PlanDayView } from '../../state/planView'
import type { TodayView } from '../../state/today'
import { completeTodayTask } from '../plan/taskCompletion'
import { taskButtonId } from './todayTaskLink'
import { PlanCard } from './PlanCard'
import { WeekStrip } from './WeekStrip'

const STEP_ACTION: Record<NowStepKind, string | null> = {
  habit: ru.today.nowHabitAction,
  task: ru.today.nowTaskAction,
  practice: ru.today.nowPracticeAction,
  reflection: ru.today.nowReflectionAction,
  rest: null,
}

function stepTitle(step: NowStep): string {
  if (step.kind === 'reflection') return ru.today.nowReflectionTitle
  if (step.kind === 'rest') return ru.today.nowRestTitle
  return step.title
}

function stepHint(step: NowStep): string | null {
  if (step.kind === 'task' && step.at) return null
  if (step.kind === 'reflection') return ru.today.nowReflectionHint
  if (step.kind === 'rest') return ru.today.nowRestHint
  return step.at ? ru.today.nowAt(step.at) : ru.today.nowAnytime
}

export interface TodayHeroProps {
  view: Pick<TodayView, 'rings' | 'doneMinutes' | 'plannedMinutes' | 'doneHabits' | 'plannedHabits' | 'hasWeekHistory' | 'week'>
  day: PlanDayView
  onOpenTask: (id: string) => void
  /** Один шаг дня «Сейчас / Дальше»; rest — всё сделано; null — на сегодня ничего не запланировано. */
  nowStep: NowStep | null
  /** Совет Наставника именно к этому шагу. */
  nowReason?: string | null
  onNowAction: (step: NowStep) => void
}

function Legend({ tone, label, value }: { tone: string; label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-0.5 text-caption">
      <span className="flex items-center gap-0.5 text-label-secondary">
        <span className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', tone].join(' ')} aria-hidden="true" />
        {label}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  )
}

/**
 * Шаг идёт первым и в порядке чтения. При нехватке места кольца переходят под него.
 */
export function TodayHero({ view, day, nowStep, nowReason = null, onNowAction, onOpenTask }: TodayHeroProps) {
  const navigate = useNavigate()
  const { red, green, blue } = view.rings
  const practice = green.hasPlan ? ru.today.ringMinutes(view.doneMinutes, view.plannedMinutes) : ru.today.ringNothing
  const reflection = blue.ratio >= 1 ? ru.today.ringReflectionDone : ru.today.ringReflectionTodo

  const rest = nowStep?.kind === 'rest'
  const label = !nowStep ? ru.today.heroIdleLabel : rest ? ru.today.heroDoneLabel : nowStep.due ? ru.today.nowTitle : ru.today.nowLaterTitle
  const title = nowStep ? stepTitle(nowStep) : ru.today.heroIdleTitle
  const hint = nowStep ? stepHint(nowStep) : null
  const action = nowStep
    ? nowStep.kind === 'habit' && nowStep.counter
      ? ru.today.nowCounterAction(nowStep.counter.count, nowStep.counter.target, nowStep.counter.unit)
      : STEP_ACTION[nowStep.kind]
    : null
  const taskId = nowStep?.kind === 'task' ? nowStep.id : null
  const plan = <PlanCard day={day} currentTaskId={taskId} onOpenTask={onOpenTask} />

  return (
    <Card padding={2} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <div className={['flex flex-col items-start gap-0.5', taskId ? 'w-full' : 'min-w-1/2 flex-1'].join(' ')}>
          <span className="text-caption font-semibold uppercase text-accent">
            {taskId && nowStep?.at ? ru.today.nowTaskTime(label, nowStep.at) : label}
          </span>
          <h2 id="today-step-title" className="max-w-full text-body font-bold wrap-anywhere">{title}</h2>
          {hint && <span className="text-caption text-label-secondary">{hint}</span>}
          <div className="mt-0.5 flex w-full flex-wrap gap-1">
            {nowStep && action && (
              <Button
                id={taskId ? taskButtonId(taskId) : undefined}
                aria-describedby="today-step-title"
                size="small"
                className="max-w-full grow"
                onClick={() => onNowAction(nowStep)}
              >
                {action}
              </Button>
            )}
            {taskId && (
              <Button
                variant="secondary"
                size="small"
                className="max-w-full grow"
                aria-describedby="today-step-title"
                onClick={() => void completeTodayTask(taskId)}
              >
                {ru.today.nowTaskDone}
              </Button>
            )}
            {rest && (
              <Button size="small" className="max-w-full grow" onClick={() => navigate('/journal')}>
                {ru.today.heroOpenJournal}
              </Button>
            )}
            {!nowStep && (
              <Button size="small" className="max-w-full grow" onClick={() => openAddSheet({ create: 'task', date: day.date })}>
                {ru.today.heroAddTask}
              </Button>
            )}
          </div>
          {nowReason && (
            <span className="mt-0.5 flex items-start gap-0.5 text-caption text-label-secondary">
              <Icon icon={Sparkles} size={14} className="mt-0.5 shrink-0 text-accent" />
              <span>{nowReason}</span>
            </span>
          )}
        </div>
        {taskId && plan}
        <OrbitDial
          size="max(var(--stride-dial-size), calc(var(--stride-text-body) * 7.5))"
          main={{ ...red, color: 'var(--color-ring-habits)' }}
          inner={[
            { ...green, color: 'var(--color-ring-green)' },
            { ...blue, color: 'var(--color-ring-blue)' },
          ]}
          label={ru.today.dialLabel(view.doneHabits, view.plannedHabits, practice, reflection)}
          center={
            red.hasPlan ? (
              <>
                {/* Двузначные числа мельче: иначе «10 / 12» выходит на внутренние кольца */}
                <span className={['font-bold leading-none tabular-nums', view.plannedHabits > 9 ? 'text-title' : 'text-large-title'].join(' ')}>
                  {view.doneHabits}
                  <span className={['font-semibold text-label-secondary', view.plannedHabits > 9 ? 'text-body' : 'text-title'].join(' ')}> / {view.plannedHabits}</span>
                </span>
                <span className="text-tab-label text-label-secondary">{ru.today.dialHabits}</span>
              </>
            ) : (
              <span className="px-2 text-caption text-label-secondary">{ru.today.ringNothing}</span>
            )
          }
        />
        <div className="flex min-w-[min(100%,calc(var(--stride-text-caption)*7))] flex-1 flex-wrap gap-x-2 gap-y-0.5">
          <Legend tone="bg-ring-green" label={ru.today.ringPractice} value={practice} />
          <Legend tone="bg-ring-blue" label={ru.today.ringReflection} value={reflection} />
        </div>
      </div>
      {!taskId && plan}
      {view.hasWeekHistory && <WeekStrip days={view.week} />}
    </Card>
  )
}
