import { BackupError, exportBackup, importBackup, validateBackup } from '../db/backup'
import { today } from '../engine/dates'
import { ru } from '../content/ru'
import { reloadSyncedStores } from './reload'
import { useRecoveryStore } from './recovery'
import { useTherapyStore } from './therapy'
import { addMissingUrges, importUrges, urgeLog } from './urges'

/** Скачать копию всех данных одним JSON-файлом. */
export async function exportData(): Promise<void> {
  const backup = await createBackup()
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

/** Полная копия: общие таблицы плюс личные записи, хранящиеся только на устройстве. */
export async function createBackup() {
  return exportBackup(urgeLog())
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
  const backup = validateBackup(parsed)
  const oldUrges = urgeLog()
  if (backup.privateData && !importUrges(backup.privateData.urges, mode)) {
    throw new BackupError('local-storage')
  }
  try {
    await importBackup(backup, mode)
  } catch (error) {
    if (backup.privateData && !importUrges(oldUrges, 'replace')) {
      throw new BackupError('local-storage')
    }
    throw error
  }
  await reloadSyncedStores()
  if (backup.privateData) {
    // В старых копиях журнал тяги лежит только списком из localStorage: переносим его в базу.
    if (!backup.privateData.urgesLog?.length) await addMissingUrges(urgeLog())
    await Promise.all([useRecoveryStore.getState().load(), useTherapyStore.getState().load()])
  }
}

/** Текст ошибки импорта для тоста. */
export function describeImportError(error: unknown): string {
  const texts = ru.profile.importErrors
  if (!(error instanceof BackupError)) return ru.profile.importError(texts.unknown)
  const text = error.code === 'newer-version' ? texts['newer-version'](error.detail) : error.code === 'corrupt-table' ? texts['corrupt-table'](error.detail) : texts[error.code]
  return ru.profile.importError(text)
}
