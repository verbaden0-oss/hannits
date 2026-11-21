import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db/schema'
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useRecoveryStore } from './recovery'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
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
    ])
    await Promise.all([
      useTaskStore.getState().load(),
      useHabitStore.getState().load(),
      useGoalStore.getState().load(),
      useSkillStore.getState().load(),
      useRecoveryStore.getState().load(),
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
})
