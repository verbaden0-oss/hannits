import type { MotivationInterviewSession } from '../db/types'

export interface MotivationProgress {
  sessionCount: number
  latest: MotivationInterviewSession | null
  previous: MotivationInterviewSession | null
  importanceDelta: number | null
  confidenceDelta: number | null
  completedSteps: number
  partialSteps: number
  pendingFollowUp: MotivationInterviewSession | null
}

/** Сводка прогресса без стыда и без интерпретации оценок как диагноза. */
export function analyzeMotivationProgress(
  sessions: readonly MotivationInterviewSession[],
): MotivationProgress {
  const ordered = [...sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const latest = ordered.at(-1) ?? null
  const previous = ordered.at(-2) ?? null
  const hasStep = (session: MotivationInterviewSession) => session.nextStep !== 'none'
  const pendingFollowUp =
    [...ordered].reverse().find((session) => hasStep(session) && session.followUp === null) ?? null

  return {
    sessionCount: ordered.length,
    latest,
    previous,
    importanceDelta:
      latest?.importance !== null && latest?.importance !== undefined &&
      previous?.importance !== null && previous?.importance !== undefined
        ? latest.importance - previous.importance
        : null,
    confidenceDelta:
      latest?.confidence !== null && latest?.confidence !== undefined &&
      previous?.confidence !== null && previous?.confidence !== undefined
        ? latest.confidence - previous.confidence
        : null,
    completedSteps: ordered.filter((session) => session.followUp === 'done').length,
    partialSteps: ordered.filter((session) => session.followUp === 'partial').length,
    pendingFollowUp,
  }
}
