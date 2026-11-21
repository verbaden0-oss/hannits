import { describe, expect, it } from 'vitest'
import type { Weekday } from '../dates'
import {
  pacingMode,
  planCoach,
  buildBrief,
  parseBrief,
  briefKey,
  allowedNumbers,
  validateCoachText,
  detectCrisis,
  DISTORTIONS,
  isDistortionId,
  type CoachFacts,
  type CoachHabit,
  type CoachPlan,
  type PacingSignals,
} from './index'

const TODAY = '2026-11-21' // Saturday (weekday 6)

function mockHabit(id: string, patch: Partial<CoachHabit> = {}): CoachHabit {
  return {
    id,
    title: id,
    days: [1, 2, 3, 4, 5, 6, 7],
    createdAt: '2026-01-01',
    archived: false,
    level: 0,
    levels: 3,
    current: 0,
    ...patch,
  }
}

function mockFacts(patch: Partial<CoachFacts> = {}): CoachFacts {
  return {
    totalCheckins: 10,
    todayWeekday: 6 as Weekday,
    weekdayRate: { 1: 0.8, 2: 0.8, 3: 0.8, 4: 0.8, 5: 0.8, 6: 0.8, 7: 0.8 },
    bestWeekday: 1 as Weekday,
    worstWeekday: 4 as Weekday,
    worstWeekdayMisses: 0,
    plannedToday: 3,
    doneToday: 0,
    allDoneToday: false,
    habits: [],
    openToday: [],
    weekDone: 10,
    lastWeekDone: 8,
    moodPracticeDiff: null,
    stalledTask: null,
    ...patch,
  }
}

const emptySignals: PacingSignals = {
  recoveryEnabled: false,
  urges: [],
  lapses: [],
  moods: [],
  pausedHabitsCount: 0,
}

