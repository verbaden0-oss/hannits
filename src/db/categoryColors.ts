import type { Category } from './types'

/** Цвет привычки по умолчанию для категории каталога (имена из HABIT_COLORS): список в базе не монотонно-синий. */
const CATEGORY_COLORS: Record<Category, string> = {
  health: 'green',
  sleep: 'indigo',
  mind: 'purple',
  learning: 'blue',
  creativity: 'orange',
  productivity: 'teal',
  finance: 'yellow',
  relationships: 'red',
  calm: 'teal',
  home: 'orange',
}

export function categoryColor(category: Category): string {
  return CATEGORY_COLORS[category]
}
