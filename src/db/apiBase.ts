interface EnvMeta {
  env?: Record<string, string | undefined>
}

const RAW_ORIGIN = ((import.meta as EnvMeta).env?.VITE_API_ORIGIN ?? '').trim()

/** Базовый origin API: в браузере пусто (относительные пути), в `.ipa` — `https://...`. */
export const API_ORIGIN = RAW_ORIGIN.replace(/\/+$/, '')

/** Полный адрес API: в браузере `/api/...`, в нативном `.ipa` — с `VITE_API_ORIGIN`. */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_ORIGIN}${normalized}`
}
