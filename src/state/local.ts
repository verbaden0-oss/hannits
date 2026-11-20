/**
 * Единая безопасная обёртка над localStorage: приватный режим и заблокированное хранилище
 * не должны ронять приложение. Все ключи устройства — с префиксом `stride:`.
 */

const PREFIX = 'stride:'
/** Тему устройства не стираем при «Стереть с устройства»: это настройка этого телефона, а не данные аккаунта. */
export const THEME_KEY = `${PREFIX}theme`

/** Прочитать строку; при ошибке или отсутствии — null. */
export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Записать строку (null удаляет ключ); ошибки приватного режима проглатываются. */
export function writeRaw(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    return true
  } catch {
    /* приватный режим: значение живёт до закрытия вкладки */
    return false
  }
}

/** Прочитать JSON и проверить его типом; при ошибке разбора или непрохождении проверки — null. */
export function readJSON<T>(key: string, guard: (value: unknown) => value is T): T | null {
  const raw = readRaw(key)
  if (raw === null) return null
  try {
    const value: unknown = JSON.parse(raw)
    return guard(value) ? value : null
  } catch {
    return null
  }
}

/** Записать значение как JSON (null удаляет ключ). */
export function writeJSON(key: string, value: unknown): boolean {
  try {
    return writeRaw(key, value === null ? null : JSON.stringify(value))
  } catch {
    return false
  }
}

/**
 * Стереть данные устройства из localStorage (ключи `stride:*`), сохранив тему.
 * Нужно при «Стереть с устройства» и «Заменить данными аккаунта»: иначе остаются
 * таймеры сессий, отправленные напоминания и прочий хвост прошлого аккаунта.
 */
export function clearDeviceData(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(PREFIX) && key !== THEME_KEY) keys.push(key)
    }
    for (const key of keys) localStorage.removeItem(key)
  } catch {
    /* приватный режим или заблокированное хранилище — стирать нечего */
  }
}
