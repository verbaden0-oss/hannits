import { Target } from 'lucide-react'
import { ru } from '../../content/ru'
import { Icon, RingBadge } from '../../design/components'
import type { GoalProgress } from '../../engine/goals'

export interface GoalRingProps {
  progress: GoalProgress
  /** CSS-цвет кольца (переменная токена). */
  color: string
}

/** Кольцо цели: процент готовых этапов и задач. Плана ещё нет — спокойное закрытое кольцо с мишенью, а не «0%». */
export function GoalRing({ progress, color }: GoalRingProps) {
  const { hasPlan, ratio, done, total } = progress
  const pct = Math.round(ratio * 100)
  return (
    <RingBadge
      value={{ ratio: hasPlan ? ratio : 1, hasPlan, color }}
      label={hasPlan ? ru.path.goalRingLabel(pct, done, total) : ru.plan.goal.noPlan}
    >
      {hasPlan ? (
        // «100%» длиннее остальных: при крупном шрифте в обычном размере задевал бы кольцо.
        <span className={pct >= 100 ? 'text-tab-label' : undefined}>{ru.path.goalProgressShort(pct)}</span>
      ) : (
        <Icon icon={Target} size={22} className="text-label-secondary" />
      )}
    </RingBadge>
  )
}
