import 'fake-indexeddb/auto'
import type { ActionPerformed } from '@capacitor/local-notifications'
import { beforeEach, describe, expect, it } from 'vitest'
import { BackupError, exportBackup, importBackup, validateBackup } from '../db/backup'
import { db } from '../db/schema'
import type { Goal, Task } from '../db/types'
import { today } from '../engine/dates'
import { selectNowStep } from '../engine/nowStep'
import { describeImportError, importData, inspectBackupFile } from './backup'
import { useHabitStore } from './habits'
import { ACTION_TYPE_HABIT_COUNTER, handleNativeNotificationAction } from './nativeReminders'
import { isCurrentStageSession, useSkillStore } from './skills'

function jsonFile(value: unknown, name = 'backup.json'): File {
  return new File([JSON.stringify(value)], name, { type: 'application/json' })
}

const sampleGoal: Goal = {
  id: 'goal-1',
  title: 'Выучить испанский',
  why: 'Для поездки',
  status: 'active',
  targetDate: null,
  habitId: null,
  skillId: null,
  milestones: [],
  createdAt: '2026-12-01',
}

const sampleTask: Task = {
  id: 'task-1',
  title: 'Повторить глаголы',
  note: null,
  date: '2026-12-15',
  time: null,
  durationMin: 15,
  priority: 1,
  status: 'open',
  completedAt: null,
  goalId: 'goal-1',
  habitId: null,
  skillId: null,
  practiceKey: null,
  repeat: 'none',
  seriesId: null,
  remind: false,
  sortOrder: 0,
  createdAt: '2026-12-15',
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  useHabitStore.setState({ loaded: false, habits: [], checkins: [], streaks: {}, proposals: {} })
  useSkillStore.setState({ loaded: false, skills: [], sessions: [], cards: [], stageReady: {}, slowDown: {} })
})

describe('Этап 1 аудита: защита резервных копий', () => {
  it('отклоняет копию схемы >= 4 без таблиц задач/целей и не стирает существующий план', async () => {
    await db.goals.put(sampleGoal)
    await db.tasks.put(sampleTask)

    const broken = await exportBackup()
    delete broken.data.tasks

    expect(() => validateBackup(broken)).toThrow(BackupError)
    await expect(inspectBackupFile(jsonFile(broken))).rejects.toMatchObject({
      code: 'corrupt-table',
      detail: 'tasks',
    })
    await expect(importData(jsonFile(broken), 'replace')).rejects.toMatchObject({
      code: 'corrupt-table',
      detail: 'tasks',
    })

    try {
      validateBackup(broken)
    } catch (e) {
      expect(describeImportError(e)).toContain('«задачи»')
    }

    expect(await db.tasks.count()).toBe(1)
    expect(await db.goals.count()).toBe(1)
  })

  it('принимает старую копию схемы < 4 без задач/целей, сохраняя локальный план при замене', async () => {
    await db.goals.put(sampleGoal)
    await db.tasks.put(sampleTask)

    const legacy = await exportBackup()
    legacy.schemaVersion = 3
    delete legacy.data.tasks
    delete legacy.data.goals

    const preview = await inspectBackupFile(jsonFile(legacy))
    expect(preview.hasPlanTables).toBe(false)
    expect(preview.schemaVersion).toBe(3)

    await importBackup(legacy, 'replace')
    expect(await db.tasks.get(sampleTask.id)).toMatchObject({ title: sampleTask.title })
    expect(await db.goals.get(sampleGoal.id)).toMatchObject({ title: sampleGoal.title })
  })
})

describe('Этап 1 аудита: учёт сессий при переходе этапа навыка в тот же день', () => {
  it('не засчитывает сегодняшние сессии старого этапа в новый этап и очищает флаг замедления', async () => {
    await useSkillStore.getState().load()
    const skillId = await useSkillStore.getState().create({
      kind: 'skill',
      title: 'Фортепиано',
      goal: 'Сыграть этюд',
      startLevel: 1,
      minutesPerSession: 30,
      days: [1, 2, 3, 4, 5, 6, 7],
      stageWeeks: 1,
    })

    await useSkillStore.getState().addSession(skillId, { rating: 8, minutes: 15 })
    const sessionBeforeAdvance = useSkillStore.getState().sessions[0]
    expect(sessionBeforeAdvance.stageIndex).toBe(0)

    useSkillStore.setState((s) => ({ slowDown: { ...s.slowDown, [skillId]: true } }))
    await useSkillStore.getState().advanceStage(skillId)

    const advancedSkill = useSkillStore.getState().skills[0]
    expect(advancedSkill.currentStage).toBe(1)
    expect(advancedSkill.stageStartedAt).toBe(today())
    expect(advancedSkill.stagePriorSessionIds).toContain(sessionBeforeAdvance.id)
    expect(useSkillStore.getState().slowDown[skillId]).toBe(false)
    expect(isCurrentStageSession(advancedSkill, sessionBeforeAdvance)).toBe(false)

    // Даже историческая запись без stageIndex отсекается через stagePriorSessionIds
    const legacySameDaySession = { ...sessionBeforeAdvance, stageIndex: undefined }
    expect(isCurrentStageSession(advancedSkill, legacySameDaySession)).toBe(false)

    await useSkillStore.getState().addSession(skillId, { rating: 9, minutes: 25 })
    const sessionAfterAdvance = useSkillStore.getState().sessions.find((s) => s.id !== sessionBeforeAdvance.id)!
    expect(sessionAfterAdvance.stageIndex).toBe(1)
    expect(isCurrentStageSession(advancedSkill, sessionAfterAdvance)).toBe(true)
  })
})

describe('Этап 1 аудита: привычки-счётчики в хранилищах и уведомлениях', () => {
  it('сохраняет ненулевой счётчик при отметке mini и прибавляет +1 из действия уведомления iOS', async () => {
    expect(ACTION_TYPE_HABIT_COUNTER).toBe('STRIDE_HABIT_COUNTER')

    const step = selectNowStep({
      hour: 11,
      habits: [
        {
          id: 'water',
          title: 'Вода',
          time: '10:00',
          done: false,
          counter: { count: 1, target: 3, unit: 'стакан' },
        },
      ],
      tasks: [],
      practice: [],
      reflectionDone: false,
    })
    expect(step).toMatchObject({
      kind: 'habit',
      id: 'water',
      counter: { count: 1, target: 3, unit: 'стакан' },
    })

    await useHabitStore.getState().load()
    const habitId = await useHabitStore.getState().addCustom({
      title: 'Вода',
      mini: '1 стакан',
      full: '3 стакана',
      days: [1, 2, 3, 4, 5, 6, 7],
      icon: 'droplets',
      color: 'blue',
      targetCount: 3,
      unit: 'стакан',
    })

    const event: ActionPerformed = {
      actionId: 'done',
      notification: { id: 101, title: 'Вода', body: '', extra: { kind: 'habit', id: habitId } },
    }
    await handleNativeNotificationAction(event, () => undefined)

    const afterBump = useHabitStore.getState().checkins.find((c) => c.habitId === habitId && c.date === today())
    expect(afterBump).toMatchObject({ status: 'progress', count: 1 })

    await useHabitStore.getState().clearToday(habitId)
    await useHabitStore.getState().mark(habitId, 'mini')
    const afterMini = useHabitStore.getState().checkins.find((c) => c.habitId === habitId && c.date === today())
    expect(afterMini).toMatchObject({ status: 'mini', count: 1 })
  })
})
