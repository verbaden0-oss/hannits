import { createCoachChatHandler } from './routesP4-chat.js'
import { createCoachMonthlyHandler } from './routesP4-monthly.js'
import { createCoachRecoveryHandlers } from './routesP4-support.js'

/**
 * Compatibility facade for the Coach P4 routes.
 * Keeps existing route names and handler signatures while implementation stays
 * grouped by chat, recovery support, and monthly summary.
 */
export function createCoachP4Handlers(dependencies) {
  const recovery = createCoachRecoveryHandlers(dependencies)
  const handleChat = createCoachChatHandler(dependencies)
  const handleMonthly = createCoachMonthlyHandler(dependencies)
  return {
    ...recovery,
    handleChat,
    handleMonthly,
  }
}
