/** Перечитать все синхронизируемые экранные хранилища после pull или очистки данных. */
import { useGoalStore } from './goals'
import { useHabitStore } from './habits'
import { useProfileStore } from './profile'
import { useSkillStore } from './skills'
import { useTaskStore } from './tasks'
import { useCoachMemoryStore } from './coachMemory'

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
