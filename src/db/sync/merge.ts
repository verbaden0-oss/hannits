/** Решение конфликтов синхронизации — чистые функции. */

export interface MergeInput {
  /** Метка локальной версии (мс) или null, если записи нет. */
  localUpdatedAt: number | null
  /** У записи есть неотправленное локальное изменение (в очереди). */
  localDirty: boolean
  /** Метка версии с сервера. */
  remoteUpdatedAt: number
  /** Первая синхронизация этого устройства с аккаунтом. */
  initial: boolean
}

/**
 * Применять ли версию с сервера.
 * - Нет локальных неотправленных правок — сервер прав всегда (это и есть «подтянуть»).
 * - Первая синхронизация на устройстве — побеждает сервер: аккаунт важнее того, что успели набрать до входа.
 * - Иначе — побеждает более позднее изменение; при равенстве — сервер (все устройства придут к одному).
 */
export function shouldApplyRemote(input: MergeInput): boolean {
  if (!input.localDirty || input.localUpdatedAt === null) return true
  if (input.initial) return true
  return input.remoteUpdatedAt >= input.localUpdatedAt
}

/**
 * Достижения двух версий профиля: объединение, дата — самая ранняя.
 * Профиль побеждает целиком по «кто новее», но достижения, полученные на другом устройстве, не теряются.
 */
export function mergeAchievements(a: unknown, b: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  for (const source of [a, b]) {
    if (typeof source !== 'object' || source === null) continue
    for (const [id, date] of Object.entries(source)) {
      if (typeof date !== 'string') continue
      const current = out[id]
      if (current === undefined || date < current) out[id] = date
    }
  }
  return out
}

/** Курсор подкачки — максимальное `updated` из полученных (строки PocketBase сравнимы лексикографически). */
export function nextCursor(current: string, updated: readonly string[]): string {
  return updated.reduce((max, u) => (u > max ? u : max), current)
}
