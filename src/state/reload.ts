/** Перечитать все синхронизируемые экранные хранилища после pull или очистки данных. */
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useCoachMemoryStore } from './coachMemory'
import { useDraftStore } from './drafts'
import { useRecoveryStore } from './recovery'
import { useTherapyStore } from './therapy'

export async function reloadSyncedStores(): Promise<void> {
  await Promise.all([
    useHabitStore.getState().load(),
    useSkillStore.getState().load(),
    useProfileStore.getState().load(),
    useTaskStore.getState().load(),
    useGoalStore.getState().load(),
    useCoachMemoryStore.getState().load(),
  ])
}

/**
 * То же вместе с личными записями «Опоры» и беседами. Пустые таблицы здесь не заполняем:
 * иначе после стирания или входа в другой аккаунт в них вернулись бы прежние данные.
 */
export async function reloadAllStores(): Promise<void> {
  useDraftStore.getState().reload()
  await reloadSyncedStores()
  await Promise.all([useRecoveryStore.getState().load(false), useTherapyStore.getState().load(false)])
}
