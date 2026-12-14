import { Capacitor } from '@capacitor/core'
import { BackupError, exportBackup, importBackup, validateBackup } from '../db/backup'
import { today } from '../engine/dates'
import { ru } from '../content/ru'
import { useCoachMemoryStore } from './coachMemory'
import { reloadSyncedStores } from './reload'
import { useRecoveryStore } from './recovery'
import { useTherapyStore } from './therapy'
import { addMissingUrges, importUrges, urgeLog } from './urges'

/**
 * Сохранить копию всех данных одним JSON-файлом. false — человек закрыл окно «Поделиться».
 * Приложение для iPhone не умеет скачивать файлы по ссылке, поэтому там открывается системное меню.
 */
export async function exportData(): Promise<boolean> {
  const backup = await createBackup()
  const name = `stride-${today()}.json`
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  if (Capacitor.isNativePlatform()) return shareFile(new File([blob], name, { type: blob.type }))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

async function shareFile(file: File): Promise<boolean> {
  if (!navigator.canShare?.({ files: [file] })) throw new Error('share-unavailable')
  try {
    await navigator.share({ files: [file] })
    return true
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') return false
    throw error
  }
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
  if (mode === 'replace' && backup.data.coachMemory) useCoachMemoryStore.getState().resetAll()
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
