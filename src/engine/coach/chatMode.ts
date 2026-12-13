/** Режим беседы по последней реплике. Кнопок режима в чате нет: человек просто пишет, а тон подбирается сам. */

import type { TherapySessionMode } from '../../db/types'

export interface ChatModePattern {
  mode: TherapySessionMode
  pattern: RegExp
}

/** Первое совпадение побеждает; разбор записи мысли — всегда КПТ-диалог. */
export function inferChatMode(message: string, hasThoughtContext: boolean, patterns: readonly ChatModePattern[]): TherapySessionMode {
  if (hasThoughtContext) return 'cbt_dialogue'
  for (const { mode, pattern } of patterns) {
    if (pattern.test(message)) return mode
  }
  return 'cbt_dialogue'
}