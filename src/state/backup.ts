import { BackupError, exportBackup, importBackup } from '../db/backup'
import { today } from '../engine/dates'
import { ru } from '../content/ru'
import { useHabitStore } from './habits'
import { useSkillStore } from './skills'
import { useProfileStore } from './profile'

/** Скачать копию всех данных одним JSON-файлом. */
export async function exportData(): Promise<void> {
  const backup = await exportBackup()
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `stride-${today()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Загрузить копию (заменить всё или добавить к текущим) и перечитать хранилища. */
export async function importData(file: File, mode: 'replace' | 'merge'): Promise<void> {
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new BackupError('not-json')
  }
  await importBackup(parsed, mode)
  await Promise.all([
    useHabitStore.getState().load(),
    useSkillStore.getState().load(),
    useProfileStore.getState().load(),
  ])
}

/** Текст ошибки импорта для тоста. */
export function describeImportError(error: unknown): string {
  const texts = ru.profile.importErrors
  if (!(error instanceof BackupError)) return ru.profile.importError(texts.unknown)
  const text = error.code === 'newer-version' ? texts['newer-version'](error.detail) : error.code === 'corrupt-table' ? texts['corrupt-table'](error.detail) : texts[error.code]
  return ru.profile.importError(text)
}
