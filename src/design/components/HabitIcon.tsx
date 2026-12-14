import { Circle } from 'lucide-react'
import { catalogIcons } from '../catalogIcons'
import { Icon } from './Icon'

export const HABIT_COLORS = ['blue', 'red', 'green', 'orange', 'yellow', 'purple', 'teal', 'indigo'] as const
export type HabitColor = (typeof HABIT_COLORS)[number]

/** CSS-цвет привычки из токенов; неизвестное имя — акцент. */
export function habitColor(name: string): string {
  return (HABIT_COLORS as readonly string[]).includes(name)
    ? `var(--stride-color-habit-${name})`
    : 'var(--color-accent)'
}

/** Имя цвета из данных → известный цвет палитры (неизвестное — синий). */
export function asHabitColor(name: string): HabitColor {
  return HABIT_COLORS.find((c) => c === name) ?? 'blue'
}

export interface HabitIconProps {
  name: string
  color: string
  /** Размер плашки в px. */
  size?: number
}

/** Иконка привычки в цветной плашке — скруглённый квадрат «Орбиты». */
export function HabitIcon({ name, color, size = 40 }: HabitIconProps) {
  const IconComponent = catalogIcons[name] ?? Circle
  const c = habitColor(color)
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-icon"
      style={{
        width: size,
        height: size,
        color: `color-mix(in srgb, ${c} var(--stride-habit-icon-color), var(--color-label))`,
        backgroundColor: `color-mix(in srgb, ${c} var(--stride-habit-icon-tint), transparent)`,
      }}
    >
      <Icon icon={IconComponent} size={Math.round(size * 0.55)} />
    </span>
  )
}
