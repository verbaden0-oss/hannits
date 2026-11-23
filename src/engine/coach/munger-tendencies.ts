/**
 * Charlie Munger's 25 psychological tendencies, kept separate from CBT
 * distortion IDs used by thought analysis and persisted records.
 */
export const MUNGER_TENDENCIES = [
  'rewardPunishmentSuperresponse',
  'likingLovingTendency',
  'dislikingHatingTendency',
  'doubtAvoidanceTendency',
  'inconsistencyAvoidanceTendency',
  'curiosityTendency',
  'kantianFairnessTendency',
  'envyJealousyTendency',
  'reciprocationTendency',
  'mereAssociationTendency',
  'psychologicalDenial',
  'excessiveSelfRegard',
  'overoptimismTendency',
  'deprivalSuperreaction',
  'socialProofTendency',
  'contrastMisreaction',
  'stressInfluenceTendency',
  'availabilityMisweighing',
  'useItOrLoseItTendency',
  'drugMisinfluenceTendency',
  'senescenceMisinfluenceTendency',
  'authorityMisinfluenceTendency',
  'twaddleTendency',
  'reasonRespectingTendency',
  'lollapaloozaTendency',
] as const

export type MungerTendencyId = (typeof MUNGER_TENDENCIES)[number]

export const MUNGER_TENDENCY_GROUPS = {
  motivation: [
    'rewardPunishmentSuperresponse',
    'likingLovingTendency',
    'dislikingHatingTendency',
    'envyJealousyTendency',
    'deprivalSuperreaction',
  ],
  beliefs: [
    'doubtAvoidanceTendency',
    'inconsistencyAvoidanceTendency',
    'psychologicalDenial',
    'excessiveSelfRegard',
    'overoptimismTendency',
    'reasonRespectingTendency',
  ],
  social: [
    'kantianFairnessTendency',
    'reciprocationTendency',
    'mereAssociationTendency',
    'socialProofTendency',
    'authorityMisinfluenceTendency',
  ],
  perception: [
    'contrastMisreaction',
    'stressInfluenceTendency',
    'availabilityMisweighing',
    'twaddleTendency',
  ],
  learning: [
    'curiosityTendency',
    'useItOrLoseItTendency',
    'drugMisinfluenceTendency',
    'senescenceMisinfluenceTendency',
    'lollapaloozaTendency',
  ],
} as const satisfies Record<string, readonly MungerTendencyId[]>

export type MungerTendencyGroup = keyof typeof MUNGER_TENDENCY_GROUPS

export function isMungerTendencyId(id: unknown): id is MungerTendencyId {
  return typeof id === 'string'
    && (MUNGER_TENDENCIES as readonly string[]).includes(id)
}
