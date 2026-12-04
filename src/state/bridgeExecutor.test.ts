import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/schema'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useRecoveryStore } from './recovery'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useTherapyStore } from './therapy'
import { useCoachMemoryStore } from './coachMemory'
import { executeBridgeAction } from './bridgeExecutor'

const memStorage = new Map<string, string>()
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memStorage.get(k) ?? null,
      setItem: (k: string, v: string) => { memStorage.set(k, String(v)) },
      removeItem: (k: string) => { memStorage.delete(k) },
      clear: () => { memStorage.clear() },
    },
    configurable: true,
  })
}

describe('bridgeExecutor & coachMemory (#114)', () => {
  beforeEach(async () => {
    localStorage.clear()
    useCoachMemoryStore.getState().resetAll()
    await Promise.all([
      db.tasks.clear(),
      db.habits.clear(),
      db.checkins.clear(),
      db.goals.clear(),
      db.skills.clear(),
      db.cards.clear(),
      db.recoveryPlan.clear(),
      db.thoughtRecords.clear(),
      db.lapseReviews.clear(),
      db.urgesLog.clear(),
      db.caseFormulation.clear(),
      db.therapySessions.clear(),
    ])
    await Promise.all([
      useTaskStore.getState().load(),
      useHabitStore.getState().load(),
      useGoalStore.getState().load(),
      useSkillStore.getState().load(),
      useRecoveryStore.getState().load(),
      useTherapyStore.getState().load(),
    ])
  })

  it('executes split_task and fully restores original task on undo', async () => {
    const taskId = await useTaskStore.getState().add({
      title: 'Сдать квартальный отчёт',
      date: '2026-11-21',
      priority: 1,
    })

    const res = await executeBridgeAction(
      {
        kind: 'split_task',
        taskId,
        steps: [
          { title: 'Собрать чеки за месяц', date: '2026-11-21', durationMin: 10 },
          { title: 'Отправить черновик', date: '2026-11-22', durationMin: 10 },
        ],
      },
      { bridgeId: 'stuck_task:test' },
    )

    expect(res.ok).toBe(true)
    expect(res.target?.kind).toBe('task')
    expect(res.target?.route).toContain('/plan?')
    expect(useTaskStore.getState().tasks).toHaveLength(2)
    expect(useTaskStore.getState().tasks.find((t) => t.id === taskId)).toBeUndefined()

    await res.undo?.()
    expect(useTaskStore.getState().tasks).toHaveLength(1)
    expect(useTaskStore.getState().tasks[0].id).toBe(taskId)
    expect(useTaskStore.getState().tasks[0].title).toBe('Сдать квартальный отчёт')
  })

  it('reschedules tasks guilt-free without bumping postponedCount and restores on undo', async () => {
    const taskId = await useTaskStore.getState().add({
      title: 'Уборка',
      date: '2026-11-21',
      priority: 3,
    })
    const res = await executeBridgeAction({
      kind: 'reschedule_tasks',
      taskIds: [taskId],
      targetDate: '2026-11-22',
      guiltFree: true,
    })
    expect(res.ok).toBe(true)
    const moved = useTaskStore.getState().tasks.find((t) => t.id === taskId)
    expect(moved?.date).toBe('2026-11-22')
    expect(moved?.postponedCount ?? 0).toBe(0)

    await res.undo?.()
    const restored = useTaskStore.getState().tasks.find((t) => t.id === taskId)
    expect(restored?.date).toBe('2026-11-21')
  })

  it('edits existing tasks guilt-free and restores the complete task snapshot', async () => {
    const goalId = await useGoalStore.getState().add({ title: 'Закончить отчёт' })
    const taskId = await useTaskStore.getState().add({
      title: 'Черновик отчёта',
      date: '2026-11-21',
      time: '10:00',
      durationMin: 20,
      priority: 3,
      goalId,
    })
    const original = { ...useTaskStore.getState().tasks.find((task) => task.id === taskId)! }
    const result = await executeBridgeAction({
      kind: 'update_task',
      taskId,
      patch: { title: 'Отправить отчёт', date: '2026-11-22', time: '11:30', durationMin: 35, priority: 1 },
    })
    expect(result.ok).toBe(true)
    const updated = useTaskStore.getState().tasks.find((task) => task.id === taskId)
    expect(updated).toMatchObject({
      title: 'Отправить отчёт',
      date: '2026-11-22',
      time: '11:30',
      durationMin: 35,
      priority: 1,
    })
    expect(updated?.postponedCount ?? 0).toBe(0)
    await result.undo?.()
    expect(useTaskStore.getState().tasks.find((task) => task.id === taskId)).toMatchObject({
      title: original.title,
      date: original.date,
      time: original.time,
      durationMin: original.durationMin,
      priority: original.priority,
      goalId: original.goalId,
      status: original.status,
    })
  })

  it('creates habit linked to a goal and cleanly unlinks + deletes habit on undo', async () => {
    const goalId = await useGoalStore.getState().add({ title: 'Английский B2' })
    const res = await executeBridgeAction({
      kind: 'create_habit',
      title: 'Чтение 1 абзаца',
      mini: '2 предложения вслух',
      full: '1 страница вслух',
      anchor: 'После утреннего кофе',
      goalId,
    })
    expect(res.ok).toBe(true)
    expect(useHabitStore.getState().habits).toHaveLength(1)
    const createdHabitId = useHabitStore.getState().habits[0].id
    expect(res.target).toEqual({ kind: 'habit', id: createdHabitId, route: `/path?habit=${createdHabitId}` })
    expect(useGoalStore.getState().goals[0].habitId).toBe(createdHabitId)

    await res.undo?.()
    expect(useHabitStore.getState().habits).toHaveLength(0)
    expect(useGoalStore.getState().goals[0].habitId).toBeNull()
  })

  it('edits active habits, goals, and skills and restores each on undo', async () => {
    const goalId = await useGoalStore.getState().add({
      title: 'Изучить музыку',
      why: 'Для себя',
      targetDate: '2027-02-01',
    })
    const habitId = await useHabitStore.getState().addCustom({
      title: 'Практика гамм',
      mini: 'Сыграть одну гамму',
      full: 'Поиграть 10 минут',
      days: [1, 3, 5],
      time: '18:00',
      icon: 'sparkles',
      color: 'blue',
      anchor: 'После работы',
      fallback: 'Сыграть одну ноту',
    })
    const habitBefore = useHabitStore.getState().habits.find((habit) => habit.id === habitId)!
    const habitEdit = await executeBridgeAction({
      kind: 'update_habit',
      habitId,
      patch: { title: 'Короткая практика', time: '19:00', days: [2, 4], fallback: 'Открыть ноты' },
    })
    expect(habitEdit.ok).toBe(true)
    expect(useHabitStore.getState().habits.find((habit) => habit.id === habitId)).toMatchObject({
      title: 'Короткая практика',
      time: '19:00',
      days: [2, 4],
    })
    await habitEdit.undo?.()
    expect(useHabitStore.getState().habits.find((habit) => habit.id === habitId)).toMatchObject({
      title: habitBefore.title,
      time: habitBefore.time,
      days: habitBefore.days,
      fallback: habitBefore.fallback,
    })

    const goalBefore = { ...useGoalStore.getState().goals.find((goal) => goal.id === goalId)! }
    const goalEdit = await executeBridgeAction({
      kind: 'update_goal',
      goalId,
      patch: { title: 'Выучить любимые песни', why: 'Играть для близких', targetDate: '2027-03-01' },
    })
    expect(goalEdit.ok).toBe(true)
    expect(useGoalStore.getState().goals.find((goal) => goal.id === goalId)).toMatchObject({
      title: 'Выучить любимые песни',
      targetDate: '2027-03-01',
    })
    await goalEdit.undo?.()
    expect(useGoalStore.getState().goals.find((goal) => goal.id === goalId)).toMatchObject({
      title: goalBefore.title,
      why: goalBefore.why,
      targetDate: goalBefore.targetDate,
      status: goalBefore.status,
    })

    const skillId = await useSkillStore.getState().create({
      kind: 'skill',
      title: 'Гитара',
      goal: 'Играть песни',
      startLevel: 1,
      minutesPerSession: 15,
      days: [1, 3, 5],
      stageWeeks: 2,
    })
    const skillBefore = structuredClone(useSkillStore.getState().skills.find((skill) => skill.id === skillId)!)
    const skillEdit = await executeBridgeAction({
      kind: 'update_skill',
      skillId,
      patch: { title: 'Гитара: аккорды', goal: 'Играть две песни', days: [2, 4], minutesPerSession: 20, stageWeeks: 3 },
    })
    expect(skillEdit.ok).toBe(true)
    expect(useSkillStore.getState().skills.find((skill) => skill.id === skillId)).toMatchObject({
      title: 'Гитара: аккорды',
      goal: 'Играть две песни',
      days: [2, 4],
      minutesPerSession: 20,
      stageWeeks: 3,
    })
    await skillEdit.undo?.()
    expect(useSkillStore.getState().skills.find((skill) => skill.id === skillId)).toMatchObject({
      title: skillBefore.title,
      goal: skillBefore.goal,
      days: skillBefore.days,
      minutesPerSession: skillBefore.minutesPerSession,
      stageWeeks: skillBefore.stageWeeks,
      currentStage: skillBefore.currentStage,
      stageStartedAt: skillBefore.stageStartedAt,
      stages: skillBefore.stages,
    })
  })

  it('adds skill flashcards and local recovery barriers with full undo', async () => {
    const skillId = await useSkillStore.getState().create({
      kind: 'skill',
      title: 'Гитара',
      goal: 'Играть песни',
      startLevel: 1,
      minutesPerSession: 15,
      days: [1, 3, 5],
    })

    const cardsRes = await executeBridgeAction({
      kind: 'add_skill_cards',
      skillId,
      cards: [
        { front: 'Аккорд Am', back: 'x02210' },
        { front: 'Аккорд Em', back: '022000' },
      ],
    })
    expect(cardsRes.ok).toBe(true)
    expect(useSkillStore.getState().cards).toHaveLength(2)
    await cardsRes.undo?.()
    expect(useSkillStore.getState().cards).toHaveLength(0)

    const barrierRes = await executeBridgeAction({
      kind: 'add_recovery_item',
      field: 'barriers',
      text: 'Убрать банковскую карту из автозаполнения',
    })
    expect(barrierRes.ok).toBe(true)
    expect(useRecoveryStore.getState().plan.barriers).toContain('Убрать банковскую карту из автозаполнения')
    await barrierRes.undo?.()
    expect(useRecoveryStore.getState().plan.barriers).not.toContain('Убрать банковскую карту из автозаполнения')
  })

  it('manages device-only coachMemory notes, muted auto-facts, and 7-day bridge dismiss cooldown', () => {
    const mem = useCoachMemoryStore.getState()
    const id1 = mem.addNote('schedule', 'По средам созвоны до 21:00', 'chat')
    expect(id1).toBeTruthy()
    // Duplicate increments evidenceCount without creating a second record
    expect(mem.addNote('schedule', 'по средам созвоны до 21:00', 'chat')).toBe(id1)
    expect(useCoachMemoryStore.getState().notes).toHaveLength(1)
    expect(useCoachMemoryStore.getState().notes[0].evidenceCount).toBe(2)

    mem.syncAutoFacts([
      { id: 'auto:best_wd:2', category: 'strength', kind: 'bestWeekday', weekday: 2, ratePct: 90 },
    ])
    expect(useCoachMemoryStore.getState().notes).toHaveLength(2)

    // Removing an auto fact mutes it so future syncs don't bring it back
    useCoachMemoryStore.getState().removeNote('auto:best_wd:2')
    useCoachMemoryStore.getState().syncAutoFacts([
      { id: 'auto:best_wd:2', category: 'strength', kind: 'bestWeekday', weekday: 2, ratePct: 90 },
    ])
    expect(useCoachMemoryStore.getState().notes.some((n) => n.id === 'auto:best_wd:2')).toBe(false)

    // Dismiss cooldown
    useCoachMemoryStore.getState().dismissBridge('pair:1:2', 'update_habit', 1000)
    expect(useCoachMemoryStore.getState().activeDismissedIds(2000).has('pair:1:2')).toBe(true)
    expect(useCoachMemoryStore.getState().activeDismissedIds(1000 + 8 * 86_400_000).has('pair:1:2')).toBe(false)
  })

  it('executes and undoes create_goal_plan and create_coping_card actions', async () => {
    await Promise.all([useGoalStore.getState().load(), useTaskStore.getState().load(), useRecoveryStore.getState().load()])

    const goalRes = await executeBridgeAction({
      kind: 'create_goal_plan',
      title: 'Выучить TypeScript',
      why: 'Для сильных проектов',
      milestones: ['Типы', 'Дженерики'],
      tasks: [
        { title: 'Прочитать раздел про union types', date: '2026-11-22', time: '10:00', priority: 1 },
        { title: 'Решить 3 задачи', date: '2026-11-23' },
      ],
    })
    expect(goalRes.ok).toBe(true)
    expect(goalRes.target?.kind).toBe('goal')
    expect(goalRes.target?.route).toMatch(/^\/path\?goal=/)
    expect(useGoalStore.getState().goals).toHaveLength(1)
    expect(useGoalStore.getState().goals[0].milestones).toHaveLength(2)
    expect(useTaskStore.getState().tasks).toHaveLength(2)
    expect(useTaskStore.getState().tasks[0].goalId).toBe(useGoalStore.getState().goals[0].id)

    await goalRes.undo?.()
    expect(useTaskStore.getState().tasks).toHaveLength(0)
    expect(useGoalStore.getState().goals).toHaveLength(0)

    const copingRes = await executeBridgeAction({
      kind: 'create_coping_card',
      title: 'Пауза перед импульсом',
      trigger: 'Стресс вечером',
      thought: 'Импульс пройдёт через несколько минут',
      action: 'Выпить стакан воды',
      color: 'teal',
      icon: 'wind',
    })
    expect(copingRes.ok).toBe(true)
    expect(copingRes.target?.kind).toBe('coping')
    expect(copingRes.target?.route).toMatch(/^\/recovery\?open=coping&card=/)
    expect(useRecoveryStore.getState().plan.copingCards).toHaveLength(1)
    expect(useRecoveryStore.getState().plan.copingCards?.[0].source).toBe('coach')

    await copingRes.undo?.()
    expect(useRecoveryStore.getState().plan.copingCards).toHaveLength(0)
  })

  it('applies add, replace, and contradict memoryUpdates in coachMemory store', () => {
    const mem = useCoachMemoryStore.getState()
    const id1 = mem.addNote('like', 'Любит короткие сессии по 10 минут', 'user')!
    const dupId = mem.addNote('like', 'Любит короткие сессии по 10 минут', 'user')
    expect(dupId).toBe(id1)
    expect(useCoachMemoryStore.getState().notes.find((n) => n.id === id1)?.evidenceCount).toBe(2)

    const applied = useCoachMemoryStore.getState().applyMemoryUpdates([
      {
        op: 'replace',
        targetId: id1,
        category: 'like',
        text: 'Любит утренние сессии по 15 минут',
        reasoning: 'Уточнено по переписке',
      },
      {
        op: 'contradict',
        targetId: id1,
        category: 'contradiction',
        text: 'Вечерние планы срываются из-за усталости',
        reasoning: 'Замечено расхождение в логах',
      },
    ])
    expect(applied).toHaveLength(2)
    const notes = useCoachMemoryStore.getState().notes
    const replaced = notes.find((n) => n.id === id1)
    expect(replaced?.text).toBe('Любит утренние сессии по 15 минут')
    expect(replaced?.evidenceCount).toBe(3)
    const contra = notes.find((n) => n.category === 'contradiction')
    expect(contra?.contradictsId).toBe(id1)
  })

  it('executes and undoes CBT therapist actions (thought record + CD memory, urge, lapse, belief, experiment)', async () => {
    const thoughtRes = await executeBridgeAction({
      kind: 'save_thought_record',
      situation: 'Потерял деньги вечером',
      automaticThought: 'Надо срочно отыграться',
      emotions: 'Тревога, злость',
      distortions: ['chasingLosses'],
      balancedThought: 'Проигрыш уже в прошлом, новая ставка только увеличит минус',
      convictionBefore: 85,
      convictionAfter: 30,
    })
    expect(thoughtRes.ok).toBe(true)
    expect(useRecoveryStore.getState().thoughts).toHaveLength(1)
    expect(useTherapyStore.getState().formulation.cdMemory?.some((e) => e.distortionId === 'chasingLosses')).toBe(true)
    await thoughtRes.undo?.()
    expect(useRecoveryStore.getState().thoughts).toHaveLength(0)

    const urgeRes = await executeBridgeAction({
      kind: 'log_urge',
      urge: 'Открыть слоты после работы',
      intensity: 8,
      intensityAfter: 3,
      outcome: 'surf_success',
    })
    expect(urgeRes.ok).toBe(true)
    expect(useRecoveryStore.getState().urges.length).toBeGreaterThanOrEqual(1)
    await urgeRes.undo?.()
    expect(useRecoveryStore.getState().urges).toHaveLength(0)

    const beliefRes = await executeBridgeAction({
      kind: 'upsert_belief',
      beliefKind: 'core',
      statement: 'Без выигрыша я неудачник',
      reframe: 'Моя ценность не измеряется случайным исходом',
      convictionPct: 65,
    })
    expect(beliefRes.ok).toBe(true)
    expect(useTherapyStore.getState().formulation.coreBeliefs).toHaveLength(1)
    await beliefRes.undo?.()
    expect(useTherapyStore.getState().formulation.coreBeliefs).toHaveLength(0)

    const expRes = await executeBridgeAction({
      kind: 'create_experiment',
      hypothesis: 'Вечером без ставок тревога не пройдёт',
      action: 'Выйти на прогулку 15 минут без телефона',
      predictedOutcome: 'Буду мучиться весь вечер',
      predictedAnxiety: 8,
      taskDate: '2026-11-29',
    })
    expect(expRes.ok).toBe(true)
    expect(useTaskStore.getState().tasks).toHaveLength(1)
    await expRes.undo?.()
    expect(useTaskStore.getState().tasks).toHaveLength(0)
  })
})
