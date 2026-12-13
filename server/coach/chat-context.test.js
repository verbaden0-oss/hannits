import { describe, expect, it } from 'vitest'
import {
  compactChatSnapshot,
  MAX_CHAT_USER_BYTES,
  readBoundedJsonBody,
} from './chat-context.js'
import { parseClinicalContext } from './chat-snapshot-schema.js'

function snapshotFixture() {
  return {
    v: 2,
    now: { date: '2026-11-21', weekday: 6, hour: 19, pacing: 'steady', tone: 'direct' },
    habits: [
      {
        id: 'habit-morning',
        title: 'Утренняя зарядка',
        mini: 'Пять минут',
        days: [1, 2, 3, 4, 5],
        weeklyTarget: 5,
        time: '08:00',
        anchor: 'После завтрака',
        fallback: null,
        openToday: false,
        level: 0,
        maxLevel: 2,
        log7d: 'ddm.ddd',
        actualHour: 8,
        miniRate14d: 10,
      },
    ],
    tasks: [{
      id: 'task-report',
      title: 'Отправить итоговый отчет',
      date: '2026-11-21',
      time: '11:00',
      durationMin: 30,
      priority: 1,
      postponedCount: 2,
      goalId: 'goal-work',
    }],
    completedTasks7d: { count: 2, recentTitles: ['Подготовить черновик'] },
    goals: [
      {
        id: 'goal-work',
        title: 'Завершить отчет',
        why: 'Снизить напряжение перед дедлайном',
        targetDate: '2026-11-25',
        hasHabit: false,
        hasSkill: false,
        openTasksCount: 1,
        nextMilestone: 'Проверить выводы',
      },
      {
        id: 'goal-language',
        title: 'Выучить испанский',
        why: null,
        targetDate: null,
        hasHabit: false,
        hasSkill: true,
        openTasksCount: 0,
        nextMilestone: null,
      },
    ],
    skills: [{
      id: 'skill-spanish',
      kind: 'skill',
      title: 'Испанский язык',
      goal: 'Разговорная практика',
      baseMinutes: 15,
      days: [1, 3, 5],
      stageWeeks: 3,
      minutes: 20,
      sessions7d: 2,
      lastFocus: 'Произношение',
      lastRating: 7,
    }],
    mood7d: [{ date: '2026-11-20', mood: 3 }],
    recoveryMeta: { enabled: false, riskWindowHourToday: null, hasRiskWindowGap: false },
    coachHistory: { acceptedKinds: ['split_task'], dismissedKinds: [] },
    memory: [
      { id: 'memory-evenings', category: 'schedule', text: 'Вечером после работы меньше сил', evidenceCount: 3 },
      { id: 'memory-coffee', category: 'like', text: 'Любит кофе по утрам' },
    ],
    psychology: {
      topDistortions: ['allOrNothing'],
      contradictions: ['high_urge_no_coping'],
      recommendedTactic: 'implementation_intention',
      copingCardsCount: 1,
      recentThoughtsCount: 2,
    },
  }
}

const tooDeepSnapshot = snapshotFixture()
tooDeepSnapshot.extra = {
  a: {
    b: {
      c: {
        d: {
          e: {
            f: {
              g: {
                h: { i: true },
              },
            },
          },
        },
      },
    },
  },
}
const invalidSnapshots = [
  ['wrong version', { ...snapshotFixture(), v: 1 }],
  ['missing required item fields', { ...snapshotFixture(), tasks: [{ id: 'task' }] }],
  ['too many items', { ...snapshotFixture(), tasks: Array(41).fill(snapshotFixture().tasks[0]) }],
  ['invalid identifiers', { ...snapshotFixture(), tasks: [{ ...snapshotFixture().tasks[0], id: 'bad id' }] }],
  ['too-deep unknown structure', tooDeepSnapshot],
]

