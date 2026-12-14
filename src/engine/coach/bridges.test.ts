import { describe, it, expect } from 'vitest'
import {
  analyzePsychology,
  buildChatSnapshot,
  deriveAutoMemoryFacts,
  selectDailyBridges,
  selectChatChips,
  validateAiProposals,
  validateMemoryNote,
  validateMemoryUpdates,
  type ChatSnapshotInput,
} from './index'

function makeInput(overrides: Partial<ChatSnapshotInput> = {}): ChatSnapshotInput {
  return {
    today: '2026-11-21',
    weekday: 6,
    hour: 15,
    pacing: 'steady',
    tone: 'direct',
    habits: [
      {
        id: 'h1',
        title: 'Чтение',
        mini: '1 страница',
        time: '08:00',
        anchor: null,
        fallback: 'Аудио 2 мин',
        days: [1, 2, 3, 4, 5, 6, 7],
        createdAt: '2026-10-01',
        archived: false,
        level: 1,
        levels: 3,
        current: 5,
        paused: false,
        progression: ['1 страница', '10 минут', '20 минут'],
      },
      {
        id: 'h2',
        title: 'Чай вечером',
        mini: 'Стакан воды',
        time: '21:00',
        anchor: null,
        fallback: null,
        days: [1, 2, 3, 4, 5, 6, 7],
        createdAt: '2026-10-01',
        archived: false,
        level: 0,
        levels: 2,
        current: 3,
        paused: false,
      },
    ],
    checkins: [
      { habitId: 'h1', date: '2026-11-15', status: 'mini', updatedAt: 1 },
      { habitId: 'h1', date: '2026-11-16', status: 'mini', updatedAt: 2 },
      { habitId: 'h1', date: '2026-11-17', status: 'mini', updatedAt: 3 },
      { habitId: 'h1', date: '2026-11-18', status: 'mini', updatedAt: 4 },
      { habitId: 'h1', date: '2026-11-19', status: 'done', updatedAt: 5 },
      { habitId: 'h1', date: '2026-11-20', status: 'mini', updatedAt: 6 },
    ],
    tasks: [
      {
        id: 't1',
        title: 'Сдать отчёт',
        status: 'open',
        date: '2026-11-21',
        time: null,
        durationMin: 25,
        priority: 2,
        postponedCount: 3,
        goalId: null,
      },
    ],
    goals: [
      {
        id: 'g1',
        title: 'Выучить английский',
        status: 'active',
        why: 'Для общения в поездках',
        targetDate: null,
        habitId: null,
        skillId: null,
        milestones: [{ id: 'm1', title: 'Пройти вводный тест', done: false }],
      },
    ],
    skills: [
      {
        id: 's1',
        kind: 'skill',
        title: 'Гитара',
        goal: 'Играть песни',
        minutesPerSession: 15,
        days: [1, 3, 5],
        stageWeeks: 3,
        stages: [{ minutes: 15 }],
        currentStage: 0,
      },
    ],
    sessions: [
      { skillId: 's1', date: '2026-11-19', minutes: 15, focus: 'Смена аккордов Am-C', rating: 7 },
    ],
    reflections: [
      { date: '2026-11-20', mood: 4 },
    ],
    recoveryEnabled: true,
    riskWindows: [
      { weekday: 6, startHour: 20, endHour: 22, count: 3, avgIntensity: 7.5, score: 6 },
    ],
    hourOfMs: () => 21,
    ...overrides,
  }
}