describe('Stage 1 (#99) Coach Engine V2', () => {
  describe('Pacing Mode (pacingMode)', () => {
    it('returns afterLapse when recovery enabled and lapse occurred within 3 days', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        lapses: ['2026-11-20'], // yesterday
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('afterLapse')
    })

    it('ignores lapse older than 3 days for afterLapse', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        lapses: ['2026-11-15'], // 6 days ago
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('steady')
    })

    it('ignores lapse if recovery is not enabled', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: false,
        lapses: ['2026-11-21'],
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('steady')
    })

    it('afterLapse takes strict priority over overload signals', () => {
      const signals: PacingSignals = {
        recoveryEnabled: true,
        lapses: ['2026-11-20'],
        urges: [
          { date: '2026-11-21', hour: 10, intensity: 9 },
          { date: '2026-11-21', hour: 11, intensity: 9 },
          { date: '2026-11-20', hour: 12, intensity: 8 },
        ],
        moods: [{ date: '2026-11-21', mood: 1 }, { date: '2026-11-20', mood: 1 }],
        pausedHabitsCount: 3,
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('afterLapse')
    })

    it('returns overload when >= 3 urges within 48h in recovery', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        urges: [
          { date: '2026-11-21', hour: 10, intensity: 4 },
          { date: '2026-11-20', hour: 14, intensity: 5 },
          { date: '2026-11-20', hour: 20, intensity: 3 },
        ],
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('overload')
    })

    it('returns overload when urge intensity >= 8 within 24h in recovery', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        urges: [{ date: '2026-11-21', hour: 10, intensity: 8 }],
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('overload')
    })

    it('returns overload when 2 or more habits are paused/frozen', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        pausedHabitsCount: 2,
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('overload')
    })

    it('returns overload when mood <= 2 two days in a row', () => {
      const signals: PacingSignals = {
        ...emptySignals,
        moods: [
          { date: '2026-11-21', mood: 2 },
          { date: '2026-11-20', mood: 1 },
        ],
      }
      expect(pacingMode({ habits: [], checkins: [] }, signals, TODAY)).toBe('overload')
    })

    it('overload takes strict priority over momentum', () => {
      const habit = mockHabit('h1')
      const checkins = Array.from({ length: 14 }, (_, i) => ({
        habitId: 'h1',
        date: `2026-11-${String(8 + i).padStart(2, '0')}`,
        status: 'done' as const,
      }))
      const signals: PacingSignals = {
        ...emptySignals,
        pausedHabitsCount: 2,
      }
      expect(pacingMode({ habits: [habit], checkins }, signals, TODAY)).toBe('overload')
    })

    it('returns momentum when 14-day completion >= 80% without contraindications', () => {
      const habit = mockHabit('h1')
      const checkins = Array.from({ length: 14 }, (_, i) => ({
        habitId: 'h1',
        date: `2026-11-${String(8 + i).padStart(2, '0')}`,
        status: 'done' as const,
      }))
      expect(pacingMode({ habits: [habit], checkins }, emptySignals, TODAY)).toBe('momentum')
    })

    it('momentum is blocked when urge intensity >= 7 within 72h', () => {
      const habit = mockHabit('h1')
      const checkins = Array.from({ length: 14 }, (_, i) => ({
        habitId: 'h1',
        date: `2026-11-${String(8 + i).padStart(2, '0')}`,
        status: 'done' as const,
      }))
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        urges: [{ date: '2026-11-20', hour: 12, intensity: 7 }],
      }
      expect(pacingMode({ habits: [habit], checkins }, signals, TODAY)).toBe('steady')
    })

    it('momentum is blocked when lapse occurred within 14 days', () => {
      const habit = mockHabit('h1')
      const checkins = Array.from({ length: 14 }, (_, i) => ({
        habitId: 'h1',
        date: `2026-11-${String(8 + i).padStart(2, '0')}`,
        status: 'done' as const,
      }))
      const signals: PacingSignals = {
        ...emptySignals,
        recoveryEnabled: true,
        lapses: ['2026-11-12'], // 9 days ago
      }
      expect(pacingMode({ habits: [habit], checkins }, signals, TODAY)).toBe('steady')
    })

    it('returns steady when neither momentum nor overload conditions met', () => {
      expect(pacingMode({ habits: [], checkins: [] }, emptySignals, TODAY)).toBe('steady')
    })
  })

  describe('Lever Planning (planCoach)', () => {
    it('in afterLapse mode, always forces aveReset with openLapseReview and urgent: true', () => {
      const signals: PacingSignals = { ...emptySignals, recoveryEnabled: true, lapses: [TODAY] }
      const plan = planCoach({
        facts: mockFacts(),
        signals,
        today: TODAY,
        hour: 20,
        tone: 'hard', // tone cannot override
      })
      expect(plan).not.toBeNull()
      expect(plan?.lever).toBe('aveReset')
      expect(plan?.message.kind).toBe('reset')
      expect(plan?.action?.kind).toBe('openLapseReview')
      expect(plan?.urgent).toBe(true)
      expect(plan?.pacing).toBe('afterLapse')
    })

    it('in overload mode, always forces compassion with openSos and urgent: true', () => {
      const signals: PacingSignals = { ...emptySignals, pausedHabitsCount: 2 }
      const plan = planCoach({
        facts: mockFacts(),
        signals,
        today: TODAY,
        hour: 20,
        tone: 'hard',
      })
      expect(plan).not.toBeNull()
      expect(plan?.lever).toBe('compassion')
      expect(plan?.message.kind).toBe('care')
      expect(plan?.action?.kind).toBe('openSos')
      expect(plan?.urgent).toBe(true)
      expect(plan?.pacing).toBe('overload')
    })

    it('in overload and afterLapse, lossAversion, identityStake and futurePacing NEVER appear', () => {
      const openHabit = {
        id: 'h1',
        title: 'Running',
        rate: 0.9,
        planned: 10,
        current: 15,
        level: 1,
        levels: 3,
        openToday: true,
        identity: 'Athlete',
      }
      const facts = mockFacts({ openToday: [openHabit], plannedToday: 1, doneToday: 0 })
      const overloadSignals: PacingSignals = { ...emptySignals, pausedHabitsCount: 3 }

      const plan = planCoach({
        facts,
        signals: overloadSignals,
        today: TODAY,
        hour: 21,
        tone: 'hard',
      })

      expect(plan?.lever).not.toBe('lossAversion')
      expect(plan?.lever).not.toBe('identityStake')
      expect(plan?.lever).not.toBe('futurePacing')
      expect(plan?.lever).toBe('compassion')
    })

    it('soft tone blocks lossAversion, patternExposure, futurePacing, and identityStake', () => {
      const openHabit = {
        id: 'h1',
        title: 'Reading',
        rate: 0.9,
        planned: 10,
        current: 5,
        level: 1,
        levels: 3,
        openToday: true,
        identity: 'Reader',
      }
      const facts = mockFacts({
        openToday: [openHabit],
        plannedToday: 1,
        doneToday: 0,
        worstWeekday: 6 as Weekday,
        weekdayRate: { 1: null, 2: null, 3: null, 4: null, 5: null, 6: 0.2, 7: null },
        worstWeekdayMisses: 4,
      })

      const plan = planCoach({
        facts,
        signals: emptySignals,
        today: TODAY,
        hour: 20, // evening
        tone: 'soft',
      })

      expect(plan?.lever).toBeNull() // Falls back to V1 line, no pressure levers
    })

    it('direct tone triggers lossAversion in the evening for streak >= 3', () => {
      const openHabit = {
        id: 'h1',
        title: 'Code',
        rate: 0.9,
        planned: 10,
        current: 10,
        level: 1,
        levels: 3,
        openToday: true,
      }
      const facts = mockFacts({ openToday: [openHabit] })
      const plan = planCoach({
        facts,
        signals: emptySignals,
        today: TODAY,
        hour: 19,
        tone: 'direct',
      })
      expect(plan?.lever).toBe('lossAversion')
      expect(plan?.action).toEqual({ kind: 'miniHabit', habitId: 'h1', minutes: 2 })
      expect(plan?.urgent).toBe(true)
    })

    it('direct tone triggers patternExposure when today is worst weekday with >= 3 misses and rate < 0.5', () => {
      const facts = mockFacts({
        worstWeekday: 6 as Weekday,
        weekdayRate: { 1: 0.8, 2: 0.8, 3: 0.8, 4: 0.8, 5: 0.8, 6: 0.25, 7: 0.8 },
        worstWeekdayMisses: 4,
        stalledTask: { id: 'task-1', title: 'File taxes', postponedCount: 3 },
      })
      const plan = planCoach({
        facts,
        signals: emptySignals,
        today: TODAY,
        hour: 10,
        tone: 'direct',
      })
      expect(plan?.lever).toBe('patternExposure')
      expect(plan?.message.kind).toBe('pattern')
      expect(plan?.urgent).toBe(true)
    })

    it('hard tone triggers identityStake for open habit with identity', () => {
      const openHabit = {
        id: 'h1',
        title: 'System Building',
        rate: 0.8,
        planned: 10,
        current: 1,
        level: 1,
        levels: 3,
        openToday: true,
        identity: 'I build systems daily',
      }
      const facts = mockFacts({ openToday: [openHabit] })
      const plan = planCoach({
        facts,
        signals: emptySignals,
        today: TODAY,
        hour: 11,
        tone: 'hard',
      })
      expect(plan?.lever).toBe('identityStake')
      expect(plan?.message.kind).toBe('identity')
    })

    it('activates momentum pacing and momentumChallenge when real habits and checkins are passed (#107)', () => {
      const habit = {
        id: 'h1',
        title: 'Чтение',
        days: [1, 2, 3, 4, 5, 6, 7] as const,
        createdAt: '2026-10-01',
        archived: false,
        level: 0,
        levels: 3,
        current: 12,
      }
      const checkins = Array.from({ length: 14 }, (_, i) => ({
        habitId: 'h1',
        date: `2026-11-${String(8 + i).padStart(2, '0')}`,
        status: 'done' as const,
      }))
      const facts = mockFacts({
        habits: [{ id: 'h1', title: 'Чтение', rate: 0.95, planned: 14, current: 12, level: 0, levels: 3, openToday: true }],
        openToday: [{ id: 'h1', title: 'Чтение', rate: 0.95, planned: 14, current: 12, level: 0, levels: 3, openToday: true }],
      })

      const plan = planCoach({
        facts,
        signals: emptySignals,
        today: TODAY,
        hour: 10,
        tone: 'direct',
        habits: [habit],
        checkins,
      })

      expect(plan?.pacing).toBe('momentum')
      expect(plan?.lever).toBe('momentumChallenge')
      expect(plan?.action).toEqual({ kind: 'levelUp', habitId: 'h1' })
    })
  })

  describe('Brief Construction and Parsing (buildBrief, parseBrief, briefKey)', () => {
    it('builds brief with whitelist of fields only and no user names or notes', () => {
      const plan: CoachPlan = {
        message: { kind: 'risk', title: 'A very long habit name that exceeds the maximum allowed length of forty characters', streak: 12 },
        lever: 'lossAversion',
        action: { kind: 'miniHabit', habitId: 'h1', minutes: 2 },
        pacing: 'steady',
        urgent: true,
      }
      const facts = mockFacts()
      const brief = buildBrief(plan, facts, { date: TODAY, hour: 19, tone: 'direct' })

      expect(brief.v).toBe(1)
      expect(brief.slot).toBe('evening')
      expect((brief.message.title as string).length).toBeLessThanOrEqual(40)
      expect(brief).not.toHaveProperty('name')
      expect(brief).not.toHaveProperty('notes')
      expect(brief).not.toHaveProperty('username')
    })

    it('truncates identity to 60 chars only for identityStake, excludes it for other levers', () => {
      const longIdentity = 'This is an extremely long identity description that definitely surpasses sixty characters in length'
      const planIdentity: CoachPlan = {
        message: { kind: 'identity', title: 'Habit', identity: longIdentity },
        lever: 'identityStake',
        action: null,
        pacing: 'steady',
        urgent: false,
      }
      const briefWithId = buildBrief(planIdentity, mockFacts(), { date: TODAY, hour: 12, tone: 'hard' })
      expect(briefWithId.message.identity).toBeDefined()
      expect((briefWithId.message.identity as string).length).toBeLessThanOrEqual(60)

      const planOther: CoachPlan = {
        message: { kind: 'risk', title: 'Habit', streak: 5 },
        lever: 'lossAversion',
        action: null,
        pacing: 'steady',
        urgent: false,
      }
      const briefWithoutId = buildBrief(planOther, mockFacts(), { date: TODAY, hour: 12, tone: 'direct' })
      expect(briefWithoutId.message.identity).toBeUndefined()
    })

    it('parseBrief validates correct brief and rejects corrupt objects', () => {
      const plan: CoachPlan = {
        message: { kind: 'care' },
        lever: 'compassion',
        action: null,
        pacing: 'overload',
        urgent: true,
      }
      const brief = buildBrief(plan, mockFacts(), { date: TODAY, hour: 8, tone: 'soft' })
      expect(parseBrief(brief)).not.toBeNull()

      expect(parseBrief(null)).toBeNull()
      expect(parseBrief({ v: 2 })).toBeNull()
      expect(parseBrief({ ...brief, slot: 'midnight' })).toBeNull()
      expect(parseBrief({ ...brief, tone: 'aggressive' })).toBeNull()
    })

    it('briefKey produces a stable 8-character FNV-1a hex string', () => {
      const plan: CoachPlan = {
        message: { kind: 'care' },
        lever: 'compassion',
        action: null,
        pacing: 'overload',
        urgent: true,
      }
      const brief1 = buildBrief(plan, mockFacts(), { date: TODAY, hour: 8, tone: 'soft' })
      const brief2 = buildBrief(plan, mockFacts(), { date: TODAY, hour: 8, tone: 'soft' })
      const key1 = briefKey(brief1)
      const key2 = briefKey(brief2)
      expect(key1).toBe(key2)
      expect(key1).toMatch(/^[0-9a-f]{8}$/)

      // Same slot, different hour -> same cache key
      const briefSameSlotDiffHour = buildBrief(plan, mockFacts(), { date: TODAY, hour: 10, tone: 'soft' })
      expect(briefKey(briefSameSlotDiffHour)).toBe(key1)

      // Different nested facts/message -> DIFFERENT cache key (regression for JSON.stringify replacer bug #107)
      const briefDiffFacts = buildBrief(plan, mockFacts({ weekDone: 99 }), { date: TODAY, hour: 8, tone: 'soft' })
      expect(briefKey(briefDiffFacts)).not.toBe(key1)
      const briefDiffMsg = buildBrief(
        { ...plan, message: { kind: 'risk', title: 'Медитация', streak: 10 }, lever: 'lossAversion' },
        mockFacts(),
        { date: TODAY, hour: 8, tone: 'soft' },
      )
      const briefDiffTitle = buildBrief(
        { ...plan, message: { kind: 'risk', title: 'Зарядка', streak: 10 }, lever: 'lossAversion' },
        mockFacts(),
        { date: TODAY, hour: 8, tone: 'soft' },
      )
      expect(briefKey(briefDiffMsg)).not.toBe(briefKey(briefDiffTitle))
    })

    it('allowedNumbers extracts all integer numbers from brief', () => {
      const plan: CoachPlan = {
        message: { kind: 'risk', title: 'Running', streak: 19 },
        lever: 'lossAversion',
        action: { kind: 'miniHabit', habitId: 'h1', minutes: 2 },
        pacing: 'steady',
        urgent: true,
      }
      const facts = mockFacts({ plannedToday: 4, doneToday: 1, weekDone: 14, lastWeekDone: 11 })
      const brief = buildBrief(plan, facts, { date: TODAY, hour: 20, tone: 'direct' })
      const numbers = allowedNumbers(brief)

      expect(numbers.has(19)).toBe(true) // streak
      expect(numbers.has(2)).toBe(true)  // minutes
      expect(numbers.has(4)).toBe(true)  // plannedToday
      expect(numbers.has(1)).toBe(true)  // doneToday
      expect(numbers.has(14)).toBe(true) // weekDone
      expect(numbers.has(11)).toBe(true) // lastWeekDone
      expect(numbers.has(140)).toBe(true) // maxChars
    })
  })

  describe('Validator (validateCoachText)', () => {
    const defaultRules = {
      allowedNumbers: new Set([2, 5, 10, 14, 140]),
      bannedWords: ['слабак', 'лузер', 'капризный', 'стыд'],
      maxChars: 140,
      maxSentences: 2,
    }

    it('approves compliant text', () => {
      const text = '10 дней подряд. Сделай мини-версию на 2 минуты, и серия продолжит жить.'
      const res = validateCoachText(text, defaultRules)
      expect(res.ok).toBe(true)
    })

    it('rejects empty or whitespace-only text', () => {
      expect(validateCoachText('', defaultRules).ok).toBe(false)
      expect(validateCoachText('   ', defaultRules).ok).toBe(false)
    })

    it('rejects text exceeding maxChars', () => {
      const longText = 'А'.repeat(141)
      const res = validateCoachText(longText, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toBe('max-chars-exceeded')
    })

    it('rejects text exceeding maxSentences', () => {
      const threeSentences = 'Первая фраза. Вторая фраза! Третья фраза?'
      const res = validateCoachText(threeSentences, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toBe('max-sentences-exceeded')
    })

    it('catches invented / unauthorized numbers', () => {
      const text = 'Ты пропустил уже 99 дней. Сделай 5 минут.'
      const res = validateCoachText(text, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toContain('unauthorized-number: 99')
    })

    it('catches banned words and labels even with punctuation and capitalization', () => {
      const text = 'Не веди себя как слабак! Сделай 2 минуты.'
      const res = validateCoachText(text, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toContain('banned-word')
    })

    it('rejects CJK characters', () => {
      const text = 'Привет мир \u4E2D\u6587 сделай 2 минуты.'
      const res = validateCoachText(text, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toBe('cjk-detected')
    })

    it('rejects markdown and hyperlinks', () => {
      expect(validateCoachText('Сделай **2 минуты** прямо сейчас.', defaultRules).ok).toBe(false)
      expect(validateCoachText('Посмотри на сайте https://example.com подробности.', defaultRules).ok).toBe(false)
      expect(validateCoachText('Подробнее на www.site.ru', defaultRules).ok).toBe(false)
    })

    it('rejects predominantly Latin text', () => {
      const text = 'Just do 2 minutes right now for your habit.'
      const res = validateCoachText(text, defaultRules)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.reason).toBe('insufficient-cyrillic')
    })
  })

  describe('Crisis Protocol (detectCrisis)', () => {
    const crisisPhrases = [
      'покончить с собой',
      'не хочу жить',
      'убить себя',
      'суицид',
      'самоубийств',
      'лучше бы меня не было',
      'нет смысла жить',
      'причинить себе вред',
    ]

    it('detects crisis phrases accurately with punctuation and case', () => {
      expect(detectCrisis('Я больше не хочу жить, всё кончено', crisisPhrases)).toBe(true)
      expect(detectCrisis('Думаю покончить с собой...', crisisPhrases)).toBe(true)
      expect(detectCrisis('В моей жизни больше нет смысла жить.', crisisPhrases)).toBe(true)
    })

    it('does NOT trigger on benign phrases like "вскрыть мысль"', () => {
      expect(detectCrisis('Хочу вскрыть мысль и разобрать её', crisisPhrases)).toBe(false)
      expect(detectCrisis('Вскрыть автоматическую установку', crisisPhrases)).toBe(false)
    })

    it('returns false for ordinary everyday texts', () => {
      expect(detectCrisis('Сегодня отличный день для пробежки', crisisPhrases)).toBe(false)
      expect(detectCrisis('', crisisPhrases)).toBe(false)
    })
  })

  describe('Distortions Registry', () => {
    it('contains all 15 cognitive distortions and type guard works', () => {
      expect(DISTORTIONS).toHaveLength(15)
      expect(isDistortionId('allOrNothing')).toBe(true)
      expect(isDistortionId('gamblersFallacy')).toBe(true)
      expect(isDistortionId('unknownDistortion')).toBe(false)
    })
  })
})
