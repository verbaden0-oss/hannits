import { useNavigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { ru } from '../../content/ru'
import { Button, Card, Icon, OrbitDial } from '../../design/components'
import type { NowStep, NowStepKind } from '../../engine/nowStep'
import type { TodayView } from '../../state/today'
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

function stepHint(step: NowStep): string {
  if (step.kind === 'reflection') return ru.today.nowReflectionHint
  if (step.kind === 'rest') return ru.today.nowRestHint
  return step.at ? ru.today.nowAt(step.at) : ru.today.nowAnytime
}

export interface TodayHeroProps {
  view: TodayView
  /** Один шаг дня «Сейчас / Дальше»; rest — всё сделано; null — на сегодня ничего не запланировано. */
  nowStep: NowStep | null
  /** Совет Наставника именно к этому шагу. */
  nowReason?: string | null
  onNowAction: (step: NowStep) => void
}

function Legend({ tone, label, value }: { tone: string; label: string; value: string }) {
  return (
    <span className="flex min-w-0 items-center gap-0.5 text-caption">
      <span className={['size-[var(--stride-history-dot)] shrink-0 rounded-full', tone].join(' ')} aria-hidden="true" />
      <span className="text-label-secondary">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  )
}

/**
 * Герой «Сегодня» в стиле «Орбита»: кольцо-циферблат привычек (внутри — практика и рефлексия),
 * рядом один главный шаг дня с кнопкой, ниже — неделя и ближайшая задача.
 */
export function TodayHero({ view, nowStep, nowReason = null, onNowAction }: TodayHeroProps) {
  const navigate = useNavigate()
  const { red, green, blue } = view.rings
  const practice = green.hasPlan ? ru.today.ringMinutes(view.doneMinutes, view.plannedMinutes) : ru.today.ringNothing
  const reflection = blue.ratio >= 1 ? ru.today.ringReflectionDone : ru.today.ringReflectionTodo

  const rest = nowStep?.kind === 'rest'
  const label = !nowStep ? ru.today.heroIdleLabel : rest ? ru.today.heroDoneLabel : nowStep.due ? ru.today.nowTitle : ru.today.nowLaterTitle
  const title = nowStep ? stepTitle(nowStep) : ru.today.heroIdleTitle
  const hint = nowStep ? stepHint(nowStep) : ru.today.heroIdleHint
  const action = nowStep ? STEP_ACTION[nowStep.kind] : null

  return (
    <Card padding={2} className="flex flex-col gap-2">
      {/* Крупный шрифт и длинный шаг не наезжают на кольцо: блок шага уходит под него */}
      <div className="flex flex-wrap items-center gap-2">
        <OrbitDial
          size="max(var(--stride-dial-size), calc(var(--stride-text-body) * 7.5))"
          main={{ ...red, color: 'var(--color-accent)' }}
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
        <div className="flex min-w-1/2 flex-1 flex-col items-start gap-0.5">
          <span className="text-caption font-semibold uppercase text-accent">{label}</span>
          <span className={['break-words font-bold', rest || !nowStep ? 'text-title' : 'text-body'].join(' ')}>{title}</span>
          <span className="text-caption text-label-secondary">{hint}</span>
          {nowReason && (
            <span className="mt-0.5 flex items-start gap-0.5 text-caption text-label-secondary">
              <Icon icon={Sparkles} size={14} className="mt-0.5 shrink-0 text-accent" />
              <span>{nowReason}</span>
            </span>
          )}
          {nowStep && action && (
            <Button className="mt-1" onClick={() => onNowAction(nowStep)}>
              {action}
            </Button>
          )}
          {rest && (
            <Button className="mt-1" onClick={() => navigate('/journal')}>
              {ru.today.heroOpenJournal}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-2 gap-y-0.5">
        <Legend tone="bg-ring-green" label={ru.today.ringPractice} value={practice} />
        <Legend tone="bg-ring-blue" label={ru.today.ringReflection} value={reflection} />
      </div>

      {view.hasWeekHistory && <WeekStrip days={view.week} />}
      <PlanCard />
    </Card>
  )
}