describe('ChatSnapshotV2 & SmartBridge (#113)', () => {
  it('builds compact 7-day behavioral digest with median actual hour and mini rate', () => {
    const snap = buildChatSnapshot(makeInput())
    expect(snap.v).toBe(2)
    expect(snap.habits[0].log7d).toBe('mmmmdm.')
    expect(snap.habits[0].actualHour).toBe(21)
    expect(snap.habits[0].miniRate14d).toBe(83)
    expect(snap.recoveryMeta).toEqual({
      enabled: true,
      riskWindowHourToday: 20,
      hasRiskWindowGap: true,
    })
    expect(snap.skills[0].lastFocus).toBe('Смена аккордов Am-C')
  })

  it('derives deterministic auto-memory facts without duplicates', () => {
    const snap = buildChatSnapshot(makeInput())
    const facts = deriveAutoMemoryFacts({
      snapshot: snap,
      pairs: [
        { anchorHabitId: 'h2', anchorTitle: 'Чай вечером', targetHabitId: 'h1', targetTitle: 'Чтение', ratePct: 88, coDays: 6 },
      ],
      bestWeekday: 2,
      worstWeekday: 5,
      weekdayRate: { 2: 0.9, 5: 0.4 },
    })
    expect(facts.length).toBeGreaterThanOrEqual(3)
    expect(facts.some((f) => f.kind === 'bestWeekday')).toBe(true)
    expect(facts.some((f) => f.kind === 'habitPair')).toBe(true)
    expect(facts.some((f) => f.kind === 'habitActualHour' && f.hour === 21)).toBe(true)
  })

  it('prioritizes risk shield and suppresses productivity proposals in afterLapse/overload safety mode', () => {
    // Normal mode: risk shield (90) beats stuckTask (84), simplifyHabit (78), orphanGoal (72)
    const normalSnap = buildChatSnapshot(makeInput())
    const normalRes = selectDailyBridges({
      snapshot: normalSnap,
      pairs: [],
      shieldDefaultTitle: 'Пауза и прогулка',
      pairAnchorText: (t) => `после «${t}»`,
    })
    expect(normalRes.primary?.reasonKind).toBe('riskShield')
    expect(normalRes.inbox.slice(0, 2).map((i) => i.reasonKind)).toEqual(['riskShield', 'stuckTask'])
    expect(normalRes.inbox.length).toBeLessThanOrEqual(4)
    expect(normalRes.chips.length).toBeGreaterThanOrEqual(3)
    expect(normalRes.chips.length).toBeLessThanOrEqual(4)

    // Safety mode (overload): ONLY gentleDay & riskShield allowed — zero stuckTask/orphanGoal/simplifyHabit
    const safeSnap = buildChatSnapshot(makeInput({ pacing: 'overload', riskWindows: [] }))
    const safeRes = selectDailyBridges({
      snapshot: safeSnap,
      pairs: [],
      shieldDefaultTitle: 'Пауза и прогулка',
      pairAnchorText: (t) => `после «${t}»`,
    })
    expect(safeRes.primary?.reasonKind).toBe('gentleDay')
    expect(safeRes.inbox.every((c) => c.reasonKind === 'gentleDay' || c.reasonKind === 'riskShield')).toBe(true)
    expect(safeRes.chips).not.toContain('splitStuckTask')
    expect(safeRes.chips).not.toContain('habitForGoal')
  })

  it('offers a day plan for open tasks even when no habit is scheduled', () => {
    const snapshot = buildChatSnapshot(makeInput({ habits: [] }))
    expect(snapshot.tasks).toHaveLength(1)
    expect(selectChatChips(snapshot, [], false)).toContain('lightenDay')
  })

  it('does not offer the day plan when there are no current obligations', () => {
    const snapshot = buildChatSnapshot(makeInput({
      habits: [],
      tasks: [],
      goals: [],
      skills: [],
      recoveryEnabled: false,
      riskWindows: [],
    }))
    expect(selectChatChips(snapshot, [], false)).not.toContain('lightenDay')
  })

  it('respects 7-day dismissed cooldown and surfaces pairAnchor / timeDrift when higher ones dismissed', () => {
    const snap = buildChatSnapshot(makeInput({ riskWindows: [], tasks: [], goals: [] }))
    const res = selectDailyBridges({
      snapshot: snap,
      pairs: [
        { anchorHabitId: 'h2', anchorTitle: 'Чай вечером', targetHabitId: 'h1', targetTitle: 'Чтение', ratePct: 88, coDays: 6 },
      ],
      dismissedIds: new Set(['simplify_habit:h1:1']),
      shieldDefaultTitle: 'Пауза и прогулка',
      pairAnchorText: (t) => `после «${t}»`,
    })
    expect(res.primary?.reasonKind).toBe('pairAnchor')
    expect(res.inbox[1]?.reasonKind).toBe('timeDrift')
  })

  it('strictly validates AI proposals against snapshot ID allowlists and drops hallucinated or unsafe actions', () => {
    const snap = buildChatSnapshot(makeInput())
    const raw = [
      // Valid split_task on real task t1
      {
        title: 'Разбить «Сдать отчёт» на 2 шага',
        ctaLabel: 'Разбить задачу',
        action: {
          kind: 'split_task',
          taskId: 't1',
          steps: [
            { title: 'Открыть таблицу и собрать цифры', date: '2026-11-21', durationMin: 10 },
            { title: 'Отправить черновик коллеге', date: '2026-11-22', durationMin: 10 },
          ],
        },
      },
      // Hallucinated habitId -> MUST be dropped
      {
        title: 'Сменить время',
        ctaLabel: 'Перенести',
        action: { kind: 'update_habit', habitId: 'fake-id-999', patch: { time: '21:00' } },
      },
      // Gambling banned word -> MUST be dropped
      {
        title: 'Сделать ставку',
        ctaLabel: 'Открыть',
        action: { kind: 'create_task', title: 'Поставить ставку вечером', date: '2026-11-21' },
      },
      // Valid add_skill_cards on real skill s1
      {
        title: 'Карточки по аккордам',
        ctaLabel: 'Добавить 2 карточки',
        action: {
          kind: 'add_skill_cards',
          skillId: 's1',
          cards: [
            { front: 'Аккорд Am', back: 'x02210' },
            { front: 'Аккорд C', back: 'x32010' },
          ],
        },
      },
    ]

    const validated = validateAiProposals(raw, snap, ['ставка', 'слабак'])
    expect(validated).toHaveLength(2)
    expect(validated[0].action.kind).toBe('split_task')
    expect(validated[1].action.kind).toBe('add_skill_cards')
  })

  it('validates edits for existing tasks, habits, goals, and skills with field and range limits', () => {
    const snap = buildChatSnapshot(makeInput())
    const routineEdits = validateAiProposals(
      [
        {
          title: 'Уточнить задачу',
          ctaLabel: 'Применить',
          action: {
            kind: 'update_task',
            taskId: 't1',
            patch: { title: 'Отправить итоговый отчёт', date: '2026-11-22', durationMin: 30, priority: 1, goalId: 'g1' },
          },
        },
        {
          title: 'Уточнить цель',
          ctaLabel: 'Обновить',
          action: {
            kind: 'update_goal',
            goalId: 'g1',
            patch: { title: 'Подтянуть английский', why: 'Для общения в поездках', targetDate: '2027-03-01' },
          },
        },
        {
          title: 'Настроить привычку',
          ctaLabel: 'Обновить',
          action: {
            kind: 'update_habit',
            habitId: 'h1',
            patch: { title: 'Читать каждый день', days: [1, 3, 5], level: 2 },
          },
        },
        {
          title: 'Подменить задачу',
          ctaLabel: 'Применить',
          action: { kind: 'update_task', taskId: 'invented-task', patch: { title: 'Выдуманная задача' } },
        },
      ],
      snap,
      [],
    )
    expect(routineEdits).toHaveLength(3)
    expect(routineEdits.map((proposal) => proposal.action.kind)).toEqual(['update_task', 'update_goal', 'update_habit'])
    expect(routineEdits[0].domain).toBe('plan')
    expect(routineEdits[1].domain).toBe('path')
    expect(routineEdits[2].action).toMatchObject({
      kind: 'update_habit',
      patch: { days: [1, 3, 5], level: 2 },
    })

    const skillEdit = validateAiProposals(
      [
        {
          title: 'Уточнить занятия',
          ctaLabel: 'Обновить',
          action: {
            kind: 'update_skill',
            skillId: 's1',
            patch: { title: 'Гитара: смена аккордов', goal: 'Играть две песни', days: [2, 4], minutesPerSession: 20, stageWeeks: 4 },
          },
        },
      ],
      snap,
      [],
    )
    expect(skillEdit).toHaveLength(1)
    expect(skillEdit[0].action).toMatchObject({ kind: 'update_skill', patch: { days: [2, 4], minutesPerSession: 20 } })
    expect(skillEdit[0].domain).toBe('path')

    const unsafeEdits = validateAiProposals(
      [
        { title: 'Сменить статус', ctaLabel: 'Готово', action: { kind: 'update_task', taskId: 't1', patch: { status: 'done' } } },
        { title: 'Несуществующая дата', ctaLabel: 'Обновить', action: { kind: 'update_task', taskId: 't1', patch: { date: '2026-02-30' } } },
        { title: 'Некорректные дни', ctaLabel: 'Обновить', action: { kind: 'update_habit', habitId: 'h1', patch: { days: [1, 1] } } },
        { title: 'Чужой навык', ctaLabel: 'Обновить', action: { kind: 'update_skill', skillId: 'fake-skill', patch: { title: 'Чтение' } } },
      ],
      snap,
      [],
    )
    expect(unsafeEdits).toHaveLength(0)
    const invalidLevel = validateAiProposals(
      [{ title: 'Слишком высокий уровень', ctaLabel: 'Обновить', action: { kind: 'update_habit', habitId: 'h1', patch: { level: 3 } } }],
      snap,
      [],
    )
    expect(invalidLevel).toHaveLength(0)
  })

  it('validates memoryNote rejecting PII, links, duplicates, and unsafe words', () => {
    expect(
      validateMemoryNote(
        { category: 'schedule', text: 'По средам поздние созвоны до 21:00' },
        ['Лучший день — вторник'],
        ['ставка'],
      ),
    ).toEqual({ category: 'schedule', text: 'По средам поздние созвоны до 21:00' })

    // Duplicate rejected
    expect(
      validateMemoryNote(
        { category: 'schedule', text: 'по средам поздние созвоны до 21:00' },
        ['По средам поздние созвоны до 21:00'],
        [],
      ),
    ).toBeNull()

    // Phone / email / link rejected
    expect(
      validateMemoryNote({ category: 'trigger', text: 'Звонить другу +7 999 123-45-67' }, [], []),
    ).toBeNull()
    expect(
      validateMemoryNote({ category: 'preference', text: 'Смотреть https://example.com вечером' }, [], []),
    ).toBeNull()
  })

  it('validates create_goal_plan and create_coping_card proposals', () => {
    const snap = buildChatSnapshot(makeInput())
    const proposals = validateAiProposals(
      [
        {
          title: 'План для пробежки 5 км',
          ctaLabel: 'Создать цель',
          action: {
            kind: 'create_goal_plan',
            title: 'Пробежать 5 км',
            why: 'Больше выносливости',
            milestones: ['Первые 2 км', 'Первые 5 км'],
            tasks: [
              { title: 'Надеть форму и выйти на 15 минут', date: '2026-11-22', time: '08:00', priority: 1 },
              { title: 'Сделать разминку суставов', date: '2026-11-23' },
            ],
          },
        },
        {
          title: 'Дублирующая цель должна отброситься',
          ctaLabel: 'Не выйдет',
          action: {
            kind: 'create_goal_plan',
            title: 'Выучить английский',
            tasks: [{ title: 'Шаг 1', date: '2026-11-22' }],
          },
        },
        {
          title: 'Coping-карта на вечер',
          ctaLabel: 'Сохранить карту',
          action: {
            kind: 'create_coping_card',
            title: 'Вечерняя скука',
            trigger: 'Устал после работы и открываю телефон',
            thought: 'Желание спадёт за 10 минут, если сменю обстановку',
            action: 'Выпить воды и выйти на 5 минут на балкон',
            color: 'blue',
            icon: 'shield',
          },
        },
      ],
      snap,
      [],
    )

    expect(proposals).toHaveLength(2)
    expect(proposals[0].action.kind).toBe('create_goal_plan')
    expect(proposals[1].action).toMatchObject({ kind: 'create_coping_card', icon: 'shield-check' })
  })

  it('validates memoryUpdates with add/replace/contradict and degrades invalid targetId', () => {
    const updates = validateMemoryUpdates(
      [
        {
          op: 'replace',
          targetId: 'mem-1',
          category: 'like',
          text: 'Предпочитает утренние 10-минутные блоки',
          reasoning: 'Утром лучше концентрация по логам',
        },
        {
          op: 'contradict',
          targetId: 'mem-1',
          category: 'contradiction',
          text: 'Вечерние планы стабильно переносятся из-за усталости',
        },
        {
          op: 'replace',
          targetId: 'missing-id',
          category: 'character',
          text: 'Быстро теряет интерес без маленьких побед',
        },
        {
          op: 'add',
          category: 'like',
          text: 'Предпочитает утренние 10-минутные блоки',
        },
      ],
      new Set(['mem-1']),
      [],
      [],
    )

    expect(updates).toHaveLength(3)
    expect(updates[0]).toMatchObject({ op: 'replace', targetId: 'mem-1', category: 'like' })
    expect(updates[1]).toMatchObject({ op: 'contradict', targetId: 'mem-1', category: 'contradiction' })
    expect(updates[2].op).toBe('add')
    expect(updates[2].targetId).toBeUndefined()
  })

  it('suggests Coping card in selectDailyBridges when highUrgeNoCoping holds', () => {
    const input = makeInput({
      recoveryEnabled: true,
    })
    const psychology = analyzePsychology({
      today: '2026-11-21',
      pacing: 'steady',
      habits: [],
      checkins: [],
      tasks: [],
      goals: [],
      thoughts: [],
      urges: [{ date: '2026-11-21', intensity: 8 }],
      copingCardsCount: 0,
      riskWindows: [],
      memory: [],
    })
    const snap = buildChatSnapshot({ ...input, psychology })
    const res = selectDailyBridges({
      snapshot: snap,
      pairs: [],
      highUrgeToday: true,
      shieldDefaultTitle: 'Пауза',
      pairAnchorText: (t) => `после «${t}»`,
    })
    expect(res.inbox.some((c) => c.reasonKind === 'suggestCopingCard')).toBe(true)
  })

  it('proactively suggests overdue CBT recovery tabs (Anti-Casino, Cognitive Distortions, Thought Record) based on activity', () => {
    const input = makeInput({
      recoveryEnabled: true,
      riskWindows: [],
      tasks: [],
      goals: [],
    })
    const psychology = analyzePsychology({
      today: '2026-11-21',
      pacing: 'steady',
      habits: [],
      checkins: [],
      tasks: [],
      goals: [],
      thoughts: [{ date: '2026-11-15', distortions: ['nearMiss'] }],
      urges: [{ date: '2026-11-20', intensity: 6 }],
      copingCardsCount: 2,
      riskWindows: [],
      memory: [],
      practiceHistory: [],
    })
    const snap = buildChatSnapshot({ ...input, psychology })
    const res = selectDailyBridges({
      snapshot: snap,
      pairs: [],
      shieldDefaultTitle: 'Пауза',
      pairAnchorText: (t) => `после «${t}»`,
    })
    expect(res.primary?.reasonKind).toBe('therapyCasino')
    expect(res.inbox.some((c) => c.reasonKind === 'therapyDistortions')).toBe(true)
    expect(res.inbox.some((c) => c.reasonKind === 'therapyThought')).toBe(true)
    expect(res.chips).toContain('cbtTherapyPlan')

    const validProposals = validateAiProposals(
      [
        {
          title: 'Пройти практикум Анти-казино',
          ctaLabel: 'Открыть Рентген',
          action: { kind: 'navigate', to: '/recovery?open=casino' },
        },
        {
          title: 'Потренировать распознавание ловушек КПТ',
          ctaLabel: 'К тренажёру',
          action: { kind: 'navigate', to: '/recovery?open=distortions' },
        },
        {
          title: 'Поставить практику Анти-казино в план',
          ctaLabel: 'В задачи',
          action: {
            kind: 'create_task',
            title: 'Пройти Анти-казино · Рентген',
            date: '2026-11-21',
            practiceKey: 'casinoDeconstructor',
          },
        },
      ],
      snap,
      [],
    )
    expect(validProposals).toHaveLength(3)
  })
})

it('only a habit scheduled for this date covers the risk window', () => {
  const habit = { ...makeInput().habits[0], time: '20:00' }
  const gap = (days: (1 | 6)[], createdAt = habit.createdAt) => buildChatSnapshot(makeInput({
    habits: [{ ...habit, days, createdAt }], tasks: [],
  })).recoveryMeta?.hasRiskWindowGap
  expect(gap([1])).toBe(true)
  expect(gap([6])).toBe(false)
  expect(gap([6], '2027-01-01')).toBe(true)
})
