/** Переводы старых данных в формат текущей схемы. Чистые функции — используются и в upgrade Dexie, и при импорте старых копий. */

import type { StageKey } from './types'

/**
 * До версии 2 этапы хранились русскими названиями. Это данные прошлых версий, не интерфейс.
 */
// audit-allow: text-outside-ru — названия этапов из базы версии 1
const LEGACY_STAGE_NAMES: Record<string, StageKey> = { Знакомство: 'intro', Основы: 'basics', Практика: 'practice', Уверенность: 'confidence', Мастерство: 'mastery' }

const STAGE_KEYS: readonly string[] = ['intro', 'basics', 'practice', 'confidence', 'mastery']

/** Этапы навыка из любой версии → этапы с ключами `key`. Неизвестное — по позиции с конца плана. */
export function migrateStages(stages: unknown): unknown {
  if (!Array.isArray(stages)) return stages
  const offset = STAGE_KEYS.length - stages.length
  return stages.map((stage: unknown, i) => {
    if (typeof stage !== 'object' || stage === null) return stage
    const record = { ...(stage as Record<string, unknown>) }
    if (typeof record.key === 'string' && STAGE_KEYS.includes(record.key)) return record
    const legacy = typeof record.name === 'string' ? LEGACY_STAGE_NAMES[record.name] : undefined
    record.key = legacy ?? STAGE_KEYS[Math.max(0, offset + i)] ?? 'mastery'
    delete record.name
    return record
  })
}
