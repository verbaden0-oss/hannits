import { ru } from '../../content/ru'
import type { HabitColor } from '../../design/components'

export type JournalTemplateKey = keyof typeof ru.journal.templates

/** Заготовки записи: быстрый ввод, раскрываемый список и чипы в форме. Тексты — в словаре, здесь вид и порядок. */
export const JOURNAL_TEMPLATES: readonly { key: JournalTemplateKey; icon: string; color: HabitColor }[] = [
  { key: 'thought', icon: 'brain', color: 'purple' },
  { key: 'day', icon: 'sunset', color: 'orange' },
  { key: 'thanks', icon: 'heart', color: 'red' },
  { key: 'trigger', icon: 'zap', color: 'yellow' },
]

/** Текст в поле — нетронутая заготовка: её можно заменить другой без потери написанного. */
export function isUntouchedTemplate(body: string): boolean {
  return !body.trim() || JOURNAL_TEMPLATES.some(({ key }) => ru.journal.templates[key].prefill === body)
}

export function isTemplateTag(tag: string): boolean {
  return JOURNAL_TEMPLATES.some(({ key }) => ru.journal.templates[key].tag === tag)
}
