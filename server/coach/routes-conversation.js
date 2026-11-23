import { createCoachLineHandler } from './routes-line.js'
import { createCoachThoughtHandler } from './routes-thought.js'

export function createCoachConversationHandlers(dependencies) {
  return {
    handleLine: createCoachLineHandler(dependencies),
    handleThought: createCoachThoughtHandler(dependencies),
  }
}