describe('bounded, relevant Mentor chat context', () => {
  it('keeps named records and linked goals while removing unrelated entities', () => {
    const input = snapshotFixture()
    const result = compactChatSnapshot(input, 'Перенеси отчет на завтра')

    expect(result.ok).toBe(true)
    expect(result.snapshot.tasks.map(({ id }) => id)).toEqual(['task-report'])
    expect(result.snapshot.goals.map(({ id }) => id)).toEqual(['goal-work'])
    expect(result.snapshot.habits).toEqual([])
    expect(result.snapshot.skills).toEqual([])
    expect(result.snapshot.memory).toEqual([])
    expect(result.snapshot.mood7d).toEqual([])
    expect(result.snapshot.completedTasks7d.recentTitles).toEqual([])
  })

  it('keeps the compact fields needed for mood and progress requests', () => {
    const result = compactChatSnapshot(snapshotFixture(), 'Как менялось настроение и прогресс?')

    expect(result.ok).toBe(true)
    expect(result.snapshot.mood7d).toHaveLength(1)
    expect(result.snapshot.completedTasks7d.recentTitles).toEqual(['Подготовить черновик'])
    expect(result.snapshot.psychology.recommendedTactic).toBe('implementation_intention')
  })

  it('drops unknown snapshot fields before they can reach the model', () => {
    const input = snapshotFixture()
    input.privateDiary = { entry: 'Личная заметка, не относящаяся к запросу' }
    const result = compactChatSnapshot(input, 'Перенеси отчет на завтра')

    expect(result.ok).toBe(true)
    expect(result.snapshot).not.toHaveProperty('privateDiary')
  })

  it('selects from maximum client snapshots and stays within the model input budget', () => {
    const input = snapshotFixture()
    input.habits = Array.from({ length: 30 }, (_, index) => ({
      ...input.habits[0],
      id: `habit-${index}`,
      title: `Привычка ${index} — ${'спокойный шаг '.repeat(2)}`,
      openToday: index < 5,
    }))
    input.tasks = Array.from({ length: 40 }, (_, index) => ({
      ...input.tasks[0],
      id: `task-${index}`,
      title: `Задача ${index} — ${'короткое действие '.repeat(2)}`,
      date: index < 5 ? '2026-11-21' : '2026-11-27',
      goalId: index < 2 ? 'goal-work' : null,
    }))
    input.goals = Array.from({ length: 20 }, (_, index) => ({
      ...input.goals[0],
      id: `goal-${index}`,
      title: `Цель ${index} — ${'устойчивый прогресс '.repeat(2)}`,
    }))
    input.skills = Array.from({ length: 20 }, (_, index) => ({
      ...input.skills[0],
      id: `skill-${index}`,
      title: `Навык ${index} — ${'регулярная практика '.repeat(2)}`,
    }))
    input.memory = Array.from({ length: 25 }, (_, index) => ({
      id: `memory-${index}`,
      category: 'preference',
      text: `Предпочтение ${index} — ${'небольшой шаг '.repeat(8)}`,
    }))

    const compact = compactChatSnapshot(input, 'Составь план дня по задачам и привычкам')
    expect(compact.ok).toBe(true)
    expect(compact.snapshot.tasks.length).toBeLessThanOrEqual(8)
    expect(compact.snapshot.habits.length).toBeLessThanOrEqual(6)
    expect(compact.snapshot.goals.length).toBeLessThanOrEqual(6)
    expect(compact.snapshot.skills.length).toBeLessThanOrEqual(5)
    expect(compact.snapshot.memory.length).toBeLessThanOrEqual(4)
    expect(compact.bytes).toBeLessThan(MAX_CHAT_USER_BYTES)
    expect(compact.bytes).toBeLessThan(new TextEncoder().encode(JSON.stringify(input)).byteLength)
  })

  it.each(invalidSnapshots)('rejects malformed snapshot: %s', (_name, value) => {
    expect(compactChatSnapshot(value, 'помоги')).toEqual({ ok: false, error: 'invalid-snapshot' })
  })

  it('rejects oversized request bodies before JSON parsing', async () => {
    const request = new Request('https://stride.test/chat', {
      method: 'POST',
      body: JSON.stringify({ message: 'помоги', extra: 'x'.repeat(65 * 1024) }),
    })
    await expect(readBoundedJsonBody(request)).resolves.toEqual({ ok: false, error: 'body-too-large' })
  })

  it('retains memory (including reasoning) and mood7d on urge or emotional CBT queries', () => {
    const input = snapshotFixture()
    input.memory = [
      {
        id: 'mem-1',
        category: 'pattern',
        text: 'После конфликта появляется импульс отыграться',
        reasoning: 'Триггер злости ищет быстрое отключение эмоций',
      },
    ]
    input.mood7d = [{ date: '2026-11-21', mood: 2, energy: 2, stress: 5 }]

    const result = compactChatSnapshot(input, 'Сильная тяга к игре прямо сейчас, чувствую тревогу')
    expect(result.ok).toBe(true)
    expect(result.snapshot.memory.length).toBe(1)
    expect(result.snapshot.memory[0].reasoning).toContain('Триггер злости')
    expect(result.snapshot.mood7d.length).toBe(1)
    expect(result.snapshot.mood7d[0].stress).toBe(5)
  })

  it('keeps only therapy state from ClinicalContextV1 and drops private recovery details', () => {
    const valid = parseClinicalContext({
      v: 1,
      mode: 'urge_surfing',
      cbtStage: 'experiment_barriers',
      jitaiModule: 'curbing_cravings',
      pathway: 'impulsive',
      responseBudget: { maxSentencesHint: 6, preferInteractiveWidget: true },
      resilience: { cleanDays: 12, totalDays: 14, ratioPct: 86, hasLapseHistory: true },
      latestGsas: { date: '2026-11-21', score: 21, delta: -4 },
      topCdTargets: [
        { distortionId: 'gamblers_fallacy', grcsDomain: 'predictive_control', priorityScore: 1.4, frequency: 3 },
      ],
      recoveryPillars: {
        barriers: ['Блокировщик DNS'],
        copingCards: [{ id: 'c1', title: 'Вечер', trigger: 'Скука', reframe: 'Спин независим', action: 'Прогулка' }],
        urgeCount7d: 2,
        lastUrgeMax: 7,
      },
      formulation: {
        stageOfChange: 'action',
        coreBeliefs: ['Если начну — не остановлюсь'],
        rules: ['Если тревога -> хочется отключиться'],
        activeModes: ['impulsive'],
        openExperimentTitles: ['100 спинов RNG'],
      },
    })

    expect(valid).not.toBeNull()
    expect(valid.mode).toBe('urge_surfing')
    expect(valid.responseBudget).toEqual({ maxSentencesHint: 6, preferInteractiveWidget: true })
    expect(valid.resilience).toEqual({ cleanDays: 12, totalDays: 14, ratioPct: 86, hasLapseHistory: true })
    // Карточки, убеждения и оценки в запрос к модели не попадают: личные записи сервер берёт сам, по согласию.
    expect(Object.keys(valid).sort()).toEqual(['cbtStage', 'jitaiModule', 'mode', 'pathway', 'resilience', 'responseBudget', 'v'])

    expect(parseClinicalContext({ v: 2, mode: 'urge_surfing' })).toBeNull()
    expect(parseClinicalContext({ v: 1, mode: 'unknown_mode' })).toBeNull()
  })
})
