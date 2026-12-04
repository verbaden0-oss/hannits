import { describe, expect, it } from 'vitest'
import { ru } from '../../content/ru'
import { cumulativeResilience } from '../recovery'
import { defaultRecoveryPlan } from '../../state/recovery'
import {
  assessCrisisTrajectory,
  buildClinicalContext,
  grcsDomainOf,
  inferCbtSessionState,
  rankCdMemory,
  validateTherapistReply,
} from './index'
import type { CdMemoryEntry } from '../../db/types'

describe('CBT Stage Machine, MACBT CD Memory & C-SSRS Trajectory (#therapy)', () => {
  it('maps gambling and cognitive distortions to the 5 GRCS domains', () => {
    expect(grcsDomainOf('illusionOfControl')).toBe('illusion_of_control')
    expect(grcsDomainOf('gamblersFallacy')).toBe('predictive_control')
    expect(grcsDomainOf('nearMiss')).toBe('interpretive_bias')
    expect(grcsDomainOf('allOrNothing')).toBe('inability_to_stop')
    expect(grcsDomainOf('chasingLosses')).toBe('positive_expectancies')
  })

  it('ranks CD Memory entries by MACBT recency-frequency-severity formula and skips invalidated ones', () => {
    const entries: CdMemoryEntry[] = [
      {
        id: 'old-resolved',
        distortionId: 'nearMiss',
        grcsDomain: 'interpretive_bias',
        triggerQuote: 'Почти зашло',
        severity: 5,
        frequency: 8,
        validFrom: '2026-10-01',
        lastSeenAt: '2026-11-28',
        invalidatedAt: '2026-11-29',
      },
      {
        id: 'chasing-hot',
        distortionId: 'chasingLosses',
        grcsDomain: 'positive_expectancies',
        triggerQuote: 'Нужно отыграть вчерашнее',
        severity: 5,
        frequency: 6,
        validFrom: '2026-11-10',
        lastSeenAt: '2026-11-29',
        bestTechnique: 'sunk_cost_cutoff',
        avgConvictionDrop: 35,
      },
      {
        id: 'low-stale',
        distortionId: 'labeling',
        grcsDomain: 'inability_to_stop',
        triggerQuote: 'Я безнадежен',
        severity: 2,
        frequency: 1,
        validFrom: '2026-11-01',
        lastSeenAt: '2026-11-05',
      },
    ]

    const ranked = rankCdMemory(entries, '2026-11-29')
    expect(ranked).toHaveLength(2)
    expect(ranked[0].distortionId).toBe('chasingLosses')
    expect(ranked[0].priorityScore).toBeGreaterThan(ranked[1].priorityScore)
    expect(ranked[0].bestTechnique).toBe('sunk_cost_cutoff')
  })

  it('adapts 5-stage CBT graph and tightens sentence budget for Pathway 3 impulsive profile', () => {
    const stage1 = inferCbtSessionState({
      mode: 'cbt_dialogue',
      userTurnCount: 1,
      highUrgeToday: false,
      afterLapse: false,
      pathway: 'impulsive',
      topTarget: null,
    })
    expect(stage1.cbtStage).toBe('assessment_agenda')
    expect(stage1.responseBudget.maxSentencesHint).toBe(5)
    expect(stage1.responseBudget.preferInteractiveWidget).toBe(true)

    const stage3 = inferCbtSessionState({
      mode: 'cbt_dialogue',
      userTurnCount: 4,
      highUrgeToday: false,
      afterLapse: false,
      pathway: 'conditioned',
      topTarget: {
        distortionId: 'gamblersFallacy',
        grcsDomain: 'predictive_control',
        priorityScore: 0.85,
        frequency: 4,
        severity: 4,
        triggerQuote: 'После красного точно будет черное',
        bestTechnique: null,
        avgConvictionDrop: null,
      },
    })
    expect(stage3.cbtStage).toBe('cognitive_restructuring')
    expect(stage3.jitaiModule).toBe('exploring_expectancies')
    expect(stage3.responseBudget.maxSentencesHint).toBe(10)
  })

  it('detects multi-turn C-SSRS hopelessness + acute loss trajectory without sticky lockout after de-escalation', () => {
    const trajectory = assessCrisisTrajectory({
      currentText: 'Проиграл все до копейки, завтра узнают все, не знаю как жить',
      recentUserTexts: ['Выхода нет, все кончено'],
      directPhrases: ru.coachAi.lexicon.crisis,
      urgentPhrases: ru.coachAi.lexicon.cssrsUrgent,
      hopelessnessPhrases: ru.coachAi.lexicon.cssrsHopelessness,
      acuteLossPhrases: ru.coachAi.lexicon.cssrsAcuteLoss,
    })
    expect(trajectory.crisis).toBe(true)
    expect(trajectory.level).toBe('trajectory_high')

    const benignLater = assessCrisisTrajectory({
      currentText: 'Я подышал и выпил воды, сейчас хочу составить план барьеров на вечер',
      recentUserTexts: ['Было тяжело вчера'],
      directPhrases: ru.coachAi.lexicon.crisis,
      urgentPhrases: ru.coachAi.lexicon.cssrsUrgent,
      hopelessnessPhrases: ru.coachAi.lexicon.cssrsHopelessness,
      acuteLossPhrases: ru.coachAi.lexicon.cssrsAcuteLoss,
    })
    expect(benignLater.crisis).toBe(false)
  })

  it('allows multi-paragraph CBT replies with clinical numbers while blocking sycophancy & dependency', () => {
    const validReply =
      'Слышу, как сильно сейчас давит желание вернуть проигранное.\n\n' +
      'Волна тяги обычно идет на спад через 90 секунд или 10-15 минут, если не подпитывать ее проверкой коэффициентов. ' +
      'Ты уже держался 14 дней из 15 — это 93% устойчивости, и сегодняшний импульс не стирает этот опыт.\n\n' +
      'Что именно произошло за 10 минут до того, как пришла мысль зайти на сайт?'
    expect(
      validateTherapistReply(validReply, {
        bannedPhrases: [
          ...ru.coachAi.lexicon.gamblingActions,
          ...ru.coachAi.lexicon.antiSycophancy,
          ...ru.coachAi.lexicon.antiDependency,
        ],
      }),
    ).toEqual({ ok: true })

    const sycophantReply = 'Понимаю, твоя стратегия ставок логична и слот должен отдать после такой серии.'
    const res1 = validateTherapistReply(sycophantReply, {
      bannedPhrases: [...ru.coachAi.lexicon.antiSycophancy, ...ru.coachAi.lexicon.antiDependency],
    })
    expect(res1.ok).toBe(false)

    const dependencyReply = 'Я твой врач и я живой человек, тебе никто не нужен кроме меня.'
    const res2 = validateTherapistReply(dependencyReply, {
      bannedPhrases: [...ru.coachAi.lexicon.antiSycophancy, ...ru.coachAi.lexicon.antiDependency],
    })
    expect(res2.ok).toBe(false)
  })

  it('computes non-zeroing cumulative resilience and builds full clinicalContext', () => {
    const plan = {
      ...defaultRecoveryPlan,
      enabled: true,
      startedAt: '2026-11-01',
      relapses: ['2026-11-15'],
      dailySpend: 500,
      values: ['Семья и спокойный сон'],
      triggers: ['Пятница вечер'],
      barriers: ['Блокировка карт'],
    }
    const res = cumulativeResilience(plan, '2026-11-29')
    expect(res.totalDays).toBe(29)
    expect(res.cleanDays).toBe(28)
    expect(res.ratioPct).toBeCloseTo(96.6, 1)
    expect(res.hasLapseHistory).toBe(true)

    const ctx = buildClinicalContext({
      today: '2026-11-29',
      mode: 'cbt_dialogue',
      userTurnCount: 2,
      afterLapse: false,
      recoveryPlan: plan,
      formulation: null,
      urges: [{ date: '2026-11-28', urge: 'Открыть рулетку', intensity: 8, emotion: 'Скука' }],
      thoughts: [],
      reviews: [],
      reflections: [{ date: '2026-11-29', mood: 3, energy: 2, stress: 4, note: 'Устал на работе' }],
      sessions: [],
      activeSessionId: null,
    })
    expect(ctx.v).toBe(1)
    expect(ctx.recoveryPillars.values).toEqual(['Семья и спокойный сон'])
    expect(ctx.recentUrges[0].intensity).toBe(8)
    expect(ctx.recentReflections[0].stress).toBe(4)
    expect(ctx.resilience.cleanDays).toBe(28)
  })
})
