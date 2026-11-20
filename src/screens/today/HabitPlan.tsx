import { Gift, LifeBuoy, Link2, MapPin, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Habit } from '../../db/types'
import { ru } from '../../content/ru'
import { Icon } from '../../design/components'

function Line({ icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <li className="flex items-start gap-1.5">
      <Icon icon={icon} size={18} className="mt-px text-label-secondary" />
      <span className="flex flex-col">
        <span className="text-caption text-label-secondary">{label}</span>
        <span className="text-body">{value}</span>
      </span>
    </li>
  )
}

/**
 * «Мой план» — то, что человек задал в конструкторе: якорь, место, план Б, награда, идентичность.
 * Раньше эти ответы сохранялись и больше нигде не появлялись (аудит 2, Y1).
 */
export function HabitPlan({ habit }: { habit: Habit }) {
  const lines: { icon: LucideIcon; label: string; value: string }[] = []
  if (habit.anchor) lines.push({ icon: Link2, label: ru.today.planAnchor, value: habit.anchor })
  if (habit.place) lines.push({ icon: MapPin, label: ru.today.planPlace, value: habit.place })
  if (habit.fallback) lines.push({ icon: LifeBuoy, label: ru.today.planFallback, value: habit.fallback })
  if (habit.allowance) lines.push({ icon: Gift, label: ru.today.planAllowance, value: habit.allowance })
  if (habit.identity) lines.push({ icon: UserRound, label: ru.today.planIdentity, value: habit.identity })
  if (lines.length === 0) return null
  return (
    <ul aria-label={ru.today.planTitle} className="my-1 flex flex-col gap-1 rounded-button bg-background p-1.5">
      {lines.map((l) => (
        <Line key={l.label} {...l} />
      ))}
    </ul>
  )
}
