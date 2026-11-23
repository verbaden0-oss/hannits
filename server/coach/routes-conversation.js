import { createCoachLineHandler } from './routes-line.js'
import { createCoachThoughtHandler } from './routes-thought.js'
import { createCoachDistortionExerciseHandler } from './routes-distortion-exercise.js'

export function createCoachConversationHandlers(dependencies) {
  return {
    handleLine: createCoachLineHandler(dependencies),
    handleThought: createCoachThoughtHandler(dependencies),
    handleDistortionExercise: createCoachDistortionExerciseHandler(dependencies),
  }
}
