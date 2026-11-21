/**
 * Cognitive distortion identifiers: 11 classic CBT + 4 gambling-specific.
 * Pure definitions and type guards.
 */

export const DISTORTIONS = [
  // 11 classic CBT
  'allOrNothing',
  'overgeneralization',
  'mentalFilter',
  'discountingPositive',
  'mindReading',
  'fortuneTelling',
  'catastrophizing',
  'emotionalReasoning',
  'shouldStatements',
  'labeling',
  'personalization',
  // 4 gambling specific
  'illusionOfControl',
  'gamblersFallacy',
  'chasingLosses',
  'nearMiss',
] as const

export type DistortionId = (typeof DISTORTIONS)[number]

export function isDistortionId(id: unknown): id is DistortionId {
  return typeof id === 'string' && (DISTORTIONS as readonly string[]).includes(id)
}

/** Pure helper to toggle a distortion in a list. */
export function toggleDistortion(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id]
}
