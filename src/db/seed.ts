/** Загрузка каталога при первом запуске и инициализация хранилища. */

import { db } from './schema'

/** Загрузка каталога при первом запуске. Возвращает количество записей. */
export async function seedCatalog(): Promise<number> {
  const count = await db.catalog.count()
  if (count > 0) return count
  // Каталог — отдельный чанк: нужен только здесь, при первом запуске, и в поиске.
  const { catalogItems } = await import('./catalogData')
  // bulkPut, а не bulkAdd: два параллельных первых запуска не должны падать на дублях ключей.
  await db.catalog.bulkPut([...catalogItems])
  return catalogItems.length
}

/** Первый запуск: каталог в базу и navigator.storage.persist(). */
export async function initStride(): Promise<void> {
  await seedCatalog()
  if (navigator.storage?.persist) {
    try {
      await navigator.storage.persist()
    } catch {
      /* браузер может отклонить persist — данные всё равно работают */
    }
  }
}
